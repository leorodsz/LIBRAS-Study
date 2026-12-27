package controllers

import (
	"errors"
	"log/slog"
	"math"
	"net"
	"net/http"
	"net/netip"
	"strconv"
	"strings"
	"time"

	"libras_study/middlewares"
	"libras_study/models"
	"libras_study/ratelimit"
	"libras_study/repositories"
	"libras_study/respond"
	"libras_study/services"
)

// CookieSettings define como o cookie de sessão é enviado ao navegador.
type CookieSettings struct {
	Secure   bool          // só trafega em HTTPS
	SameSite http.SameSite // controla envio em requisições vindas de outros sites
	TTL      time.Duration // validade da sessão
}

// AuthLimits agrupa os limitadores de login e cadastro.
type AuthLimits struct {
	// PerAccount conta falhas por conta (chaves "email:..." e "user:...").
	PerAccount *ratelimit.Limiter
	// PerIP conta falhas por IP de origem.
	PerIP *ratelimit.Limiter
	// Register conta cadastros por IP: freia criação de contas em massa e a
	// descoberta de quais e-mails já têm conta (o cadastro responde 409).
	Register *ratelimit.Limiter
	// TrustProxy: ler o IP do cliente no X-Forwarded-For (só atrás de proxy confiável).
	TrustProxy bool
}

// AuthHandler cuida de cadastro, login e logout.
type AuthHandler struct {
	users    UserStore
	sessions SessionStore
	cookie   CookieSettings
	limits   AuthLimits
	logger   *slog.Logger
}

func NewAuthHandler(users UserStore, sessions SessionStore, cookie CookieSettings, limits AuthLimits, logger *slog.Logger) *AuthHandler {
	if logger == nil {
		logger = slog.Default()
	}
	return &AuthHandler{users: users, sessions: sessions, cookie: cookie, limits: limits, logger: logger}
}

// Register: POST /auth/register com {nome, email, password}.
func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var user models.User
	if !respond.DecodeJSON(w, r, &user) {
		return
	}

	// Valida e normaliza nome/e-mail. As mensagens de validação dos services
	// são escritas para o usuário, então podem ir para a resposta.
	if err := services.ValidateCreateUser(&user); err != nil {
		respond.Error(w, http.StatusBadRequest, respond.CodeValidation, err.Error())
		return
	}

	key := ipKey(r, h.limits.TrustProxy)
	if !acquireAttempt(w, h.limits.Register, key) {
		return
	}
	exists, err := h.users.EmailExists(r.Context(), user.Email)
	if err != nil {
		h.limits.Register.Release(key)
		respond.InternalError(w, r, h.logger, "erro ao verificar e-mail", err)
		return
	}
	// Aqui toda tentativa conta, não só as que falham: a resposta já revela se
	// o e-mail tem conta. Erros de validação ou do servidor não contam.
	h.limits.Register.Count(key)
	if exists {
		respond.Error(w, http.StatusConflict, respond.CodeEmailTaken, "E-mail já cadastrado")
		return
	}

	// Só o hash bcrypt vai para o banco, nunca a senha em texto puro.
	user.Password, err = services.HashPassword(user.Password)
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao gerar hash da senha", err)
		return
	}

	user.Id, err = h.users.Create(r.Context(), user)
	if errors.Is(err, repositories.ErrEmailTaken) {
		respond.Error(w, http.StatusConflict, respond.CodeEmailTaken, "E-mail já cadastrado")
		return
	}
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao criar usuário", err)
		return
	}

	respond.JSON(w, http.StatusCreated, map[string]any{"user": user.ToResponse()})
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// Login: POST /auth/login com {email, password}. Em caso de sucesso, cria uma
// sessão e envia o token num cookie HttpOnly (inacessível ao JavaScript).
func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var in loginRequest
	if !respond.DecodeJSON(w, r, &in) {
		return
	}
	if strings.TrimSpace(in.Email) == "" || in.Password == "" {
		respond.Error(w, http.StatusBadRequest, respond.CodeValidation, "E-mail e senha são obrigatórios")
		return
	}

	// Freio contra força bruta: por conta e por IP.
	email := strings.ToLower(strings.TrimSpace(in.Email))
	accountKey := "email:" + email
	originKey := ipKey(r, h.limits.TrustProxy)
	if !acquireAttempt(w, h.limits.PerAccount, accountKey) {
		return
	}
	defer h.limits.PerAccount.Release(accountKey)
	if !acquireAttempt(w, h.limits.PerIP, originKey) {
		return
	}
	defer h.limits.PerIP.Release(originKey)
	fail := func() {
		h.limits.PerAccount.Fail(accountKey)
		h.limits.PerIP.Fail(originKey)
		// Mesma resposta para e-mail inexistente e senha errada: não revela
		// quais e-mails têm conta.
		respond.Error(w, http.StatusUnauthorized, respond.CodeInvalidCredentials, "E-mail ou senha incorretos")
	}

	normalized, err := services.NormalizeEmail(in.Email)
	if err != nil {
		services.SimulatePasswordCheck(in.Password)
		fail()
		return
	}

	userID, hash, err := h.users.FindCredentialsByEmail(r.Context(), normalized)
	if errors.Is(err, repositories.ErrNotFound) {
		// Gasta o mesmo tempo de uma verificação real (não revela pelo tempo).
		services.SimulatePasswordCheck(in.Password)
		fail()
		return
	}
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao buscar credenciais", err)
		return
	}
	if !services.CheckPassword(hash, in.Password) {
		fail()
		return
	}
	h.limits.PerAccount.Reset(accountKey)

	// Se já havia uma sessão neste navegador, ela é encerrada: cada login
	// gera um token novo (evita "fixação de sessão").
	if old, err := r.Cookie(middlewares.SessionCookieName); err == nil && old.Value != "" {
		if err := h.sessions.Delete(r.Context(), services.HashSessionToken(old.Value)); err != nil {
			h.logger.Warn("erro ao encerrar sessão anterior", "erro", err)
		}
	}
	if err := h.sessions.DeleteExpired(r.Context(), userID); err != nil {
		h.logger.Warn("erro ao limpar sessões expiradas", "erro", err)
	}

	if !h.startSession(w, r, userID) {
		return
	}

	user, err := h.users.FindByID(r.Context(), userID)
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao carregar usuário após login", err)
		return
	}
	respond.JSON(w, http.StatusOK, map[string]any{"user": user.ToResponse()})
}

// Logout: POST /auth/logout. Encerra a sessão atual (se houver) e apaga o cookie.
func (h *AuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(middlewares.SessionCookieName); err == nil && c.Value != "" {
		if err := h.sessions.Delete(r.Context(), services.HashSessionToken(c.Value)); err != nil {
			respond.InternalError(w, r, h.logger, "erro ao encerrar sessão", err)
			return
		}
	}
	clearSessionCookie(w, h.cookie)
	w.WriteHeader(http.StatusNoContent)
}

// startSession cria a sessão no banco e envia o cookie. Se falhar, já responde 500.
func (h *AuthHandler) startSession(w http.ResponseWriter, r *http.Request, userID int64) bool {
	token, tokenHash, err := services.NewSessionToken()
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao gerar token de sessão", err)
		return false
	}
	expiresAt := time.Now().Add(h.cookie.TTL)
	if err := h.sessions.Create(r.Context(), userID, tokenHash, expiresAt); err != nil {
		respond.InternalError(w, r, h.logger, "erro ao criar sessão", err)
		return false
	}

	http.SetCookie(w, &http.Cookie{
		Name:     middlewares.SessionCookieName,
		Value:    token,
		Path:     "/",
		Expires:  expiresAt,
		MaxAge:   int(h.cookie.TTL.Seconds()),
		HttpOnly: true, // JavaScript não lê o cookie: protege contra roubo via XSS
		Secure:   h.cookie.Secure,
		SameSite: h.cookie.SameSite,
	})
	return true
}

// clearSessionCookie manda o navegador apagar o cookie de sessão.
func clearSessionCookie(w http.ResponseWriter, cs CookieSettings) {
	http.SetCookie(w, &http.Cookie{
		Name:     middlewares.SessionCookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   cs.Secure,
		SameSite: cs.SameSite,
	})
}

// acquireAttempt reserva uma tentativa para a chave, ou responde 429 (com
// Retry-After) se o limite foi atingido. Se devolver true, quem chamou deve
// chamar Release ou Count.
func acquireAttempt(w http.ResponseWriter, l *ratelimit.Limiter, key string) bool {
	ok, wait := l.Acquire(key)
	if ok {
		return true
	}
	w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
	respond.Error(w, http.StatusTooManyRequests, respond.CodeTooManyRequests,
		"Muitas tentativas. Aguarde um pouco e tente novamente.")
	return false
}

// ipKey monta a chave do limitador para a origem da requisição. Em IPv6, usa o
// bloco /64: um único cliente costuma receber o bloco inteiro e poderia trocar
// de endereço a cada tentativa para escapar do limite.
func ipKey(r *http.Request, trustProxy bool) string {
	ip := clientIP(r, trustProxy)
	if addr, err := netip.ParseAddr(ip); err == nil {
		addr = addr.Unmap().WithZone("")
		if addr.Is6() {
			return "ip:" + netip.PrefixFrom(addr, 64).Masked().String()
		}
		ip = addr.String()
	}
	return "ip:" + ip
}

// clientIP descobre o IP de quem fez a requisição. Atrás de um proxy confiável
// (TRUST_PROXY=true), usa o último IP do X-Forwarded-For, que é o adicionado
// pelo próprio proxy; os anteriores podem ter sido forjados pelo cliente.
func clientIP(r *http.Request, trustProxy bool) string {
	if trustProxy {
		if xff := strings.Join(r.Header.Values("X-Forwarded-For"), ","); xff != "" {
			parts := strings.Split(xff, ",")
			if ip := strings.TrimSpace(parts[len(parts)-1]); ip != "" {
				return ip
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
