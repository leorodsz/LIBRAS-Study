package services

import (
	"errors"
	"strings"
	"testing"

	"golang.org/x/crypto/bcrypt"
)

func TestValidatePassword(t *testing.T) {
	tests := []struct {
		name     string
		password string
		wantErr  bool
	}{
		{"válida com especial da lista antiga", "senha123@", false},
		{"válida com exclamação", "senha123!", false},
		{"válida com interrogação", "senha123?", false},
		{"válida com hífen", "minha-senha", false},
		{"curta com 7 caracteres", "abc!123", true},
		{"vazia", "", true},
		{"sem caractere especial", "senha1234", true},
		{"espaço não conta como especial", "senha 1234", true},
		{"ç e acentos são letras, não especiais", "senhaçãoé", true},
		{"8 caracteres com acento (mais de 8 bytes)", "açãoéí1!", false},
		{"7 caracteres com acento mesmo tendo mais de 8 bytes", "ação!ab", true},
		{"emoji conta como 1 caractere e como especial", "abcdefg😀", false},
		{"7 emojis são 7 caracteres apesar de 28 bytes", strings.Repeat("😀", 7), true},
		{"exatamente 72 bytes", strings.Repeat("a", 71) + "!", false},
		{"73 bytes", strings.Repeat("a", 72) + "!", true},
		{"poucos caracteres mas mais de 72 bytes", strings.Repeat("😀", 19), true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := ValidatePassword(tt.password)
			if (err != nil) != tt.wantErr {
				t.Errorf("ValidatePassword(%q) erro = %v, esperava erro = %v", tt.password, err, tt.wantErr)
			}
		})
	}
}

func TestHashPasswordAndCheckPassword(t *testing.T) {
	plain := "senha-secreta!"

	hash, err := HashPassword(plain)
	if err != nil {
		t.Fatalf("HashPassword retornou erro: %v", err)
	}
	if hash == plain {
		t.Fatal("o hash não pode ser igual à senha em texto puro")
	}
	cost, err := bcrypt.Cost([]byte(hash))
	if err != nil || cost != passwordHashCost {
		t.Errorf("custo do hash = %d (erro %v), esperava %d", cost, err, passwordHashCost)
	}

	if !CheckPassword(hash, plain) {
		t.Error("CheckPassword deveria aceitar a senha correta")
	}
	if CheckPassword(hash, "senha-errada!") {
		t.Error("CheckPassword não deveria aceitar uma senha incorreta")
	}
	if CheckPassword("isto-nao-e-um-hash", plain) {
		t.Error("CheckPassword não deveria aceitar um hash inválido")
	}
}

func TestHashPasswordUsesSalt(t *testing.T) {
	plain := "mesma-senha!"

	first, err := HashPassword(plain)
	if err != nil {
		t.Fatalf("HashPassword retornou erro: %v", err)
	}
	second, err := HashPassword(plain)
	if err != nil {
		t.Fatalf("HashPassword retornou erro: %v", err)
	}

	if first == second {
		t.Error("a mesma senha deveria gerar hashes diferentes (salt aleatório)")
	}
	if !CheckPassword(first, plain) || !CheckPassword(second, plain) {
		t.Error("os dois hashes deveriam validar a senha original")
	}
}

func TestHashPasswordTooLong(t *testing.T) {
	_, err := HashPassword(strings.Repeat("a", 73))
	if !errors.Is(err, bcrypt.ErrPasswordTooLong) {
		t.Errorf("esperava bcrypt.ErrPasswordTooLong, recebeu %v", err)
	}
}
