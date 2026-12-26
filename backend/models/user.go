package models

// User é o usuário como chega nas requisições e vai para o banco.
// Password só é preenchida na entrada (cadastro); nunca é devolvida.
type User struct {
	Id       int64  `json:"id"`
	Nome     string `json:"nome"`
	Email    string `json:"email"`
	Password string `json:"password,omitempty"`
}

// UserResponse é o formato público do usuário: nunca inclui senha nem hash.
type UserResponse struct {
	Id    int64  `json:"id"`
	Nome  string `json:"nome"`
	Email string `json:"email"`
}

// ToResponse monta a versão pública do usuário, sem a senha.
func (u User) ToResponse() UserResponse {
	return UserResponse{Id: u.Id, Nome: u.Nome, Email: u.Email}
}
