package repositories

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/go-sql-driver/mysql"

	"libras_study/models"
)

// Erros sentinela: quem chama compara com errors.Is para decidir a resposta HTTP.
var (
	ErrNotFound      = errors.New("registro não encontrado")
	ErrEmailTaken    = errors.New("e-mail já cadastrado")
	ErrNicknameTaken = errors.New("apelido já usado")
)

// Código de erro do MySQL para violação de índice único (ex.: e-mail duplicado).
const mysqlErrDuplicateEntry = 1062

// UserRepository concentra todo o SQL da tabela users.
type UserRepository struct {
	db *sql.DB
}

func NewUserRepository(db *sql.DB) *UserRepository {
	return &UserRepository{db: db}
}

// Create insere o usuário e devolve o id gerado. user.Password já deve ser o hash.
func (r *UserRepository) Create(ctx context.Context, user models.User) (int64, error) {
	const query = `INSERT INTO users (nome, email, senha) VALUES (?, ?, ?)`

	result, err := r.db.ExecContext(ctx, query, user.Nome, user.Email, user.Password)
	if err != nil {
		if isDuplicateEntry(err) {
			return 0, ErrEmailTaken
		}
		return 0, fmt.Errorf("inserir usuário: %w", err)
	}

	id, err := result.LastInsertId()
	if err != nil {
		return 0, fmt.Errorf("obter id do usuário criado: %w", err)
	}
	return id, nil
}

// FindByID busca o usuário pelo id. A senha nunca é selecionada.
func (r *UserRepository) FindByID(ctx context.Context, id int64) (models.User, error) {
	const query = `SELECT id, nome, email FROM users WHERE id = ?`

	var user models.User
	err := r.db.QueryRowContext(ctx, query, id).Scan(&user.Id, &user.Nome, &user.Email)
	if errors.Is(err, sql.ErrNoRows) {
		return models.User{}, ErrNotFound
	}
	if err != nil {
		return models.User{}, fmt.Errorf("buscar usuário por id: %w", err)
	}
	return user, nil
}

// FindCredentialsByEmail devolve o id e o hash da senha, usados só no login.
func (r *UserRepository) FindCredentialsByEmail(ctx context.Context, email string) (int64, string, error) {
	const query = `SELECT id, senha FROM users WHERE email = ?`

	var (
		id   int64
		hash string
	)
	err := r.db.QueryRowContext(ctx, query, email).Scan(&id, &hash)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, "", ErrNotFound
	}
	if err != nil {
		return 0, "", fmt.Errorf("buscar credenciais: %w", err)
	}
	return id, hash, nil
}

// FindPasswordHashByID devolve o hash da senha, usado para confirmar a senha
// atual antes de ações sensíveis (trocar senha/e-mail, excluir conta).
func (r *UserRepository) FindPasswordHashByID(ctx context.Context, id int64) (string, error) {
	const query = `SELECT senha FROM users WHERE id = ?`

	var hash string
	err := r.db.QueryRowContext(ctx, query, id).Scan(&hash)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", fmt.Errorf("buscar hash da senha: %w", err)
	}
	return hash, nil
}

// UpdateProfile altera nome e e-mail.
//
// Depende da opção ClientFoundRows do driver (ligada em config.Config.DSN):
// com ela, RowsAffected conta as linhas encontradas pelo WHERE. Sem ela, o
// MySQL devolve 0 quando os valores não mudam e confundiríamos com "não encontrado".
func (r *UserRepository) UpdateProfile(ctx context.Context, id int64, nome, email string) error {
	const query = `UPDATE users SET nome = ?, email = ? WHERE id = ?`

	result, err := r.db.ExecContext(ctx, query, nome, email, id)
	if err != nil {
		if isDuplicateEntry(err) {
			return ErrEmailTaken
		}
		return fmt.Errorf("atualizar perfil: %w", err)
	}
	return checkRowsAffected(result)
}

// UpdatePassword grava um novo hash de senha.
func (r *UserRepository) UpdatePassword(ctx context.Context, id int64, hash string) error {
	const query = `UPDATE users SET senha = ? WHERE id = ?`

	result, err := r.db.ExecContext(ctx, query, hash, id)
	if err != nil {
		return fmt.Errorf("atualizar senha: %w", err)
	}
	return checkRowsAffected(result)
}

// Delete remove o usuário (as sessões dele saem junto, via ON DELETE CASCADE).
func (r *UserRepository) Delete(ctx context.Context, id int64) error {
	const query = `DELETE FROM users WHERE id = ?`

	result, err := r.db.ExecContext(ctx, query, id)
	if err != nil {
		return fmt.Errorf("excluir usuário: %w", err)
	}
	return checkRowsAffected(result)
}

// EmailExists informa se já existe algum usuário com esse e-mail.
func (r *UserRepository) EmailExists(ctx context.Context, email string) (bool, error) {
	const query = `SELECT EXISTS(SELECT 1 FROM users WHERE email = ?)`

	var exists bool
	if err := r.db.QueryRowContext(ctx, query, email).Scan(&exists); err != nil {
		return false, fmt.Errorf("verificar e-mail: %w", err)
	}
	return exists, nil
}

// EmailExistsForOtherUser informa se o e-mail pertence a um usuário diferente
// do id informado (na atualização, manter o próprio e-mail é permitido).
func (r *UserRepository) EmailExistsForOtherUser(ctx context.Context, email string, id int64) (bool, error) {
	const query = `SELECT EXISTS(SELECT 1 FROM users WHERE email = ? AND id <> ?)`

	var exists bool
	if err := r.db.QueryRowContext(ctx, query, email, id).Scan(&exists); err != nil {
		return false, fmt.Errorf("verificar e-mail de outro usuário: %w", err)
	}
	return exists, nil
}

func checkRowsAffected(result sql.Result) error {
	n, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("obter linhas afetadas: %w", err)
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

func isDuplicateEntry(err error) bool {
	var mysqlErr *mysql.MySQLError
	return errors.As(err, &mysqlErr) && mysqlErr.Number == mysqlErrDuplicateEntry
}
