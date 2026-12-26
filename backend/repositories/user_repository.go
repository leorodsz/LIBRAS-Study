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
	ErrNotFound   = errors.New("registro não encontrado")
	ErrEmailTaken = errors.New("e-mail já cadastrado")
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

// Create insere o usuário e devolve o id gerado.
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

// FindByEmail busca o usuário pelo e-mail. A senha nunca é selecionada.
func (r *UserRepository) FindByEmail(ctx context.Context, email string) (models.User, error) {
	const query = `SELECT id, nome, email FROM users WHERE email = ?`

	var user models.User
	err := r.db.QueryRowContext(ctx, query, email).Scan(&user.Id, &user.Nome, &user.Email)
	if errors.Is(err, sql.ErrNoRows) {
		return models.User{}, ErrNotFound
	}
	if err != nil {
		return models.User{}, fmt.Errorf("buscar usuário por e-mail: %w", err)
	}
	return user, nil
}

// Update altera nome, e-mail e senha do usuário com o id informado.
//
// Depende da opção ClientFoundRows do driver (ligada em config.Config.DSN):
// com ela, RowsAffected conta as linhas encontradas pelo WHERE. Sem ela, o
// MySQL devolve 0 quando os valores não mudam e confundiríamos com "não encontrado".
func (r *UserRepository) Update(ctx context.Context, id int64, user models.User) error {
	const query = `UPDATE users SET nome = ?, email = ?, senha = ? WHERE id = ?`

	result, err := r.db.ExecContext(ctx, query, user.Nome, user.Email, user.Password, id)
	if err != nil {
		if isDuplicateEntry(err) {
			return ErrEmailTaken
		}
		return fmt.Errorf("atualizar usuário: %w", err)
	}
	return checkRowsAffected(result)
}

// Delete remove o usuário com o id informado.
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
// do id informado (usado na atualização: manter o próprio e-mail é permitido).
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
