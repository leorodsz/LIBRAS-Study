package routes

import (
	"fmt"
	"log/slog"
	"net/http"

	"libras_study/controllers"
	"libras_study/middlewares"
)

// Deps reúne o que o roteador precisa.
type Deps struct {
	Auth           *controllers.AuthHandler
	Users          *controllers.UserHandler
	Progress       *controllers.ProgressHandler
	Ranking        *controllers.RankingHandler
	Health         *controllers.HealthHandler
	Sessions       middlewares.SessionLookup
	AllowedOrigins []string
	Logger         *slog.Logger
}

// NewRouter registra as rotas e aplica os middlewares globais.
//
// Os padrões com método (Go 1.22+) fazem o mux responder 405 com o header
// Allow quando o método está errado, então os handlers não checam isso.
func NewRouter(d Deps) (http.Handler, error) {
	mux := http.NewServeMux()

	// Rotas públicas.
	// {$} faz casar só "/" exato; outros caminhos desconhecidos dão 404.
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, "Bem-vindo ao servidor LibrasStudy!")
	})
	mux.HandleFunc("GET /health", d.Health.Check)
	mux.HandleFunc("POST /auth/register", d.Auth.Register)
	mux.HandleFunc("POST /auth/login", d.Auth.Login)
	mux.HandleFunc("POST /auth/logout", d.Auth.Logout)
	mux.HandleFunc("GET /lessons", d.Progress.Lessons)

	// Rotas protegidas: exigem sessão válida. O usuário só acessa a própria conta.
	auth := middlewares.RequireAuth(d.Sessions, d.Logger)
	mux.Handle("GET /me", auth(http.HandlerFunc(d.Users.Me)))
	mux.Handle("PUT /me", auth(http.HandlerFunc(d.Users.UpdateMe)))
	mux.Handle("PUT /me/password", auth(http.HandlerFunc(d.Users.ChangePassword)))
	mux.Handle("DELETE /me", auth(http.HandlerFunc(d.Users.DeleteMe)))
	mux.Handle("GET /me/progress", auth(http.HandlerFunc(d.Progress.Me)))
	mux.Handle("POST /me/lessons/{id}/complete", auth(http.HandlerFunc(d.Progress.Complete)))
	mux.Handle("GET /ranking", auth(http.HandlerFunc(d.Ranking.Week)))
	mux.Handle("PUT /me/ranking", auth(http.HandlerFunc(d.Ranking.Join)))
	mux.Handle("DELETE /me/ranking", auth(http.HandlerFunc(d.Ranking.Leave)))

	csrf, err := middlewares.CSRF(d.AllowedOrigins)
	if err != nil {
		return nil, err
	}
	// Ordem: headers de segurança → CORS (responde preflight) → CSRF → rotas.
	return middlewares.Chain(mux,
		middlewares.SecurityHeaders,
		middlewares.CORS(d.AllowedOrigins),
		csrf,
	), nil
}
