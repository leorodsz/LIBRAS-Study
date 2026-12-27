package controllers

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"libras_study/middlewares"
	"libras_study/models"
	"libras_study/ratelimit"
	"libras_study/repositories"
	"libras_study/respond"
	"libras_study/services"
)

// UserHandler cuida da conta do usuário logado (rotas /me). O id do usuário
// vem SEMPRE da sessão, nunca da URL ou do corpo: assim ninguém consegue
// ler, alterar ou excluir a conta de outra pessoa.
type UserHandler struct {
	users    UserStore
	sessions SessionStore
	cookie   CookieSettings
	limiter  *ratelimit.Limiter // freia tentativas de adivinhar a senha atual
	logger   *slog.Logger
}

func NewUserHandler(users UserStore, sessions SessionStore, cookie CookieSettings, limiter *ratelimit.Limiter, logger *slog.Logger) *UserHandler {
	if logger == nil {
		logger = slog.Default()
	}
	return &UserHandler{users: users, sessions: sessions, cookie: cookie, limiter: limiter, logger: logger}
}

// Me: GET /me — dados do usuário logado.
func (h *UserHandler) Me(w http.ResponseWriter, r *http.Request) {
	session, ok := h.session(w, r)
	if !ok {
		return
	}
	user, ok := h.loadUser(w, r, session.UserID)
	if !ok {
		return
	}
	respond.JSON(w, http.StatusOK, map[string]any{"user": user.ToResponse()})
}

type updateProfileRequest struct {
	Nome            string `json:"nome"`
	Email           string `json:"email"`
	CurrentPassword string `json:"currentPassword"`
}

// UpdateMe: PUT /me com {nome, email, currentPassword?}. Trocar o e-mail exige
// a senha atual, porque o e-mail identifica a conta no login.
func (h *UserHandler) UpdateMe(w http.ResponseWriter, r *http.Request) {
	session, ok := h.session(w, r)
	if !ok {
		return
	}
	var in updateProfileRequest
	if !respond.DecodeJSON(w, r, &in) {
		return
	}

	profile := models.User{Nome: in.Nome, Email: in.Email}
	if err := services.ValidateProfile(&profile); err != nil {
		respond.Error(w, http.StatusBadRequest, respond.CodeValidation, err.Error())
		return
	}

	current, ok := h.loadUser(w, r, session.UserID)
	if !ok {
		return
	}
	if profile.Email != current.Email {
		if in.CurrentPassword == "" {
			respond.Error(w, http.StatusBadRequest, respond.CodeValidation, "Informe a senha atual para alterar o e-mail")
			return
		}
		if !h.verifyCurrentPassword(w, r, session.UserID, in.CurrentPassword) {
			return
		}
		taken, err := h.users.EmailExistsForOtherUser(r.Context(), profile.Email, session.UserID)
		if err != nil {
			respond.InternalError(w, r, h.logger, "erro ao verificar e-mail", err)
			return
		}
		if taken {
			respond.Error(w, http.StatusConflict, respond.CodeEmailTaken, "E-mail já cadastrado")
			return
		}
	}

	err := h.users.UpdateProfile(r.Context(), session.UserID, profile.Nome, profile.Email)
	switch {
	case errors.Is(err, repositories.ErrEmailTaken):
		respond.Error(w, http.StatusConflict, respond.CodeEmailTaken, "E-mail já cadastrado")
	case errors.Is(err, repositories.ErrNotFound):
		respond.Error(w, http.StatusNotFound, respond.CodeUserNotFound, "Usuário não encontrado")
	case err != nil:
		respond.InternalError(w, r, h.logger, "erro ao atualizar perfil", err)
	default:
		profile.Id = session.UserID
		respond.JSON(w, http.StatusOK, map[string]any{"user": profile.ToResponse()})
	}
}

type changePasswordRequest struct {
	CurrentPassword string `json:"currentPassword"`
	NewPassword     string `json:"newPassword"`
}

// ChangePassword: PUT /me/password com {currentPassword, newPassword}.
// Depois da troca, as sessões em outros dispositivos são encerradas.
func (h *UserHandler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	session, ok := h.session(w, r)
	if !ok {
		return
	}
	var in changePasswordRequest
	if !respond.DecodeJSON(w, r, &in) {
		return
	}
	if in.CurrentPassword == "" || in.NewPassword == "" {
		respond.Error(w, http.StatusBadRequest, respond.CodeValidation, "Senha atual e nova senha são obrigatórias")
		return
	}
	if err := services.ValidatePassword(in.NewPassword); err != nil {
		respond.Error(w, http.StatusBadRequest, respond.CodeValidation, err.Error())
		return
	}
	if !h.verifyCurrentPassword(w, r, session.UserID, in.CurrentPassword) {
		return
	}

	hash, err := services.HashPassword(in.NewPassword)
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao gerar hash da senha", err)
		return
	}
	if err := h.users.UpdatePassword(r.Context(), session.UserID, hash); err != nil {
		respond.InternalError(w, r, h.logger, "erro ao atualizar senha", err)
		return
	}
	if err := h.sessions.DeleteOthers(r.Context(), session.UserID, session.TokenHash); err != nil {
		respond.InternalError(w, r, h.logger, "erro ao encerrar outras sessões", err)
		return
	}
	respond.JSON(w, http.StatusOK, map[string]string{"message": "Senha alterada com sucesso"})
}

type deleteAccountRequest struct {
	CurrentPassword string `json:"currentPassword"`
}

// DeleteMe: DELETE /me com {currentPassword}. Exclui a conta e todas as sessões.
func (h *UserHandler) DeleteMe(w http.ResponseWriter, r *http.Request) {
	session, ok := h.session(w, r)
	if !ok {
		return
	}
	var in deleteAccountRequest
	if !respond.DecodeJSON(w, r, &in) {
		return
	}
	if in.CurrentPassword == "" {
		respond.Error(w, http.StatusBadRequest, respond.CodeValidation, "Informe a senha atual para excluir a conta")
		return
	}
	if !h.verifyCurrentPassword(w, r, session.UserID, in.CurrentPassword) {
		return
	}

	err := h.users.Delete(r.Context(), session.UserID)
	if err != nil && !errors.Is(err, repositories.ErrNotFound) {
		respond.InternalError(w, r, h.logger, "erro ao excluir usuário", err)
		return
	}
	clearSessionCookie(w, h.cookie)
	respond.JSON(w, http.StatusOK, map[string]string{"message": "Conta excluída com sucesso"})
}

func (h *UserHandler) session(w http.ResponseWriter, r *http.Request) (middlewares.Session, bool) {
	return currentSession(w, r, h.logger)
}

// currentSession lê a sessão colocada pelo middleware RequireAuth.
func currentSession(w http.ResponseWriter, r *http.Request, logger *slog.Logger) (middlewares.Session, bool) {
	s, ok := middlewares.SessionFromContext(r.Context())
	if !ok {
		// Só acontece se a rota for registrada sem RequireAuth: erro de programação.
		respond.InternalError(w, r, logger, "rota protegida sem sessão no contexto", errors.New("RequireAuth ausente"))
	}
	return s, ok
}

// loadUser busca o usuário da sessão. Se ele não existir mais, responde 401.
func (h *UserHandler) loadUser(w http.ResponseWriter, r *http.Request, id int64) (models.User, bool) {
	user, err := h.users.FindByID(r.Context(), id)
	if errors.Is(err, repositories.ErrNotFound) {
		respond.Error(w, http.StatusUnauthorized, respond.CodeUnauthorized, "Faça login para continuar")
		return models.User{}, false
	}
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao buscar usuário", err)
		return models.User{}, false
	}
	return user, true
}

// verifyCurrentPassword confere a senha atual antes de ações sensíveis, com
// limite de tentativas. Se falhar, já responde (403, 429 ou 500).
func (h *UserHandler) verifyCurrentPassword(w http.ResponseWriter, r *http.Request, userID int64, plain string) bool {
	key := "user:" + strconv.FormatInt(userID, 10)
	if !acquireAttempt(w, h.limiter, key) {
		return false
	}
	defer h.limiter.Release(key)
	hash, err := h.users.FindPasswordHashByID(r.Context(), userID)
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao buscar senha atual", err)
		return false
	}
	if !services.CheckPassword(hash, plain) {
		h.limiter.Fail(key)
		respond.Error(w, http.StatusForbidden, respond.CodeWrongPassword, "Senha atual incorreta")
		return false
	}
	h.limiter.Reset(key)
	return true
}
