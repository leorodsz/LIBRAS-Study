package controllers

import (
	"errors"
	"log/slog"
	"net/http"
	"time"

	"libras_study/repositories"
	"libras_study/respond"
	"libras_study/services"
)

// rankingSize é quantas pessoas aparecem na lista.
const rankingSize = 20

// RankingHandler cuida do ranking da semana. Participar é uma escolha: só
// aparece quem cadastrar um apelido, e a resposta nunca traz id, nome ou e-mail.
type RankingHandler struct {
	ranking RankingStore
	logger  *slog.Logger
}

func NewRankingHandler(ranking RankingStore, logger *slog.Logger) *RankingHandler {
	if logger == nil {
		logger = slog.Default()
	}
	return &RankingHandler{ranking: ranking, logger: logger}
}

type rankingLine struct {
	Posicao int    `json:"posicao"`
	Apelido string `json:"apelido"`
	XP      int    `json:"xp"`
	Voce    bool   `json:"voce"`
}

type rankingSelf struct {
	Apelido string `json:"apelido"`
	XP      int    `json:"xp"`
	Posicao *int   `json:"posicao"` // null enquanto não pontuar na semana
}

type rankingResponse struct {
	SemanaDesde string        `json:"semanaDesde"`
	Posicoes    []rankingLine `json:"posicoes"`
	Voce        *rankingSelf  `json:"voce"` // null para quem não participa
}

// Week: GET /ranking — quem mais ganhou XP desde segunda-feira.
func (h *RankingHandler) Week(w http.ResponseWriter, r *http.Request) {
	session, ok := currentSession(w, r, h.logger)
	if !ok {
		return
	}
	weekStart := services.WeekStart(time.Now())
	entries, err := h.ranking.Top(r.Context(), weekStart, rankingSize)
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao buscar ranking", err)
		return
	}

	response := rankingResponse{SemanaDesde: weekStart, Posicoes: make([]rankingLine, 0, len(entries))}
	for i, entry := range entries {
		position := i + 1
		if i > 0 && entry.XP == entries[i-1].XP {
			position = response.Posicoes[i-1].Posicao // empate divide a posição
		}
		response.Posicoes = append(response.Posicoes, rankingLine{
			Posicao: position, Apelido: entry.Nickname, XP: entry.XP, Voce: entry.UserID == session.UserID,
		})
	}

	self, err := h.ranking.FindParticipant(r.Context(), session.UserID, weekStart)
	if err != nil && !errors.Is(err, repositories.ErrNotFound) {
		respond.InternalError(w, r, h.logger, "erro ao buscar participante do ranking", err)
		return
	}
	if err == nil {
		response.Voce = &rankingSelf{Apelido: self.Nickname, XP: self.XP}
		if self.XP > 0 {
			above, err := h.ranking.CountAbove(r.Context(), weekStart, self.XP)
			if err != nil {
				respond.InternalError(w, r, h.logger, "erro ao calcular posição no ranking", err)
				return
			}
			position := above + 1
			response.Voce.Posicao = &position
		}
	}
	respond.JSON(w, http.StatusOK, map[string]any{"ranking": response})
}

type joinRankingRequest struct {
	Apelido string `json:"apelido"`
}

// Join: PUT /me/ranking com {apelido}. Entra no ranking ou troca o apelido.
func (h *RankingHandler) Join(w http.ResponseWriter, r *http.Request) {
	session, ok := currentSession(w, r, h.logger)
	if !ok {
		return
	}
	var in joinRankingRequest
	if !respond.DecodeJSON(w, r, &in) {
		return
	}
	nickname, err := services.NormalizeNickname(in.Apelido)
	if err != nil {
		respond.Error(w, http.StatusBadRequest, respond.CodeValidation, err.Error())
		return
	}
	err = h.ranking.SaveNickname(r.Context(), session.UserID, nickname)
	if errors.Is(err, repositories.ErrNicknameTaken) {
		respond.Error(w, http.StatusConflict, respond.CodeNicknameTaken, "Este apelido já está em uso")
		return
	}
	if err != nil {
		respond.InternalError(w, r, h.logger, "erro ao gravar apelido", err)
		return
	}
	respond.JSON(w, http.StatusOK, map[string]string{"apelido": nickname})
}

// Leave: DELETE /me/ranking. Sai do ranking sem perder o progresso.
func (h *RankingHandler) Leave(w http.ResponseWriter, r *http.Request) {
	session, ok := currentSession(w, r, h.logger)
	if !ok {
		return
	}
	if err := h.ranking.Leave(r.Context(), session.UserID); err != nil {
		respond.InternalError(w, r, h.logger, "erro ao sair do ranking", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
