// Package middlewares reúne o que roda antes dos handlers: autenticação,
// CORS, proteção contra CSRF e headers de segurança.
package middlewares

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"libras_study/repositories"
	"libras_study/respond"
	"libras_study/services"
)

// SessionCookieName é o nome do cookie que guarda o token de sessão.
const SessionCookieName = "libras_session"

// SessionLookup é o que o middleware precisa do repositório de sessões.
type SessionLookup interface {
	FindUserID(ctx context.Context, tokenHash string) (int64, error)
}

// Session identifica quem está fazendo a requisição.
type Session struct {
	UserID    int64
	TokenHash string
}

type sessionKey struct{}

// SessionFromContext devolve a sessão colocada por RequireAuth.
func SessionFromContext(ctx context.Context) (Session, bool) {
	s, ok := ctx.Value(sessionKey{}).(Session)
	return s, ok
}

// WithSession coloca a sessão no contexto (usado pelo RequireAuth e nos testes).
func WithSession(ctx context.Context, s Session) context.Context {
	return context.WithValue(ctx, sessionKey{}, s)
}

// RequireAuth só deixa passar requisições com um cookie de sessão válido e
// não expirado. Caso contrário responde 401, sem dizer o motivo exato.
func RequireAuth(sessions SessionLookup, logger *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			cookie, err := r.Cookie(SessionCookieName)
			if err != nil || cookie.Value == "" {
				unauthorized(w)
				return
			}

			tokenHash := services.HashSessionToken(cookie.Value)
			userID, err := sessions.FindUserID(r.Context(), tokenHash)
			if errors.Is(err, repositories.ErrNotFound) {
				unauthorized(w)
				return
			}
			if err != nil {
				respond.InternalError(w, r, logger, "erro ao validar sessão", err)
				return
			}

			ctx := WithSession(r.Context(), Session{UserID: userID, TokenHash: tokenHash})
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func unauthorized(w http.ResponseWriter) {
	respond.Error(w, http.StatusUnauthorized, respond.CodeUnauthorized, "Faça login para continuar")
}
