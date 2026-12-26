package routes

import (
	"fmt"
	"net/http"

	"libras_study/controllers"
)

// NewRouter registra as rotas num ServeMux próprio (não no DefaultServeMux).
// Os padrões com método (Go 1.22+) fazem o mux responder 405 com o header
// Allow quando o método está errado, então os handlers não checam isso.
func NewRouter(users *controllers.UserHandler, health *controllers.HealthHandler) http.Handler {
	mux := http.NewServeMux()

	// {$} faz casar só "/" exato; outros caminhos desconhecidos dão 404.
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, "Bem-vindo ao servidor LibrasStudy!")
	})
	mux.HandleFunc("GET /health", health.Check)

	mux.HandleFunc("POST /create-user", users.CreateUser)
	mux.HandleFunc("GET /get-user", users.GetUser)
	mux.HandleFunc("PUT /update-user", users.UpdateUser)
	mux.HandleFunc("DELETE /delete-user", users.DeleteUser)

	return mux
}
