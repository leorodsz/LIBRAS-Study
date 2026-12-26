package controllers

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"libras_study/models"
	"libras_study/repositories"
	"libras_study/services"
)

// UserRepository é o que o handler precisa para persistir usuários.
// A interface fica aqui (onde é usada) para que os testes possam usar um
// repositório falso no lugar do MySQL. repositories.UserRepository a satisfaz.
type UserRepository interface {
	Create(ctx context.Context, user models.User) (int64, error)
	FindByEmail(ctx context.Context, email string) (models.User, error)
	Update(ctx context.Context, id int64, user models.User) error
	Delete(ctx context.Context, id int64) error
	EmailExists(ctx context.Context, email string) (bool, error)
	EmailExistsForOtherUser(ctx context.Context, email string, id int64) (bool, error)
}

// UserHandler agrupa os handlers HTTP de usuário e suas dependências.
type UserHandler struct {
	repo   UserRepository
	logger *slog.Logger
}

func NewUserHandler(repo UserRepository, logger *slog.Logger) *UserHandler {
	if logger == nil {
		logger = slog.Default()
	}
	return &UserHandler{repo: repo, logger: logger}
}

// preparePassword é o ÚNICO ponto onde a senha é tratada antes de ir para o
// banco (usado na criação e na atualização).
// TODO: aplicar o hash (bcrypt) aqui; por enquanto a senha segue como veio.
func (h *UserHandler) preparePassword(plain string) (string, error) {
	return plain, nil
}

// CreateUser: POST /create-user
func (h *UserHandler) CreateUser(w http.ResponseWriter, r *http.Request) {
	var user models.User
	if !decodeJSON(w, r, &user) {
		return
	}

	if err := services.ValidateEmail(&user); err != nil {
		writeError(w, http.StatusBadRequest, codeValidation, "E-mail inválido")
		return
	}
	// As mensagens de validação dos services são escritas para o usuário,
	// então podem ir para a resposta.
	if err := services.ValidateCreateUser(&user); err != nil {
		writeError(w, http.StatusBadRequest, codeValidation, err.Error())
		return
	}

	exists, err := h.repo.EmailExists(r.Context(), user.Email)
	if err != nil {
		writeInternalError(w, r, h.logger, "erro ao verificar e-mail", err)
		return
	}
	if exists {
		writeError(w, http.StatusConflict, codeEmailTaken, "E-mail já cadastrado")
		return
	}

	user.Password, err = h.preparePassword(user.Password)
	if err != nil {
		writeInternalError(w, r, h.logger, "erro ao preparar senha", err)
		return
	}

	id, err := h.repo.Create(r.Context(), user)
	if errors.Is(err, repositories.ErrEmailTaken) {
		writeError(w, http.StatusConflict, codeEmailTaken, "E-mail já cadastrado")
		return
	}
	if err != nil {
		writeInternalError(w, r, h.logger, "erro ao criar usuário", err)
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"message": "Usuário criado com sucesso",
		"id":      id,
	})
}

// GetUser: GET /get-user?email=...
func (h *UserHandler) GetUser(w http.ResponseWriter, r *http.Request) {
	user := models.User{Email: r.URL.Query().Get("email")}
	if user.Email == "" {
		writeError(w, http.StatusBadRequest, codeValidation, "O parâmetro email é obrigatório")
		return
	}
	if err := services.ValidateEmail(&user); err != nil {
		writeError(w, http.StatusBadRequest, codeValidation, "E-mail inválido")
		return
	}

	found, err := h.repo.FindByEmail(r.Context(), user.Email)
	if errors.Is(err, repositories.ErrNotFound) {
		writeError(w, http.StatusNotFound, codeUserNotFound, "Usuário não encontrado")
		return
	}
	if err != nil {
		writeInternalError(w, r, h.logger, "erro ao buscar usuário", err)
		return
	}

	// Monta a resposta campo a campo para nunca devolver a senha.
	writeJSON(w, http.StatusOK, models.UserResponse{
		Id:    found.Id,
		Nome:  found.Nome,
		Email: found.Email,
	})
}

// UpdateUser: PUT /update-user?id=... com nome, email e password no corpo.
func (h *UserHandler) UpdateUser(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(w, r)
	if !ok {
		return
	}

	var user models.User
	if !decodeJSON(w, r, &user) {
		return
	}
	// O id vale o da URL; qualquer "id" enviado no corpo é ignorado.
	user.Id = strconv.FormatInt(id, 10)

	if err := services.ValidateUpdateUser(&user); err != nil {
		writeError(w, http.StatusBadRequest, codeValidation, err.Error())
		return
	}
	if err := services.ValidateEmail(&user); err != nil {
		writeError(w, http.StatusBadRequest, codeValidation, "E-mail inválido")
		return
	}
	if err := services.ValidatePassword(user.Password); err != nil {
		writeError(w, http.StatusBadRequest, codeValidation, err.Error())
		return
	}

	taken, err := h.repo.EmailExistsForOtherUser(r.Context(), user.Email, id)
	if err != nil {
		writeInternalError(w, r, h.logger, "erro ao verificar e-mail", err)
		return
	}
	if taken {
		writeError(w, http.StatusConflict, codeEmailTaken, "E-mail já cadastrado")
		return
	}

	user.Password, err = h.preparePassword(user.Password)
	if err != nil {
		writeInternalError(w, r, h.logger, "erro ao preparar senha", err)
		return
	}

	err = h.repo.Update(r.Context(), id, user)
	switch {
	case errors.Is(err, repositories.ErrNotFound):
		writeError(w, http.StatusNotFound, codeUserNotFound, "Usuário não encontrado")
	case errors.Is(err, repositories.ErrEmailTaken):
		writeError(w, http.StatusConflict, codeEmailTaken, "E-mail já cadastrado")
	case err != nil:
		writeInternalError(w, r, h.logger, "erro ao atualizar usuário", err)
	default:
		writeJSON(w, http.StatusOK, map[string]string{"message": "Usuário atualizado com sucesso"})
	}
}

// DeleteUser: DELETE /delete-user?id=...
func (h *UserHandler) DeleteUser(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(w, r)
	if !ok {
		return
	}

	err := h.repo.Delete(r.Context(), id)
	switch {
	case errors.Is(err, repositories.ErrNotFound):
		writeError(w, http.StatusNotFound, codeUserNotFound, "Usuário não encontrado")
	case err != nil:
		writeInternalError(w, r, h.logger, "erro ao excluir usuário", err)
	default:
		writeJSON(w, http.StatusOK, map[string]string{"message": "Usuário excluído com sucesso"})
	}
}

// parseID lê o parâmetro ?id= e exige um inteiro positivo. Se for inválido,
// já responde 400 e devolve false.
func parseID(w http.ResponseWriter, r *http.Request) (int64, bool) {
	raw := r.URL.Query().Get("id")
	if raw == "" {
		writeError(w, http.StatusBadRequest, codeInvalidID, "O parâmetro id é obrigatório")
		return 0, false
	}
	id, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusBadRequest, codeInvalidID, "O parâmetro id deve ser um número inteiro positivo")
		return 0, false
	}
	return id, true
}
