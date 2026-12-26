package services

import (
	"strings"
	"testing"
)

func TestNewSessionToken(t *testing.T) {
	token, hash, err := NewSessionToken()
	if err != nil {
		t.Fatalf("erro inesperado: %v", err)
	}
	if len(token) < 40 {
		t.Errorf("token curto demais: %d caracteres", len(token))
	}
	if strings.Contains(hash, token) || len(hash) != 64 {
		t.Errorf("hash deveria ser SHA-256 em hex (64 caracteres), veio %q", hash)
	}
	if HashSessionToken(token) != hash {
		t.Error("HashSessionToken deveria reproduzir o hash do token")
	}

	other, _, _ := NewSessionToken()
	if other == token {
		t.Error("dois tokens gerados não podem ser iguais")
	}
}
