package middlewares

import (
	"fmt"
	"net/http"
	"slices"
	"strconv"

	"libras_study/respond"
)

// Chain aplica os middlewares na ordem em que aparecem: o primeiro é o mais externo.
func Chain(h http.Handler, mws ...func(http.Handler) http.Handler) http.Handler {
	for i := len(mws) - 1; i >= 0; i-- {
		h = mws[i](h)
	}
	return h
}

// SecurityHeaders adiciona headers de proteção básicos a todas as respostas.
func SecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff") // navegador não "adivinha" o tipo do conteúdo
		h.Set("X-Frame-Options", "DENY")           // a API não pode ser embutida em iframes
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cache-Control", "no-store") // dados de usuário não devem ficar em cache
		next.ServeHTTP(w, r)
	})
}

// CORS libera o frontend hospedado em outra origem (ex.: pages.dev) a chamar a
// API com cookies. Só as origens listadas recebem os headers; as demais são
// barradas pelo próprio navegador. Nunca usamos "*" porque há credenciais.
func CORS(allowedOrigins []string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			allowed := origin != "" && slices.Contains(allowedOrigins, origin)

			if origin != "" {
				// A resposta muda conforme a origem: caches não podem misturar.
				w.Header().Add("Vary", "Origin")
			}
			if allowed {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Access-Control-Allow-Credentials", "true")
				// Sem isto o JavaScript do frontend não consegue ler o header.
				w.Header().Set("Access-Control-Expose-Headers", "Retry-After")
			}

			// Preflight: o navegador pergunta antes de enviar PUT/DELETE/JSON.
			if r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != "" {
				if allowed {
					w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE")
					w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
					w.Header().Set("Access-Control-Max-Age", strconv.Itoa(600))
				}
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// CSRF bloqueia requisições que alteram dados (POST, PUT, DELETE) vindas de
// sites que não estão na lista de origens confiáveis. Usa a proteção nativa
// do Go 1.25 (headers Sec-Fetch-Site e Origin).
func CSRF(trustedOrigins []string) (func(http.Handler) http.Handler, error) {
	protection := http.NewCrossOriginProtection()
	for _, origin := range trustedOrigins {
		if err := protection.AddTrustedOrigin(origin); err != nil {
			return nil, fmt.Errorf("origem confiável inválida %q: %w", origin, err)
		}
	}
	protection.SetDenyHandler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		respond.Error(w, http.StatusForbidden, respond.CodeForbiddenOrigin, "Origem da requisição não permitida")
	}))
	return protection.Handler, nil
}
