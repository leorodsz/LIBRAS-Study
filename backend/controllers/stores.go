package controllers

import (
	"context"
	"time"

	"libras_study/models"
)

// As interfaces ficam aqui (onde são usadas) para que os testes possam usar
// repositórios falsos no lugar do MySQL. Os tipos de repositories as satisfazem.

// UserStore é o que os handlers precisam para persistir usuários.
type UserStore interface {
	Create(ctx context.Context, user models.User) (int64, error)
	FindByID(ctx context.Context, id int64) (models.User, error)
	FindCredentialsByEmail(ctx context.Context, email string) (int64, string, error)
	FindPasswordHashByID(ctx context.Context, id int64) (string, error)
	UpdateProfile(ctx context.Context, id int64, nome, email string) error
	UpdatePassword(ctx context.Context, id int64, hash string) error
	Delete(ctx context.Context, id int64) error
	EmailExists(ctx context.Context, email string) (bool, error)
	EmailExistsForOtherUser(ctx context.Context, email string, id int64) (bool, error)
}

// SessionStore é o que os handlers precisam para gerenciar sessões.
type SessionStore interface {
	Create(ctx context.Context, userID int64, tokenHash string, expiresAt time.Time) error
	FindUserID(ctx context.Context, tokenHash string) (int64, error)
	Delete(ctx context.Context, tokenHash string) error
	DeleteOthers(ctx context.Context, userID int64, keepTokenHash string) error
	DeleteExpired(ctx context.Context, userID int64) error
}

// ProgressStore guarda as lições concluídas e os acertos por sinal.
type ProgressStore interface {
	// CompleteLesson lê o histórico, pergunta a decide quanto XP dar e grava,
	// tudo com o usuário travado: dois envios simultâneos não contam como duas
	// "primeiras vezes". Se decide devolver erro, nada é gravado.
	CompleteLesson(ctx context.Context, userID int64, c models.Completion, decide func(models.LessonHistory) (int, error)) (int, error)
	Summary(ctx context.Context, userID int64, weekStart string) (models.ProgressSummary, error)
}

// RankingStore guarda quem participa do ranking e soma o XP da semana.
type RankingStore interface {
	Top(ctx context.Context, weekStart string, limit int) ([]models.RankingEntry, error)
	FindParticipant(ctx context.Context, userID int64, weekStart string) (models.RankingEntry, error)
	CountAbove(ctx context.Context, weekStart string, xp int) (int, error)
	SaveNickname(ctx context.Context, userID int64, nickname string) error
	Leave(ctx context.Context, userID int64) error
}
