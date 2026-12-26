package services

import (
	"fmt"

	"golang.org/x/crypto/bcrypt"
)

// Custo do bcrypt: DefaultCost (10) é o mínimo recomendado pela OWASP e mantém
// o cadastro rápido em servidor gratuito; pode ser aumentado no futuro sem
// quebrar senhas antigas, pois cada hash guarda o custo com que foi gerado.
const passwordHashCost = bcrypt.DefaultCost

// HashPassword gera o hash bcrypt da senha. Só o hash deve ser salvo no banco,
// nunca a senha em texto puro. O bcrypt gera um salt aleatório a cada chamada,
// então a mesma senha produz hashes diferentes.
//
// O bcrypt só considera os primeiros 72 bytes da senha; acima disso o Go
// retorna bcrypt.ErrPasswordTooLong. Por isso ValidatePassword já rejeita
// senhas com mais de 72 bytes antes de chegar aqui.
func HashPassword(plain string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(plain), passwordHashCost)
	if err != nil {
		return "", fmt.Errorf("erro ao gerar hash da senha: %w", err)
	}
	return string(hash), nil
}

// CheckPassword diz se a senha em texto puro corresponde ao hash salvo.
// Retorna false tanto para senha errada quanto para hash inválido: no login,
// os dois casos devem virar a mesma resposta genérica ("credenciais inválidas")
// para não dar pistas a um atacante. A comparação é feita pelo próprio bcrypt,
// que usa comparação em tempo constante.
func CheckPassword(hash, plain string) bool {
	err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(plain))
	return err == nil
}
