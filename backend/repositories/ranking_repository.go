package repositories

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"libras_study/models"
)

// RankingRepository concentra o SQL do ranking. Só entra quem tem linha em
// ranking_profiles, e o nome e o e-mail da conta nunca são lidos aqui.
type RankingRepository struct {
	db *sql.DB
}

func NewRankingRepository(db *sql.DB) *RankingRepository {
	return &RankingRepository{db: db}
}

// Top devolve os participantes com mais XP desde weekStart. Quem ainda não
// pontuou na semana não aparece.
func (r *RankingRepository) Top(ctx context.Context, weekStart string, limit int) ([]models.RankingEntry, error) {
	const query = `SELECT p.user_id, p.nickname, SUM(c.xp) AS total
		FROM ranking_profiles p JOIN lesson_completions c ON c.user_id = p.user_id
		WHERE c.completed_on >= ?
		GROUP BY p.user_id, p.nickname HAVING total > 0
		ORDER BY total DESC, p.nickname LIMIT ?`

	rows, err := r.db.QueryContext(ctx, query, weekStart, limit)
	if err != nil {
		return nil, fmt.Errorf("listar ranking: %w", err)
	}
	defer rows.Close()
	var entries []models.RankingEntry
	for rows.Next() {
		var entry models.RankingEntry
		if err := rows.Scan(&entry.UserID, &entry.Nickname, &entry.XP); err != nil {
			return nil, fmt.Errorf("ler linha do ranking: %w", err)
		}
		entries = append(entries, entry)
	}
	return entries, rows.Err()
}

// FindParticipant devolve a pessoa no ranking, ou ErrNotFound se ela não participa.
func (r *RankingRepository) FindParticipant(ctx context.Context, userID int64, weekStart string) (models.RankingEntry, error) {
	const query = `SELECT p.nickname, COALESCE((SELECT SUM(c.xp) FROM lesson_completions c WHERE c.user_id = p.user_id AND c.completed_on >= ?), 0)
		FROM ranking_profiles p WHERE p.user_id = ?`

	entry := models.RankingEntry{UserID: userID}
	err := r.db.QueryRowContext(ctx, query, weekStart, userID).Scan(&entry.Nickname, &entry.XP)
	if errors.Is(err, sql.ErrNoRows) {
		return entry, ErrNotFound
	}
	if err != nil {
		return entry, fmt.Errorf("buscar participante do ranking: %w", err)
	}
	return entry, nil
}

// CountAbove conta quantos participantes têm mais XP que o informado na semana.
func (r *RankingRepository) CountAbove(ctx context.Context, weekStart string, xp int) (int, error) {
	const query = `SELECT COUNT(*) FROM (
		SELECT c.user_id FROM ranking_profiles p JOIN lesson_completions c ON c.user_id = p.user_id
		WHERE c.completed_on >= ? GROUP BY c.user_id HAVING SUM(c.xp) > ?) AS above`

	var n int
	if err := r.db.QueryRowContext(ctx, query, weekStart, xp).Scan(&n); err != nil {
		return 0, fmt.Errorf("contar posição no ranking: %w", err)
	}
	return n, nil
}

// SaveNickname entra no ranking ou troca o apelido.
//
// Não usamos INSERT ... ON DUPLICATE KEY UPDATE: se o apelido já fosse de outra
// pessoa, o MySQL atualizaria a linha DELA e responderia como se tivesse dado certo.
func (r *RankingRepository) SaveNickname(ctx context.Context, userID int64, nickname string) error {
	result, err := r.db.ExecContext(ctx, `UPDATE ranking_profiles SET nickname = ? WHERE user_id = ?`, nickname, userID)
	if err == nil {
		err = checkRowsAffected(result)
		if errors.Is(err, ErrNotFound) {
			const insert = `INSERT INTO ranking_profiles (user_id, nickname, created_at) VALUES (?, ?, ?)`
			_, err = r.db.ExecContext(ctx, insert, userID, nickname, time.Now().UTC())
		}
	}
	if isDuplicateEntry(err) {
		return ErrNicknameTaken
	}
	if err != nil {
		return fmt.Errorf("gravar apelido do ranking: %w", err)
	}
	return nil
}

// Leave tira a pessoa do ranking. O progresso dela continua guardado.
func (r *RankingRepository) Leave(ctx context.Context, userID int64) error {
	if _, err := r.db.ExecContext(ctx, `DELETE FROM ranking_profiles WHERE user_id = ?`, userID); err != nil {
		return fmt.Errorf("sair do ranking: %w", err)
	}
	return nil
}
