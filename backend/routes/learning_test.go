package routes_test

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"
	"testing"

	"libras_study/models"
	"libras_study/repositories"
	"libras_study/services"
)

// maxLessons é o limite de lições por usuário usado nos testes.
const maxLessons = 14

// fakeLearning faz o papel dos repositórios de progresso e de ranking.
type fakeLearning struct {
	completions map[int64][]models.Completion
	xp          map[int64]int
	repeats     map[int64]int
	nicknames   map[int64]string
	err         error
}

func newFakeLearning() *fakeLearning {
	return &fakeLearning{
		completions: map[int64][]models.Completion{}, xp: map[int64]int{},
		repeats: map[int64]int{}, nicknames: map[int64]string{},
	}
}

func (f *fakeLearning) CompleteLesson(_ context.Context, userID int64, c models.Completion, decide func(models.LessonHistory) (int, error)) (int, error) {
	if f.err != nil {
		return 0, f.err
	}
	history := models.LessonHistory{Completed: map[string]bool{}, RepeatsToday: f.repeats[userID]}
	for _, done := range f.completions[userID] {
		history.Completed[done.LessonID] = true
	}
	xp, err := decide(history)
	if err != nil {
		return 0, err
	}
	if history.Completed[c.LessonID] {
		f.repeats[userID]++
	}
	f.completions[userID] = append(f.completions[userID], c)
	f.xp[userID] += xp
	return xp, nil
}

func (f *fakeLearning) Summary(_ context.Context, userID int64, _ string) (models.ProgressSummary, error) {
	summary := models.ProgressSummary{XP: f.xp[userID], WeekXP: f.xp[userID]}
	for _, c := range f.completions[userID] {
		if !slices.Contains(summary.Completed, c.LessonID) {
			summary.Completed = append(summary.Completed, c.LessonID)
		}
		summary.Days = []string{c.Day}
	}
	return summary, f.err
}

func (f *fakeLearning) Top(_ context.Context, _ string, limit int) ([]models.RankingEntry, error) {
	var entries []models.RankingEntry
	for id, nickname := range f.nicknames {
		if f.xp[id] > 0 {
			entries = append(entries, models.RankingEntry{UserID: id, Nickname: nickname, XP: f.xp[id]})
		}
	}
	slices.SortFunc(entries, func(a, b models.RankingEntry) int {
		if a.XP != b.XP {
			return b.XP - a.XP
		}
		return strings.Compare(a.Nickname, b.Nickname)
	})
	return entries[:min(limit, len(entries))], f.err
}

func (f *fakeLearning) FindParticipant(_ context.Context, userID int64, _ string) (models.RankingEntry, error) {
	nickname, ok := f.nicknames[userID]
	if !ok {
		return models.RankingEntry{}, repositories.ErrNotFound
	}
	return models.RankingEntry{UserID: userID, Nickname: nickname, XP: f.xp[userID]}, nil
}

func (f *fakeLearning) CountAbove(_ context.Context, _ string, xp int) (int, error) {
	n := 0
	for id := range f.nicknames {
		if f.xp[id] > xp {
			n++
		}
	}
	return n, nil
}

func (f *fakeLearning) SaveNickname(_ context.Context, userID int64, nickname string) error {
	for id, used := range f.nicknames {
		if id != userID && strings.EqualFold(used, nickname) {
			return repositories.ErrNicknameTaken
		}
	}
	f.nicknames[userID] = nickname
	return f.err
}

func (f *fakeLearning) Leave(_ context.Context, userID int64) error {
	delete(f.nicknames, userID)
	return f.err
}

// ---------- ajudantes ----------

func (e *testEnv) loggedUser(nome string) (int64, *http.Cookie) {
	e.t.Helper()
	email := strings.ToLower(nome) + "@exemplo.com"
	id := e.addUser(nome, email, validPassword)
	return id, e.login(email, validPassword)
}

func results(signs ...string) string {
	list := []models.SignResult{}
	for _, sign := range signs {
		list = append(list, models.SignResult{Sinal: sign, Acertou: true})
	}
	return toJSON(map[string]any{"resultados": list})
}

func decode[T any](t *testing.T, body []byte) T {
	t.Helper()
	var value T
	if err := json.Unmarshal(body, &value); err != nil {
		t.Fatalf("resposta não é JSON: %v (%s)", err, body)
	}
	return value
}

type progressBody struct {
	XPGanho     int  `json:"xpGanho"`
	PrimeiraVez bool `json:"primeiraVez"`
	Progresso   struct {
		XP               int                   `json:"xp"`
		DiasSeguidos     int                   `json:"diasSeguidos"`
		PraticouHoje     bool                  `json:"praticouHoje"`
		LicoesConcluidas []string              `json:"licoesConcluidas"`
		Sinais           []models.SignProgress `json:"sinais"`
	} `json:"progresso"`
}

const (
	firstLesson  = "/me/lessons/letras-a-l/complete"
	secondLesson = "/me/lessons/letras-i-o/complete"
)

// ---------- testes ----------

func TestLessonsArePublic(t *testing.T) {
	rec := newEnv(t).do(http.MethodGet, "/lessons", "", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	body := decode[struct {
		Licoes []models.Lesson `json:"licoes"`
	}](t, rec.Body.Bytes())
	if len(body.Licoes) != len(services.Lessons()) || body.Licoes[0].Id != "letras-a-l" {
		t.Errorf("trilha inesperada: %s", rec.Body)
	}
	if strings.Contains(rec.Body.String(), "null") {
		t.Errorf("a trilha não deve ter null: %s", rec.Body)
	}
}

func TestLearningRoutesRequireLogin(t *testing.T) {
	env := newEnv(t)
	for _, route := range [][2]string{
		{http.MethodGet, "/me/progress"}, {http.MethodPost, firstLesson},
		{http.MethodGet, "/ranking"}, {http.MethodPut, "/me/ranking"}, {http.MethodDelete, "/me/ranking"},
	} {
		assertError(t, env.do(route[0], route[1], "", nil), http.StatusUnauthorized, "UNAUTHORIZED")
	}
}

func TestProgressStartsEmpty(t *testing.T) {
	env := newEnv(t)
	_, cookie := env.loggedUser("Ana")
	rec := env.do(http.MethodGet, "/me/progress", "", cookie)
	want := `{"progresso":{"xp":0,"xpSemana":0,"diasSeguidos":0,"praticouHoje":false,"licoesConcluidas":[],"sinais":[]}}`
	if got := strings.TrimSpace(rec.Body.String()); rec.Code != http.StatusOK || got != want {
		t.Errorf("status %d, corpo %s", rec.Code, got)
	}
}

func TestCompleteLessonFollowsTheTrail(t *testing.T) {
	env := newEnv(t)
	ana, cookie := env.loggedUser("Ana")

	assertError(t, env.do(http.MethodPost, secondLesson, results("i", "o"), cookie), http.StatusConflict, "LESSON_LOCKED")

	// XP e id de usuário enviados pelo cliente são ignorados.
	forged := `{"xp":9999,"userId":1,"resultados":[{"sinal":"a","acertou":true},{"sinal":"l","acertou":false}]}`
	first := decode[progressBody](t, env.do(http.MethodPost, firstLesson, forged, cookie).Body.Bytes())
	if first.XPGanho != 10 || !first.PrimeiraVez || first.Progresso.XP != 10 ||
		first.Progresso.DiasSeguidos != 1 || !first.Progresso.PraticouHoje {
		t.Errorf("primeira conclusão: %+v", first)
	}
	repeat := decode[progressBody](t, env.do(http.MethodPost, firstLesson, results("a", "l"), cookie).Body.Bytes())
	if repeat.XPGanho != 5 || repeat.PrimeiraVez {
		t.Errorf("repetição: %+v", repeat)
	}
	second := decode[progressBody](t, env.do(http.MethodPost, secondLesson, results("i", "o"), cookie).Body.Bytes())
	if second.XPGanho != 10 || !slices.Equal(second.Progresso.LicoesConcluidas, []string{"letras-a-l", "letras-i-o"}) {
		t.Errorf("segunda lição: %+v", second)
	}

	// O progresso de uma pessoa não aparece para outra.
	bia, other := env.loggedUser("Bia")
	if empty := decode[progressBody](t, env.do(http.MethodGet, "/me/progress", "", other).Body.Bytes()); empty.Progresso.XP != 0 {
		t.Errorf("Bia recebeu progresso de outra pessoa: %+v", empty)
	}
	if len(env.learning.completions[ana]) != 3 || len(env.learning.completions[bia]) != 0 {
		t.Errorf("gravações: %+v", env.learning.completions)
	}
}

func TestCompleteLessonRejectsBadInput(t *testing.T) {
	env := newEnv(t)
	ana, cookie := env.loggedUser("Ana")
	assertError(t, env.do(http.MethodPost, "/me/lessons/nao-existe/complete", results("a"), cookie), http.StatusNotFound, "LESSON_NOT_FOUND")
	assertError(t, env.do(http.MethodPost, firstLesson, `{`, cookie), http.StatusBadRequest, "INVALID_JSON")
	for _, body := range []string{`{}`, results("a"), results("a", "l", "o")} {
		assertError(t, env.do(http.MethodPost, firstLesson, body, cookie), http.StatusBadRequest, "VALIDATION_ERROR")
	}
	if len(env.learning.completions[ana]) != 0 {
		t.Error("entrada inválida não pode gravar progresso")
	}
}

func TestCompleteLessonLimits(t *testing.T) {
	env := newEnv(t)
	_, cookie := env.loggedUser("Ana")
	// Lição bloqueada não gasta o limite.
	for range maxLessons + 1 {
		assertError(t, env.do(http.MethodPost, secondLesson, results("i", "o"), cookie), http.StatusConflict, "LESSON_LOCKED")
	}
	var last progressBody
	for range maxLessons {
		last = decode[progressBody](t, env.do(http.MethodPost, firstLesson, results("a", "l"), cookie).Body.Bytes())
	}
	// 10 da primeira vez + 10 repetições de 5; o que passou disso valeu 0.
	if last.XPGanho != 0 || last.Progresso.XP != 60 {
		t.Errorf("teto diário de repetições: %+v", last)
	}
	rec := env.do(http.MethodPost, firstLesson, results("a", "l"), cookie)
	assertError(t, rec, http.StatusTooManyRequests, "TOO_MANY_REQUESTS")
	if rec.Header().Get("Retry-After") == "" {
		t.Error("429 sem Retry-After")
	}
	// O limite é por pessoa.
	_, other := env.loggedUser("Bia")
	if rec := env.do(http.MethodPost, firstLesson, results("a", "l"), other); rec.Code != http.StatusOK {
		t.Errorf("Bia foi barrada pelo limite de Ana: %d", rec.Code)
	}
}

func TestLearningHidesInternalErrors(t *testing.T) {
	env := newEnv(t)
	_, cookie := env.loggedUser("Ana")
	env.learning.err = errors.New("detalhe secreto do banco")
	for _, rec := range []interface {
		Result() *http.Response
	}{
		env.do(http.MethodGet, "/me/progress", "", cookie),
		env.do(http.MethodPost, firstLesson, results("a", "l"), cookie),
		env.do(http.MethodGet, "/ranking", "", cookie),
		env.do(http.MethodPut, "/me/ranking", `{"apelido":"Ana"}`, cookie),
		env.do(http.MethodDelete, "/me/ranking", "", cookie),
	} {
		response := rec.Result()
		var body [512]byte
		n, _ := response.Body.Read(body[:])
		if response.StatusCode != http.StatusInternalServerError || strings.Contains(string(body[:n]), "secreto") {
			t.Errorf("status %d, corpo %s", response.StatusCode, body[:n])
		}
	}
}

type rankingBody struct {
	Ranking struct {
		SemanaDesde string `json:"semanaDesde"`
		Posicoes    []struct {
			Posicao int    `json:"posicao"`
			Apelido string `json:"apelido"`
			XP      int    `json:"xp"`
			Voce    bool   `json:"voce"`
		} `json:"posicoes"`
		Voce *struct {
			Apelido string `json:"apelido"`
			XP      int    `json:"xp"`
			Posicao *int   `json:"posicao"`
		} `json:"voce"`
	} `json:"ranking"`
}

func TestRankingIsOptIn(t *testing.T) {
	env := newEnv(t)
	_, ana := env.loggedUser("Ana")
	env.do(http.MethodPost, firstLesson, results("a", "l"), ana)

	// Pontuou, mas não escolheu participar: não aparece.
	rec := env.do(http.MethodGet, "/ranking", "", ana)
	if got := decode[rankingBody](t, rec.Body.Bytes()).Ranking; len(got.Posicoes) != 0 || got.Voce != nil {
		t.Fatalf("apareceu sem participar: %s", rec.Body)
	}
	if !strings.Contains(rec.Body.String(), `"posicoes":[]`) {
		t.Errorf("lista vazia deve ser [], não null: %s", rec.Body)
	}

	if rec := env.do(http.MethodPut, "/me/ranking", `{"apelido":" Coruja "}`, ana); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"Coruja"`) {
		t.Fatalf("entrar no ranking: %d %s", rec.Code, rec.Body)
	}
	if got := decode[rankingBody](t, env.do(http.MethodGet, "/ranking", "", ana).Body.Bytes()).Ranking; len(got.Posicoes) != 1 || !got.Posicoes[0].Voce {
		t.Errorf("deveria aparecer depois de entrar: %+v", got)
	}

	if rec := env.do(http.MethodDelete, "/me/ranking", "", ana); rec.Code != http.StatusNoContent {
		t.Fatalf("sair do ranking: %d", rec.Code)
	}
	if got := decode[rankingBody](t, env.do(http.MethodGet, "/ranking", "", ana).Body.Bytes()).Ranking; len(got.Posicoes) != 0 || got.Voce != nil {
		t.Errorf("deveria sumir depois de sair: %+v", got)
	}
}

func TestRankingPositions(t *testing.T) {
	env := newEnv(t)
	cookies := map[string]*http.Cookie{}
	for name, xp := range map[string]int{"Ana": 30, "Bia": 50, "Caio": 30, "Davi": 10, "Eva": 0} {
		id, cookie := env.loggedUser(name)
		cookies[name] = cookie
		env.learning.xp[id] = xp
		env.learning.nicknames[id] = "ap_" + name
	}
	rec := env.do(http.MethodGet, "/ranking", "", cookies["Caio"])
	got := decode[rankingBody](t, rec.Body.Bytes()).Ranking
	var lines []string
	for _, p := range got.Posicoes {
		lines = append(lines, toJSON([]any{p.Posicao, p.Apelido, p.Voce}))
	}
	want := []string{`[1,"ap_Bia",false]`, `[2,"ap_Ana",false]`, `[2,"ap_Caio",true]`, `[4,"ap_Davi",false]`}
	if !slices.Equal(lines, want) {
		t.Errorf("posições = %v, esperado %v", lines, want)
	}
	if got.Voce == nil || got.Voce.Posicao == nil || *got.Voce.Posicao != 2 {
		t.Errorf("posição de quem consulta: %+v", got.Voce)
	}
	// Só o apelido é público.
	for _, private := range []string{"@exemplo.com", `"id"`, "userId", "email", "nome"} {
		if strings.Contains(rec.Body.String(), private) {
			t.Errorf("o ranking expõe %q: %s", private, rec.Body)
		}
	}
	// Quem participa mas ainda não pontuou fica sem posição.
	eva := decode[rankingBody](t, env.do(http.MethodGet, "/ranking", "", cookies["Eva"]).Body.Bytes()).Ranking.Voce
	if eva == nil || eva.Posicao != nil || eva.XP != 0 {
		t.Errorf("Eva: %+v", eva)
	}
}

func TestRankingNickname(t *testing.T) {
	env := newEnv(t)
	_, ana := env.loggedUser("Ana")
	_, bia := env.loggedUser("Bia")
	for _, bad := range []string{`{}`, `{"apelido":"ab"}`, `{"apelido":"ana@exemplo.com"}`, `{"apelido":"<script>"}`} {
		assertError(t, env.do(http.MethodPut, "/me/ranking", bad, ana), http.StatusBadRequest, "VALIDATION_ERROR")
	}
	env.do(http.MethodPut, "/me/ranking", `{"apelido":"Coruja"}`, ana)
	assertError(t, env.do(http.MethodPut, "/me/ranking", `{"apelido":"coruja"}`, bia), http.StatusConflict, "NICKNAME_TAKEN")
	if rec := env.do(http.MethodPut, "/me/ranking", `{"apelido":"Arara"}`, ana); rec.Code != http.StatusOK {
		t.Errorf("trocar o próprio apelido: %d", rec.Code)
	}
}
