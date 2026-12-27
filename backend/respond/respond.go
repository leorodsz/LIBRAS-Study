// Package respond padroniza as respostas JSON da API. É usado pelos
// controllers e pelos middlewares, para que todo erro saia no mesmo formato:
//
//	{"error":{"code":"USER_NOT_FOUND","message":"Usuário não encontrado"}}
package respond

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
)

// MaxBodyBytes é o tamanho máximo aceito para o corpo das requisições (1 MiB).
const MaxBodyBytes = 1 << 20

// Códigos de erro devolvidos no JSON. O front pode usá-los para decidir o
// que mostrar sem depender do texto da mensagem.
const (
	CodeInvalidJSON        = "INVALID_JSON"
	CodeValidation         = "VALIDATION_ERROR"
	CodeUserNotFound       = "USER_NOT_FOUND"
	CodeEmailTaken         = "EMAIL_ALREADY_EXISTS"
	CodePayloadTooLarge    = "PAYLOAD_TOO_LARGE"
	CodeInternal           = "INTERNAL_ERROR"
	CodeUnauthorized       = "UNAUTHORIZED"
	CodeInvalidCredentials = "INVALID_CREDENTIALS"
	CodeWrongPassword      = "WRONG_PASSWORD"
	CodeTooManyRequests    = "TOO_MANY_REQUESTS"
	CodeForbiddenOrigin    = "FORBIDDEN_ORIGIN"
	CodeLessonNotFound     = "LESSON_NOT_FOUND"
	CodeLessonLocked       = "LESSON_LOCKED"
	CodeNicknameTaken      = "NICKNAME_TAKEN"
)

type errorBody struct {
	Error errorDetail `json:"error"`
}

type errorDetail struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// JSON escreve data como JSON com o status informado.
func JSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(data); err != nil {
		// O status já foi enviado; só resta registrar.
		slog.Error("erro ao escrever resposta JSON", "erro", err)
	}
}

// Error responde no formato {"error":{"code":"...","message":"..."}}.
func Error(w http.ResponseWriter, status int, code, message string) {
	JSON(w, status, errorBody{Error: errorDetail{Code: code, Message: message}})
}

// InternalError registra o detalhe no log e devolve ao cliente apenas uma
// mensagem genérica (detalhes internos não devem vazar).
func InternalError(w http.ResponseWriter, r *http.Request, logger *slog.Logger, msg string, err error) {
	logger.Error(msg, "erro", err, "metodo", r.Method, "path", r.URL.Path)
	Error(w, http.StatusInternalServerError, CodeInternal, "Erro interno do servidor")
}

// DecodeJSON lê o corpo limitado a MaxBodyBytes. Se falhar, já escreve a
// resposta de erro (400 ou 413) e devolve false.
func DecodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, MaxBodyBytes)

	if err := json.NewDecoder(r.Body).Decode(dst); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			Error(w, http.StatusRequestEntityTooLarge, CodePayloadTooLarge, "Corpo da requisição muito grande")
			return false
		}
		Error(w, http.StatusBadRequest, CodeInvalidJSON, "JSON inválido")
		return false
	}
	return true
}
