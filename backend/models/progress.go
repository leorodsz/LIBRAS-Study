package models

import "time"

// Dias (Day) circulam como texto "2006-01-02": é o dia do calendário no horário
// de Brasília, sem hora nem fuso para confundir.

// Word é uma palavra para soletrar, com os sinais na ordem.
type Word struct {
	Texto  string   `json:"texto"`
	Sinais []string `json:"sinais"`
}

// Lesson é uma lição da trilha.
type Lesson struct {
	Id        string   `json:"id"`
	Unidade   string   `json:"unidade"`
	Titulo    string   `json:"titulo"`
	Descricao string   `json:"descricao"`
	Sinais    []string `json:"sinais"`
	Palavras  []Word   `json:"palavras"`
	XP        int      `json:"xp"`
}

// SignResult é o resultado de um sinal dentro de uma lição, enviado pelo site.
type SignResult struct {
	Sinal   string `json:"sinal"`
	Acertou bool   `json:"acertou"`
}

// Completion é uma lição que a pessoa acabou de terminar.
type Completion struct {
	LessonID string
	Results  []SignResult
	At       time.Time
	Day      string
}

// LessonHistory é o que as regras de XP precisam saber do passado da pessoa.
type LessonHistory struct {
	Completed    map[string]bool // lições já concluídas
	RepeatsToday int             // lições refeitas hoje (as que valem menos XP)
}

// SignProgress soma acertos e erros de um sinal.
type SignProgress struct {
	Sinal   string `json:"sinal"`
	Acertos int    `json:"acertos"`
	Erros   int    `json:"erros"`
}

// ProgressSummary é o progresso como está no banco.
type ProgressSummary struct {
	XP        int
	WeekXP    int
	Completed []string // na ordem em que foram concluídas pela primeira vez
	Days      []string // dias com lição, do mais recente para o mais antigo
	Signs     []SignProgress
}

// RankingEntry é um participante do ranking da semana.
type RankingEntry struct {
	UserID   int64
	Nickname string
	XP       int
}
