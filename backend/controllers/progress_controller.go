package controllers

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"libras_study/models"
	"libras_study/ratelimit"
	"libras_study/repositories"
	"libras_study/respond"
	"libras_study/services"
)

// ProgressHandler cuida da trilha de lições e do progresso do usuário logado.
type ProgressHandler struct {
	progress ProgressStore
	limiter  *ratelimit.Limiter // lições concluídas por usuário
	logger   *slog.Logger
}

func NewProgressHandler(progress ProgressStore, limiter *ratelimit.Limiter, logger *slog.Logger) *ProgressHandler {
	if logger == nil {
		logger = slog.Default()
	}
	return &ProgressHandler{progress: progress, limiter: limiter, logger: logger}
}

type progressResponse struct {
	XP               int                   `json:"xp"`
	XPSemana         int                   `json:"xpSemana"`
	DiasSeguidos     int                   `json:"diasSeguidos"`
	PraticouHoje     bool                  `json:"praticouHoje"`
	LicoesConcluidas []string              `json:"licoesConcluidas"`
	Sinais           []models.SignProgress `json:"sinais"`
}

// Lessons: GET /lessons — a trilha. É pública para quem quer ver o conteúdo
// antes de criar a conta.
func (h *ProgressHandler) Lessons(w http.ResponseWriter, r *http.Request) {
	respond.JSON(w, http.StatusOK, map[string]any{"licoes": services.Lessons()})
}

// Me: GET /me/progress — progresso do usuário logado.
func (h *ProgressHandler) Me(w http.ResponseWriter, r *http.Request) {
	session, ok := currentSession(w, r, h.logger)
	if !ok {
		return
	}
	progress, ok := h.load(w, r, session.UserID, time.Now())
	if !ok {
		return
	}
	respond.JSON(w, http.StatusOK, map[string]any{"progresso": progress})
}

type completeLessonRequest struct {
	Resultados []models.SignResult `json:"resultados"`
}

// Complete: POST /me/lessons/{id}/complete com {resultados: [{sinal, acertou}]}.
// O site informa só o que a pessoa acertou; quem decide o XP é o servidor.
func (h *ProgressHandler) Complete(w http.ResponseWriter, r *http.Request) {
	session, ok := currentSession(w, r, h.logger)
	if !ok {
		return
	}
	lesson, found := services.FindLesson(r.PathValue("id"))
	if !found {
		respond.Error(w, http.StatusNotFound, respond.CodeLessonNotFound, "Lição não encontrada")
		return
	}
	var in completeLessonRequest
	if !respond.DecodeJSON(w, r, &in) {
		return
	}
	if err := services.ValidateResults(lesson, in.Resultados); err != nil {
		respond.Error(w, http.StatusBadRequest, respond.CodeValidation, err.Error())
		return
	}

	key := "user:" + strconv.FormatInt(session.UserID, 10)
	if !acquireAttempt(w, h.limiter, key) {
		return
	}
	now := time.Now()
	firstTime := false
	completion := models.Completion{LessonID: lesson.Id, Results: in.Resultados, At: now, Day: services.Day(now)}
	xp, err := h.progress.CompleteLesson(r.Context(), session.UserID, completion, func(history models.LessonHistory) (int, error) {
		firstTime = !history.Completed[lesson.Id]
		return services.LessonXP(lesson, history)
	})
	if err != nil {
		h.limiter.Release(key)
	}
	switch {
	case errors.Is(err, services.ErrLessonLocked):
		respond.Error(w, http.StatusConflict, respond.CodeLessonLocked, "Conclua a lição anterior para liberar esta")
		return
	case errors.Is(err, repositories.ErrNotFound):
		respond.Error(w, http.StatusUnauthorized, respond.CodeUnauthorized, "Faça login para continuar")
		return
	case err != nil:
		respond.InternalError(w, r, h.logger, "erro ao gravar lição concluída", err)
		return
	}
	h.limiter.Count(key)

	progress, ok := h.load(w, r, session.UserID, now)
	if !ok {
		return
	}
	respond.JSON(w, http.StatusOK, map[string]any{"xpGanho": xp, "primeiraVez": firstTime, "progresso": progress})
}

// load monta o progresso. Se falhar, já responde 500.
func (h *ProgressHandler) load(w http.ResponseWriter, r *http.Request, userID int64, now time.Time) (progressResponse, bool) {
	summary, err := h.progress.Summary(r.Context(), userID, services.WeekStart(now))
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao buscar progresso", err)
		return progressResponse{}, false
	}
	return progressResponse{
		XP:           summary.XP,
		XPSemana:     summary.WeekXP,
		DiasSeguidos: services.Streak(summary.Days, now),
		PraticouHoje: len(summary.Days) > 0 && summary.Days[0] == services.Day(now),
		// No JSON, lista vazia em vez de null.
		LicoesConcluidas: append([]string{}, summary.Completed...),
		Sinais:           append([]models.SignProgress{}, summary.Signs...),
	}, true
}
