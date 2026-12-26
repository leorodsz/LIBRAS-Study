package services

import (
	"fmt"
	"unicode"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"
)

const (
	// Mínimo de 8 caracteres, como recomendam NIST SP 800-63B e OWASP.
	minPasswordChars = 8
	// O bcrypt só usa os primeiros 72 bytes da senha (e o Go dá erro acima
	// disso). Rejeitamos senhas maiores para o usuário não achar que o resto
	// da senha está protegendo a conta.
	maxPasswordBytes = 72
)

// ValidatePassword aplica a política de senha:
//   - ao menos 8 caracteres (contamos runes, então "á" ou um emoji valem 1);
//   - no máximo 72 bytes (limite do bcrypt; acentos e emojis ocupam 2 a 4 bytes);
//   - ao menos um caractere especial: qualquer coisa que não seja letra,
//     dígito ou espaço (ex.: ! ? @ # - _ .), sem lista fixa.
func ValidatePassword(password string) error {
	if utf8.RuneCountInString(password) < minPasswordChars {
		return fmt.Errorf("Sua senha deve conter ao menos %d caracteres", minPasswordChars)
	}
	if len(password) > maxPasswordBytes {
		return fmt.Errorf("Sua senha é longa demais: o limite é %d bytes (letras com acento e emojis ocupam mais de 1 byte cada)", maxPasswordBytes)
	}
	for _, char := range password {
		if !unicode.IsLetter(char) && !unicode.IsDigit(char) && !unicode.IsSpace(char) {
			return nil
		}
	}
	return fmt.Errorf("Sua senha deve conter ao menos um caractere especial (ex.: ! ? @ # $ %%)")
}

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
