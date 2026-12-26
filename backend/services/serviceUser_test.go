package services

import (
	"libras_study/models"
	"strings"
	"testing"
)

// Estes testes não usam banco de dados.

func TestNormalizeEmail(t *testing.T) {
	tests := []struct {
		name    string
		email   string
		want    string
		wantErr bool
	}{
		{"simples", "ana@email.com", "ana@email.com", false},
		{"maiúsculas viram minúsculas", "Ana.Silva@Email.COM", "ana.silva@email.com", false},
		{"espaços nas pontas são removidos", "  ana@email.com  ", "ana@email.com", false},
		{"com subdomínio e +", "ana+libras@mail.email.com.br", "ana+libras@mail.email.com.br", false},
		{"vazio", "", "", true},
		{"só espaços", "   ", "", true},
		{"sem @", "anaemail.com", "", true},
		{"sem domínio", "ana@", "", true},
		{"dois @", "ana@@email.com", "", true},
		{"espaço no meio", "ana silva@email.com", "", true},
		{"com nome de exibição", "Ana <ana@email.com>", "", true},
		{"com nome entre aspas", `"Ana Silva" <ana@email.com>`, "", true},
		{"só com < >", "<ana@email.com>", "", true},
		{"com comentário", "ana@email.com (Ana)", "", true},
		{"maior que 254 caracteres", strings.Repeat("a", 250) + "@b.com", "", true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := NormalizeEmail(tt.email)
			if (err != nil) != tt.wantErr {
				t.Fatalf("NormalizeEmail(%q) erro = %v, esperava erro = %v", tt.email, err, tt.wantErr)
			}
			if got != tt.want {
				t.Errorf("NormalizeEmail(%q) = %q, esperava %q", tt.email, got, tt.want)
			}
		})
	}
}

func TestValidateEmailNormalizesInPlace(t *testing.T) {
	user := models.User{Email: "  Ana@Email.com "}

	if err := ValidateEmail(&user); err != nil {
		t.Fatalf("ValidateEmail retornou erro: %v", err)
	}
	if user.Email != "ana@email.com" {
		t.Errorf("user.Email = %q, esperava %q", user.Email, "ana@email.com")
	}
}

// validUser devolve um usuário válido; cada caso de teste altera só o que precisa.
func validUser() models.User {
	return models.User{
		Nome:     "Ana Silva",
		Email:    "ana@email.com",
		Password: "senha123!",
	}
}

// userValidationCases cobrem as regras do cadastro.
var userValidationCases = []struct {
	name    string
	change  func(u *models.User)
	wantErr bool
}{
	{"usuário válido", func(u *models.User) {}, false},
	{"nome vazio", func(u *models.User) { u.Nome = "" }, true},
	{"nome só com espaços", func(u *models.User) { u.Nome = "   " }, true},
	{"e-mail vazio", func(u *models.User) { u.Email = "" }, true},
	{"senha vazia", func(u *models.User) { u.Password = "" }, true},
	{"nome com 100 caracteres acentuados", func(u *models.User) { u.Nome = strings.Repeat("á", 100) }, false},
	{"nome com 101 caracteres", func(u *models.User) { u.Nome = strings.Repeat("a", 101) }, true},
	{"e-mail inválido", func(u *models.User) { u.Email = "ana.email.com" }, true},
	{"e-mail com nome de exibição", func(u *models.User) { u.Email = "Ana <ana@email.com>" }, true},
	{"senha curta", func(u *models.User) { u.Password = "abc!1" }, true},
	{"senha sem especial", func(u *models.User) { u.Password = "senha1234" }, true},
	{"senha com mais de 72 bytes", func(u *models.User) { u.Password = strings.Repeat("a", 72) + "!" }, true},
}

func TestValidateCreateUser(t *testing.T) {
	for _, tt := range userValidationCases {
		t.Run(tt.name, func(t *testing.T) {
			user := validUser()
			tt.change(&user)
			err := ValidateCreateUser(&user)
			if (err != nil) != tt.wantErr {
				t.Errorf("ValidateCreateUser erro = %v, esperava erro = %v", err, tt.wantErr)
			}
		})
	}
}

func TestValidateProfile(t *testing.T) {
	tests := []struct {
		name    string
		change  func(u *models.User)
		wantErr bool
	}{
		{"perfil válido", func(u *models.User) {}, false},
		{"senha não é exigida", func(u *models.User) { u.Password = "" }, false},
		{"nome vazio", func(u *models.User) { u.Nome = "" }, true},
		{"nome só com espaços", func(u *models.User) { u.Nome = "   " }, true},
		{"e-mail vazio", func(u *models.User) { u.Email = "" }, true},
		{"nome com 101 caracteres", func(u *models.User) { u.Nome = strings.Repeat("a", 101) }, true},
		{"e-mail inválido", func(u *models.User) { u.Email = "ana.email.com" }, true},
		{"e-mail com nome de exibição", func(u *models.User) { u.Email = "Ana <ana@email.com>" }, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			user := validUser()
			tt.change(&user)
			err := ValidateProfile(&user)
			if (err != nil) != tt.wantErr {
				t.Errorf("ValidateProfile erro = %v, esperava erro = %v", err, tt.wantErr)
			}
		})
	}
}

func TestValidateProfileNormalizesData(t *testing.T) {
	user := models.User{Nome: "  Ana  ", Email: " Ana@Email.COM "}
	if err := ValidateProfile(&user); err != nil {
		t.Fatalf("erro inesperado: %v", err)
	}
	if user.Nome != "Ana" || user.Email != "ana@email.com" {
		t.Errorf("dados não normalizados: %+v", user)
	}
}

func TestValidateCreateUserNormalizesData(t *testing.T) {
	user := models.User{
		Nome:     "  Ana Silva  ",
		Email:    " Ana@Email.COM ",
		Password: " senha 123! ",
	}

	if err := ValidateCreateUser(&user); err != nil {
		t.Fatalf("ValidateCreateUser retornou erro: %v", err)
	}
	if user.Nome != "Ana Silva" {
		t.Errorf("user.Nome = %q, esperava %q", user.Nome, "Ana Silva")
	}
	if user.Email != "ana@email.com" {
		t.Errorf("user.Email = %q, esperava %q", user.Email, "ana@email.com")
	}
	// A senha não deve ser alterada: espaços fazem parte dela.
	if user.Password != " senha 123! " {
		t.Errorf("user.Password foi alterada para %q", user.Password)
	}
}

func TestValidateCreateUserChecksRequiredFieldsFirst(t *testing.T) {
	// E-mail inválido e senha vazia ao mesmo tempo: o erro deve ser o de
	// campos obrigatórios, que é verificado antes do e-mail.
	user := models.User{Nome: "Ana", Email: "invalido", Password: ""}

	err := ValidateCreateUser(&user)
	if err == nil || err.Error() != "Nome, e-mail e senha são obrigatórios" {
		t.Errorf("esperava erro de campos obrigatórios, recebeu %v", err)
	}
}
