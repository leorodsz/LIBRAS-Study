package services

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"sync"
)

// sessionTokenBytes: 32 bytes aleatórios (256 bits) tornam o token impossível
// de adivinhar por força bruta.
const sessionTokenBytes = 32

// NewSessionToken gera um token de sessão aleatório e o hash dele.
// O token vai para o cookie do navegador; só o hash é salvo no banco.
func NewSessionToken() (token, tokenHash string, err error) {
	b := make([]byte, sessionTokenBytes)
	if _, err := rand.Read(b); err != nil {
		return "", "", fmt.Errorf("gerar token de sessão: %w", err)
	}
	token = base64.RawURLEncoding.EncodeToString(b)
	return token, HashSessionToken(token), nil
}

// HashSessionToken calcula o SHA-256 (em hex) do token. Diferente da senha,
// aqui não precisa de bcrypt: o token já é aleatório e longo, então um hash
// rápido basta e permite buscar a sessão direto pelo índice.
func HashSessionToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

var (
	dummyHashOnce sync.Once
	dummyHash     string
)

// SimulatePasswordCheck gasta o mesmo tempo de um CheckPassword real.
// Usado no login quando o e-mail não existe: sem isso, a resposta viria mais
// rápido e um atacante descobriria quais e-mails têm conta.
func SimulatePasswordCheck(plain string) {
	dummyHashOnce.Do(func() {
		dummyHash, _ = HashPassword("senha-ficticia-para-igualar-tempo!")
	})
	CheckPassword(dummyHash, plain)
}
