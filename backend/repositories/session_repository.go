package repositories

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// SessionRepository concentra o SQL da tabela sessions.
// Todas as datas são gravadas e comparadas em UTC.
type SessionRepository struct {
	db *sql.DB
}

func NewSessionRepository(db *sql.DB) *SessionRepository {
	return &SessionRepository{db: db}
}

// Create grava uma nova sessão. Recebe o HASH do token, nunca o token.
func (r *SessionRepository) Create(ctx context.Context, userID int64, tokenHash string, expiresAt time.Time) error {
	const query = `INSERT INTO sessions (user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?)`

	now := time.Now().UTC()
	if _, err := r.db.ExecContext(ctx, query, userID, tokenHash, now, expiresAt.UTC()); err != nil {
		return fmt.Errorf("criar sessão: %w", err)
	}
	return nil
}

// FindUserID devolve o dono de uma sessão ainda válida, ou ErrNotFound se a
// sessão não existe ou já expirou.
func (r *SessionRepository) FindUserID(ctx context.Context, tokenHash string) (int64, error) {
	const query = `SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?`

	var userID int64
	err := r.db.QueryRowContext(ctx, query, tokenHash, time.Now().UTC()).Scan(&userID)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, fmt.Errorf("buscar sessão: %w", err)
	}
	return userID, nil
}

// Delete encerra uma sessão (logout). Não é erro se ela já não existir.
func (r *SessionRepository) Delete(ctx context.Context, tokenHash string) error {
	const query = `DELETE FROM sessions WHERE token_hash = ?`

	if _, err := r.db.ExecContext(ctx, query, tokenHash); err != nil {
		return fmt.Errorf("excluir sessão: %w", err)
	}
	return nil
}

// DeleteOthers encerra todas as sessões do usuário, exceto a atual.
// Usado ao trocar a senha: quem estava logado em outro lugar é desconectado.
func (r *SessionRepository) DeleteOthers(ctx context.Context, userID int64, keepTokenHash string) error {
	const query = `DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?`

	if _, err := r.db.ExecContext(ctx, query, userID, keepTokenHash); err != nil {
		return fmt.Errorf("excluir outras sessões: %w", err)
	}
	return nil
}

// DeleteExpired remove sessões vencidas do usuário (faxina feita no login).
func (r *SessionRepository) DeleteExpired(ctx context.Context, userID int64) error {
	const query = `DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?`

	if _, err := r.db.ExecContext(ctx, query, userID, time.Now().UTC()); err != nil {
		return fmt.Errorf("excluir sessões expiradas: %w", err)
	}
	return nil
}
