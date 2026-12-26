package controllers

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
)

// Tamanho máximo aceito para o corpo das requisições (1 MiB).
const maxBodyBytes = 1 << 20

// Códigos de erro devolvidos no JSON. O front pode usá-los para decidir o
// que mostrar sem depender do texto da mensagem.
const (
	codeInvalidJSON     = "INVALID_JSON"
	codeValidation      = "VALIDATION_ERROR"
	codeInvalidID       = "INVALID_ID"
	codeUserNotFound    = "USER_NOT_FOUND"
	codeEmailTaken      = "EMAIL_ALREADY_EXISTS"
	codePayloadTooLarge = "PAYLOAD_TOO_LARGE"
	codeInternal        = "INTERNAL_ERROR"
)

type errorBody struct {
	Error errorDetail `json:"error"`
}

type errorDetail struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(data); err != nil {
		// O status já foi enviado; só resta registrar.
		slog.Error("erro ao escrever resposta JSON", "erro", err)
	}
}

// writeError responde no formato {"error":{"code":"...","message":"..."}}.
func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, errorBody{Error: errorDetail{Code: code, Message: message}})
}

// writeInternalError registra o detalhe no log e devolve ao cliente apenas
// uma mensagem genérica (detalhes internos não devem vazar).
func writeInternalError(w http.ResponseWriter, r *http.Request, logger *slog.Logger, msg string, err error) {
	logger.Error(msg, "erro", err, "metodo", r.Method, "path", r.URL.Path)
	writeError(w, http.StatusInternalServerError, codeInternal, "Erro interno do servidor")
}

// decodeJSON lê o corpo limitado a maxBodyBytes. Se falhar, já escreve a
// resposta de erro (400 ou 413) e devolve false.
func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)

	if err := json.NewDecoder(r.Body).Decode(dst); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			writeError(w, http.StatusRequestEntityTooLarge, codePayloadTooLarge, "Corpo da requisição muito grande")
			return false
		}
		writeError(w, http.StatusBadRequest, codeInvalidJSON, "JSON inválido")
		return false
	}
	return true
}
