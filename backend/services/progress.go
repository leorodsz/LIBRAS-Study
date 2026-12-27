package services

import (
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"libras_study/models"
)

const (
	// Refazer uma lição vale pouco, e só até certo ponto por dia: premia a
	// revisão sem deixar alguém subir no ranking repetindo a mais fácil.
	repeatXP         = 5
	maxRepeatsPerDay = 10

	// Uma lição gera poucas dezenas de resultados; mais que isso não veio do site.
	maxResults = 100

	minNicknameChars = 3
	maxNicknameChars = 20

	dayFormat = "2006-01-02"
)

// ErrLessonLocked: a lição anterior da trilha ainda não foi concluída.
var ErrLessonLocked = errors.New("lição bloqueada")

// brasilia é o fuso usado para decidir que dia é "hoje". O Brasil não tem horário
// de verão desde 2019, então o deslocamento fixo dispensa a base de fusos, que
// pode não existir no servidor.
var brasilia = time.FixedZone("BRT", -3*60*60)

// Day devolve o dia do calendário em Brasília.
func Day(t time.Time) string {
	return t.In(brasilia).Format(dayFormat)
}

// WeekStart devolve a segunda-feira da semana de t, em Brasília.
func WeekStart(t time.Time) string {
	local := t.In(brasilia)
	sinceMonday := (int(local.Weekday()) + 6) % 7 // domingo é 0 no Go
	return local.AddDate(0, 0, -sinceMonday).Format(dayFormat)
}

// Streak conta os dias seguidos com lição. Quem ainda não praticou hoje mantém a
// sequência até o fim do dia. days vem do mais recente para o mais antigo, sem repetir.
func Streak(days []string, now time.Time) int {
	if len(days) == 0 {
		return 0
	}
	expected := now.In(brasilia)
	if days[0] != expected.Format(dayFormat) {
		expected = expected.AddDate(0, 0, -1)
	}
	streak := 0
	for _, day := range days {
		if day != expected.Format(dayFormat) {
			break
		}
		streak++
		expected = expected.AddDate(0, 0, -1)
	}
	return streak
}

// ValidateResults confere se os resultados enviados fazem sentido para a lição:
// só sinais dela, e todos eles.
func ValidateResults(lesson models.Lesson, results []models.SignResult) error {
	if len(results) == 0 || len(results) > maxResults {
		return fmt.Errorf("Envie de 1 a %d resultados", maxResults)
	}
	seen := map[string]bool{}
	for _, result := range results {
		if !slices.Contains(lesson.Sinais, result.Sinal) {
			return fmt.Errorf("Há um sinal que não faz parte desta lição")
		}
		seen[result.Sinal] = true
	}
	if len(seen) != len(lesson.Sinais) {
		return fmt.Errorf("Faltam resultados de alguns sinais da lição")
	}
	return nil
}

// LessonXP decide quanto vale concluir a lição, ou devolve ErrLessonLocked.
//
// O acerto dos sinais é avaliado no navegador, porque o vídeo nunca sai de lá.
// O servidor não tem como conferir, então limita o ganho: XP fixo por lição, na
// ordem da trilha, e um teto diário para repetições.
func LessonXP(lesson models.Lesson, history models.LessonHistory) (int, error) {
	if history.Completed[lesson.Id] {
		if history.RepeatsToday >= maxRepeatsPerDay {
			return 0, nil
		}
		return repeatXP, nil
	}
	if i := lessonIndex(lesson.Id); i > 0 && !history.Completed[lessons[i-1].Id] {
		return 0, ErrLessonLocked
	}
	return lesson.XP, nil
}

// NormalizeNickname valida o apelido do ranking, que é público. Só letras do
// alfabeto latino (com acento), números, "_" e "-": isso impede e-mails e letras
// de outros alfabetos que imitam as nossas.
func NormalizeNickname(nickname string) (string, error) {
	nickname = strings.TrimSpace(nickname)
	n := utf8.RuneCountInString(nickname)
	if n < minNicknameChars || n > maxNicknameChars {
		return "", fmt.Errorf("O apelido deve ter de %d a %d caracteres", minNicknameChars, maxNicknameChars)
	}
	hasLetter := false
	for _, char := range nickname {
		switch {
		case unicode.Is(unicode.Latin, char) && unicode.IsLetter(char):
			hasLetter = true
		case char >= '0' && char <= '9', char == '_', char == '-':
		default:
			return "", fmt.Errorf("Use só letras, números, _ e - no apelido, sem espaços")
		}
	}
	if !hasLetter {
		return "", fmt.Errorf("O apelido deve ter ao menos uma letra")
	}
	return nickname, nil
}
