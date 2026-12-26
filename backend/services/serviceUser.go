package services // Toda regra de negócio da aplicação deve ser implementada aqui
import (
	"fmt"
	"libras_study/config"
	"libras_study/models"
	"net/mail" // lib para validação de e-mail
	"strings"
)

// Tamanho máximo de um endereço de e-mail (RFC 5321).
const maxEmailBytes = 254

// NormalizeEmail valida o e-mail e devolve o endereço limpo e em minúsculas.
//
// mail.ParseAddress aceita formatos como "Fulano <fulano@email.com>", pensados
// para cabeçalhos de e-mail. Aqui só queremos o endereço puro, então
// rejeitamos qualquer entrada em que o endereço extraído seja diferente do
// que o usuário digitou. Usar minúsculas evita contas duplicadas como
// "Ana@Email.com" e "ana@email.com".
func NormalizeEmail(email string) (string, error) {
	trimmed := strings.TrimSpace(email)
	if trimmed == "" {
		return "", fmt.Errorf("O e-mail é obrigatório")
	}
	if len(trimmed) > maxEmailBytes {
		return "", fmt.Errorf("O e-mail deve ter no máximo %d caracteres", maxEmailBytes)
	}

	address, err := mail.ParseAddress(trimmed)
	if err != nil {
		return "", fmt.Errorf("E-mail inválido")
	}
	if !strings.EqualFold(address.Address, trimmed) {
		return "", fmt.Errorf("E-mail inválido: informe apenas o endereço, sem nome ou < >")
	}

	return strings.ToLower(address.Address), nil
}

// ValidateEmail valida o e-mail do usuário e já o deixa normalizado
// (sem espaços nas pontas e em minúsculas) dentro de user.Email.
func ValidateEmail(user *models.User) error {
	email, err := NormalizeEmail(user.Email)
	if err != nil {
		return err
	}
	user.Email = email
	return nil
}

func EmailAlreadyExists(email string) (bool, error) {
	db := config.ConnectDB()
	defer db.Close()

	query := "SELECT COUNT(*) FROM users WHERE email = ?"
	var count int
	err := db.QueryRow(query, email).Scan(&count)
	if err != nil {
		return false, fmt.Errorf("Erro ao verificar duplicidade de email: %v", err)
	}
	return count > 0, nil
}

func ValidateRequiredFields(user *models.User) error {
	if user.Nome == "" || user.Email == "" || user.Password == "" {
		return fmt.Errorf("Todos os campos são obrigatórios")
	}
	return nil
}

func ValidateGetUser(user *models.User) error {
	if user.Email == "" {
		return fmt.Errorf("Email do usuário é obrigatório")
	}

	if err := ValidateEmail(user); err != nil {
		return fmt.Errorf("Email Inválido %v", err)
	}

	exists, err := EmailAlreadyExists(user.Email)
	if err != nil {
		return fmt.Errorf("Erro ao verificar email %v", err)
	}
	if !exists {
		return fmt.Errorf("Usuário não encontrado")
	}
	return nil
}

func ValidateUpdateUser(user *models.User) error {
	if user.Nome == "" || user.Email == "" || user.Password == "" {
		return fmt.Errorf("Nome, email e senha são obrigatórios")
	}
	return nil
}

// Função que ja agrupa tudo para deixar o controller mais limpo
func ValidateCreateUser(user *models.User) error {
	if err := ValidateEmail(user); err != nil {
		return err
	}
	if err := ValidateRequiredFields(user); err != nil {
		return err
	}
	if err := ValidatePassword(user.Password); err != nil {
		return err
	}
	return nil
}
