package repositories

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"libras_study/models"
)

// maxStreakDays limita quantos dias são lidos para contar a sequência.
const maxStreakDays = 1000

// ProgressRepository concentra o SQL de lesson_completions e sign_progress.
type ProgressRepository struct {
	db *sql.DB
}

func NewProgressRepository(db *sql.DB) *ProgressRepository {
	return &ProgressRepository{db: db}
}

// CompleteLesson grava uma lição concluída. A linha do usuário fica travada até o
// fim da transação, então envios simultâneos da mesma pessoa entram em fila e o
// segundo já enxerga o que o primeiro gravou.
func (r *ProgressRepository) CompleteLesson(ctx context.Context, userID int64, c models.Completion, decide func(models.LessonHistory) (int, error)) (int, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("abrir transação do progresso: %w", err)
	}
	defer tx.Rollback() // sem efeito depois do Commit

	var id int64
	err = tx.QueryRowContext(ctx, `SELECT id FROM users WHERE id = ? FOR UPDATE`, userID).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, fmt.Errorf("travar usuário: %w", err)
	}

	history, err := lessonHistory(ctx, tx, userID, c.Day)
	if err != nil {
		return 0, err
	}
	xp, err := decide(history)
	if err != nil {
		return 0, err
	}

	const insertCompletion = `INSERT INTO lesson_completions (user_id, lesson_id, xp, completed_at, completed_on) VALUES (?, ?, ?, ?, ?)`
	if _, err := tx.ExecContext(ctx, insertCompletion, userID, c.LessonID, xp, c.At.UTC(), c.Day); err != nil {
		return 0, fmt.Errorf("gravar lição concluída: %w", err)
	}

	const upsertSign = `INSERT INTO sign_progress (user_id, sign_id, hits, misses, last_practiced_at) VALUES (?, ?, ?, ?, ?)
		ON DUPLICATE KEY UPDATE hits = hits + VALUES(hits), misses = misses + VALUES(misses), last_practiced_at = VALUES(last_practiced_at)`
	for _, sign := range sumBySign(c.Results) {
		if _, err := tx.ExecContext(ctx, upsertSign, userID, sign.Sinal, sign.Acertos, sign.Erros, c.At.UTC()); err != nil {
			return 0, fmt.Errorf("gravar progresso do sinal: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("confirmar progresso: %w", err)
	}
	return xp, nil
}

func lessonHistory(ctx context.Context, tx *sql.Tx, userID int64, day string) (models.LessonHistory, error) {
	// Hoje, tudo que passar da primeira conclusão de cada lição é repetição.
	const query = `SELECT lesson_id, SUM(completed_on = ?), MIN(completed_on) = ? FROM lesson_completions WHERE user_id = ? GROUP BY lesson_id`

	history := models.LessonHistory{Completed: map[string]bool{}}
	rows, err := tx.QueryContext(ctx, query, day, day, userID)
	if err != nil {
		return history, fmt.Errorf("buscar lições concluídas: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var (
			lesson     string
			today      int
			firstToday bool
		)
		if err := rows.Scan(&lesson, &today, &firstToday); err != nil {
			return history, fmt.Errorf("ler lição concluída: %w", err)
		}
		history.Completed[lesson] = true
		if firstToday {
			today--
		}
		history.RepeatsToday += today
	}
	return history, rows.Err()
}

func sumBySign(results []models.SignResult) []models.SignProgress {
	index := map[string]int{}
	var signs []models.SignProgress
	for _, result := range results {
		i, ok := index[result.Sinal]
		if !ok {
			i = len(signs)
			index[result.Sinal] = i
			signs = append(signs, models.SignProgress{Sinal: result.Sinal})
		}
		if result.Acertou {
			signs[i].Acertos++
		} else {
			signs[i].Erros++
		}
	}
	return signs
}

// Summary reúne o progresso da pessoa. weekStart é a segunda-feira da semana.
func (r *ProgressRepository) Summary(ctx context.Context, userID int64, weekStart string) (models.ProgressSummary, error) {
	var summary models.ProgressSummary

	const totals = `SELECT COALESCE(SUM(xp), 0), COALESCE(SUM(CASE WHEN completed_on >= ? THEN xp ELSE 0 END), 0) FROM lesson_completions WHERE user_id = ?`
	if err := r.db.QueryRowContext(ctx, totals, weekStart, userID).Scan(&summary.XP, &summary.WeekXP); err != nil {
		return summary, fmt.Errorf("somar XP: %w", err)
	}

	var err error
	const completed = `SELECT lesson_id FROM lesson_completions WHERE user_id = ? GROUP BY lesson_id ORDER BY MIN(id)`
	if summary.Completed, err = r.strings(ctx, completed, userID); err != nil {
		return summary, fmt.Errorf("listar lições concluídas: %w", err)
	}
	const days = `SELECT DATE_FORMAT(completed_on, '%Y-%m-%d') FROM lesson_completions WHERE user_id = ? GROUP BY completed_on ORDER BY completed_on DESC LIMIT ?`
	if summary.Days, err = r.strings(ctx, days, userID, maxStreakDays); err != nil {
		return summary, fmt.Errorf("listar dias praticados: %w", err)
	}

	rows, err := r.db.QueryContext(ctx, `SELECT sign_id, hits, misses FROM sign_progress WHERE user_id = ? ORDER BY sign_id`, userID)
	if err != nil {
		return summary, fmt.Errorf("listar progresso dos sinais: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var sign models.SignProgress
		if err := rows.Scan(&sign.Sinal, &sign.Acertos, &sign.Erros); err != nil {
			return summary, fmt.Errorf("ler progresso do sinal: %w", err)
		}
		summary.Signs = append(summary.Signs, sign)
	}
	return summary, rows.Err()
}

// strings executa uma consulta de uma coluna só.
func (r *ProgressRepository) strings(ctx context.Context, query string, args ...any) ([]string, error) {
	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []string
	for rows.Next() {
		var value string
		if err := rows.Scan(&value); err != nil {
			return nil, err
		}
		list = append(list, value)
	}
	return list, rows.Err()
}
