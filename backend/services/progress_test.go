package services

import (
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"libras_study/models"
)

func at(t *testing.T, value string) time.Time {
	t.Helper()
	parsed, err := time.Parse(time.RFC3339, value)
	if err != nil {
		t.Fatal(err)
	}
	return parsed
}

func TestLessonsAreConsistent(t *testing.T) {
	known := []string{"a", "c", "e", "i", "l", "o", "eu-te-amo", "de-boa"} // os do site
	ids := map[string]bool{}
	taught := map[string]bool{}
	for _, lesson := range Lessons() {
		if ids[lesson.Id] || len(lesson.Id) > 40 {
			t.Errorf("id repetido ou longo demais para a coluna: %q", lesson.Id)
		}
		ids[lesson.Id] = true
		if lesson.XP <= repeatXP {
			t.Errorf("%s: concluir pela primeira vez deve valer mais que repetir", lesson.Id)
		}
		if lesson.Palavras == nil {
			t.Errorf("%s: palavras deve ser [] no JSON, não null", lesson.Id)
		}
		inWords := map[string]bool{}
		previous := ""
		for _, word := range lesson.Palavras {
			// Na câmera, a mão que terminou uma palavra ainda está no ar na seguinte.
			if word.Sinais[0] == previous {
				t.Errorf("%s: %q começa com a letra que terminou a palavra anterior", lesson.Id, word.Texto)
			}
			previous = word.Sinais[len(word.Sinais)-1]
			spelled := ""
			for i, sign := range word.Sinais {
				if !taught[sign] {
					t.Errorf("%s: %q usa %q antes de ele ser ensinado", lesson.Id, word.Texto, sign)
				}
				if i > 0 && word.Sinais[i-1] == sign {
					t.Errorf("%s: %q repete letra em seguida, e o site não distingue uma da outra", lesson.Id, word.Texto)
				}
				inWords[sign] = true
				spelled += sign
			}
			plain := strings.NewReplacer("Á", "A", "Ó", "O").Replace(word.Texto)
			if !strings.EqualFold(plain, spelled) {
				t.Errorf("%s: %q está soletrada como %q", lesson.Id, word.Texto, spelled)
			}
		}
		for _, sign := range lesson.Sinais {
			if !slices.Contains(known, sign) {
				t.Errorf("%s: sinal desconhecido %q", lesson.Id, sign)
			}
			if len(lesson.Palavras) > 0 && !inWords[sign] {
				t.Errorf("%s: %q não aparece em nenhuma palavra", lesson.Id, sign)
			}
			taught[sign] = true
		}
		if len(lesson.Palavras) > 0 && len(inWords) != len(lesson.Sinais) {
			t.Errorf("%s: as palavras usam sinais fora da lista da lição", lesson.Id)
		}
	}
}

func TestDayAndWeekUseBrasilia(t *testing.T) {
	tests := []struct{ instant, day, week string }{
		{"2026-12-27T15:00:00Z", "2026-12-27", "2026-12-21"}, // domingo ainda é da semana anterior
		{"2026-12-28T02:59:59Z", "2026-12-27", "2026-12-21"}, // 23h59 de domingo em Brasília
		{"2026-12-28T03:00:00Z", "2026-12-28", "2026-12-28"}, // virou segunda
		{"2027-01-01T12:00:00Z", "2027-01-01", "2026-12-28"}, // semana que atravessa o ano
	}
	for _, tt := range tests {
		instant := at(t, tt.instant)
		if got := Day(instant); got != tt.day {
			t.Errorf("Day(%s) = %s, esperado %s", tt.instant, got, tt.day)
		}
		if got := WeekStart(instant); got != tt.week {
			t.Errorf("WeekStart(%s) = %s, esperado %s", tt.instant, got, tt.week)
		}
	}
}

func TestStreak(t *testing.T) {
	now := at(t, "2027-01-02T01:00:00Z") // 22h de 01/01 em Brasília
	tests := []struct {
		name string
		days []string
		want int
	}{
		{"nunca praticou", nil, 0},
		{"só hoje", []string{"2027-01-01"}, 1},
		{"hoje e os dois dias antes, virando o ano", []string{"2027-01-01", "2026-12-31", "2026-12-30"}, 3},
		{"ainda não praticou hoje: mantém", []string{"2026-12-31", "2026-12-30"}, 2},
		{"pulou ontem: zera", []string{"2026-12-30", "2026-12-29"}, 0},
		{"buraco no meio", []string{"2027-01-01", "2026-12-30"}, 1},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := Streak(tt.days, now); got != tt.want {
				t.Errorf("Streak = %d, esperado %d", got, tt.want)
			}
		})
	}
}

func TestLessonXP(t *testing.T) {
	first, second := lessons[0], lessons[1]
	done := func(ids ...string) map[string]bool {
		m := map[string]bool{}
		for _, id := range ids {
			m[id] = true
		}
		return m
	}
	tests := []struct {
		name    string
		lesson  models.Lesson
		history models.LessonHistory
		want    int
		err     error
	}{
		{"primeira lição", first, models.LessonHistory{}, first.XP, nil},
		{"segunda sem a primeira", second, models.LessonHistory{}, 0, ErrLessonLocked},
		{"segunda depois da primeira", second, models.LessonHistory{Completed: done(first.Id)}, second.XP, nil},
		{"repetir vale pouco", first, models.LessonHistory{Completed: done(first.Id), RepeatsToday: maxRepeatsPerDay - 1}, repeatXP, nil},
		{"teto de repetições do dia", first, models.LessonHistory{Completed: done(first.Id), RepeatsToday: maxRepeatsPerDay}, 0, nil},
		{"o teto não vale para lição nova", second, models.LessonHistory{Completed: done(first.Id), RepeatsToday: maxRepeatsPerDay}, second.XP, nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := LessonXP(tt.lesson, tt.history)
			if got != tt.want || !errors.Is(err, tt.err) {
				t.Errorf("LessonXP = %d, %v; esperado %d, %v", got, err, tt.want, tt.err)
			}
		})
	}
}

func TestValidateResults(t *testing.T) {
	lesson := lessons[0] // A e L
	a, l := models.SignResult{Sinal: "a", Acertou: true}, models.SignResult{Sinal: "l"}
	tests := []struct {
		name    string
		results []models.SignResult
		ok      bool
	}{
		{"todos os sinais, mesmo com erro", []models.SignResult{a, l, a}, true},
		{"vazio", nil, false},
		{"falta um sinal", []models.SignResult{a}, false},
		{"sinal de outra lição", []models.SignResult{a, l, {Sinal: "o"}}, false},
		{"resultados demais", slices.Repeat([]models.SignResult{a, l}, maxResults), false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := ValidateResults(lesson, tt.results); (err == nil) != tt.ok {
				t.Errorf("erro = %v, esperado válido = %v", err, tt.ok)
			}
		})
	}
}

func TestNormalizeNickname(t *testing.T) {
	for _, valid := range []string{"Ana", "  joão_2 ", "Zé-da-Libras", "abcdefghijklmnopqrst"} {
		if got, err := NormalizeNickname(valid); err != nil || got != strings.TrimSpace(valid) {
			t.Errorf("NormalizeNickname(%q) = %q, %v", valid, got, err)
		}
	}
	for _, invalid := range []string{"", "ab", "abcdefghijklmnopqrstu", "ana@x.com", "Ana Maria", "123", "<b>oi</b>", "аna" /* а cirílico */, "ana\u200b"} {
		if got, err := NormalizeNickname(invalid); err == nil {
			t.Errorf("NormalizeNickname(%q) aceitou %q", invalid, got)
		}
	}
}
