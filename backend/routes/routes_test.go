package routes_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"libras_study/controllers"
	"libras_study/middlewares"
	"libras_study/models"
	"libras_study/ratelimit"
	"libras_study/repositories"
	"libras_study/routes"
	"libras_study/services"
)

// ---------- repositórios falsos (no lugar do MySQL) ----------

// fakeUsers guarda usuários em memória. Password guarda o HASH, como no banco.
type fakeUsers struct {
	mu     sync.Mutex // os testes de rajada usam o fake em paralelo
	users  map[int64]models.User
	nextID int64
	err    error // se definido, todo método devolve esse erro (simula falha do banco)
}

func newFakeUsers() *fakeUsers {
	return &fakeUsers{users: map[int64]models.User{}, nextID: 1}
}

func (f *fakeUsers) Create(_ context.Context, u models.User) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return 0, f.err
	}
	u.Id = f.nextID
	f.nextID++
	f.users[u.Id] = u
	return u.Id, nil
}

func (f *fakeUsers) FindByID(_ context.Context, id int64) (models.User, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return models.User{}, f.err
	}
	u, ok := f.users[id]
	if !ok {
		return models.User{}, repositories.ErrNotFound
	}
	u.Password = "" // o repositório real nunca seleciona a senha
	return u, nil
}

func (f *fakeUsers) FindCredentialsByEmail(_ context.Context, email string) (int64, string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return 0, "", f.err
	}
	for id, u := range f.users {
		if u.Email == email {
			return id, u.Password, nil
		}
	}
	return 0, "", repositories.ErrNotFound
}

func (f *fakeUsers) FindPasswordHashByID(_ context.Context, id int64) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	u, ok := f.users[id]
	if !ok {
		return "", repositories.ErrNotFound
	}
	return u.Password, nil
}

func (f *fakeUsers) UpdateProfile(_ context.Context, id int64, nome, email string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	u, ok := f.users[id]
	if !ok {
		return repositories.ErrNotFound
	}
	u.Nome, u.Email = nome, email
	f.users[id] = u
	return nil
}

func (f *fakeUsers) UpdatePassword(_ context.Context, id int64, hash string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	u, ok := f.users[id]
	if !ok {
		return repositories.ErrNotFound
	}
	u.Password = hash
	f.users[id] = u
	return nil
}

func (f *fakeUsers) Delete(_ context.Context, id int64) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if _, ok := f.users[id]; !ok {
		return repositories.ErrNotFound
	}
	delete(f.users, id)
	return nil
}

func (f *fakeUsers) EmailExists(ctx context.Context, email string) (bool, error) {
	return f.EmailExistsForOtherUser(ctx, email, 0)
}

func (f *fakeUsers) EmailExistsForOtherUser(_ context.Context, email string, id int64) (bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return false, f.err
	}
	for uid, u := range f.users {
		if u.Email == email && uid != id {
			return true, nil
		}
	}
	return false, nil
}

type fakeSession struct {
	userID    int64
	expiresAt time.Time
}

// fakeSessions guarda sessões por HASH do token, como no banco.
type fakeSessions struct {
	byHash map[string]fakeSession
	users  *fakeUsers // para simular o ON DELETE CASCADE
}

func (f *fakeSessions) Create(_ context.Context, userID int64, tokenHash string, expiresAt time.Time) error {
	f.byHash[tokenHash] = fakeSession{userID: userID, expiresAt: expiresAt}
	return nil
}

func (f *fakeSessions) FindUserID(_ context.Context, tokenHash string) (int64, error) {
	s, ok := f.byHash[tokenHash]
	if !ok || !time.Now().Before(s.expiresAt) {
		return 0, repositories.ErrNotFound
	}
	if _, alive := f.users.users[s.userID]; !alive { // cascade
		return 0, repositories.ErrNotFound
	}
	return s.userID, nil
}

func (f *fakeSessions) Delete(_ context.Context, tokenHash string) error {
	delete(f.byHash, tokenHash)
	return nil
}

func (f *fakeSessions) DeleteOthers(_ context.Context, userID int64, keep string) error {
	for h, s := range f.byHash {
		if s.userID == userID && h != keep {
			delete(f.byHash, h)
		}
	}
	return nil
}

func (f *fakeSessions) DeleteExpired(_ context.Context, userID int64) error {
	for h, s := range f.byHash {
		if s.userID == userID && !time.Now().Before(s.expiresAt) {
			delete(f.byHash, h)
		}
	}
	return nil
}

func (f *fakeSessions) countFor(userID int64) int {
	n := 0
	for _, s := range f.byHash {
		if s.userID == userID {
			n++
		}
	}
	return n
}

type fakePinger struct{ err error }

func (p fakePinger) PingContext(context.Context) error { return p.err }

// ---------- ambiente de teste ----------

const (
	validPassword = "senhaForte#1"
	allowedOrigin = "https://app.librasstudy.test"
)

type testEnv struct {
	t        *testing.T
	router   http.Handler
	users    *fakeUsers
	sessions *fakeSessions
	learning *fakeLearning
}

// maxRegisters é o limite de cadastros por IP usado nos testes.
const maxRegisters = 6

func newEnv(t *testing.T) *testEnv {
	return newEnvWithPing(t, nil)
}

func newEnvWithPing(t *testing.T, pingErr error) *testEnv {
	t.Helper()
	logger := slog.New(slog.DiscardHandler)
	users := newFakeUsers()
	sessions := &fakeSessions{byHash: map[string]fakeSession{}, users: users}
	cookie := controllers.CookieSettings{Secure: true, SameSite: http.SameSiteLaxMode, TTL: time.Hour}
	account := ratelimit.New(5, 15*time.Minute)
	limits := controllers.AuthLimits{
		PerAccount: account,
		PerIP:      ratelimit.New(20, 15*time.Minute),
		Register:   ratelimit.New(maxRegisters, time.Hour),
	}

	learning := newFakeLearning()

	router, err := routes.NewRouter(routes.Deps{
		Auth:           controllers.NewAuthHandler(users, sessions, cookie, limits, logger),
		Users:          controllers.NewUserHandler(users, sessions, cookie, account, logger),
		Progress:       controllers.NewProgressHandler(learning, ratelimit.New(maxLessons, time.Hour), logger),
		Ranking:        controllers.NewRankingHandler(learning, logger),
		Health:         controllers.NewHealthHandler(fakePinger{err: pingErr}, logger),
		Sessions:       sessions,
		AllowedOrigins: []string{allowedOrigin},
		Logger:         logger,
	})
	if err != nil {
		t.Fatalf("montar rotas: %v", err)
	}
	return &testEnv{t: t, router: router, users: users, sessions: sessions, learning: learning}
}

// do envia uma requisição; cookie pode ser nil.
func (e *testEnv) do(method, target, body string, cookie *http.Cookie) *httptest.ResponseRecorder {
	e.t.Helper()
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	if cookie != nil {
		req.AddCookie(cookie)
	}
	rec := httptest.NewRecorder()
	e.router.ServeHTTP(rec, req)
	return rec
}

// addUser cadastra direto no fake (com a senha já em hash) e devolve o id.
func (e *testEnv) addUser(nome, email, senha string) int64 {
	e.t.Helper()
	hash, err := services.HashPassword(senha)
	if err != nil {
		e.t.Fatal(err)
	}
	id, _ := e.users.Create(context.Background(), models.User{Nome: nome, Email: email, Password: hash})
	return id
}

// login faz POST /auth/login e devolve o cookie de sessão.
func (e *testEnv) login(email, senha string) *http.Cookie {
	e.t.Helper()
	rec := e.do(http.MethodPost, "/auth/login", toJSON(map[string]string{"email": email, "password": senha}), nil)
	if rec.Code != http.StatusOK {
		e.t.Fatalf("login: status = %d, esperado 200 (corpo: %s)", rec.Code, rec.Body)
	}
	c := sessionCookie(rec)
	if c == nil {
		e.t.Fatal("login não devolveu cookie de sessão")
	}
	return c
}

func sessionCookie(rec *httptest.ResponseRecorder) *http.Cookie {
	for _, c := range rec.Result().Cookies() {
		if c.Name == middlewares.SessionCookieName {
			return c
		}
	}
	return nil
}

func toJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func userJSON(nome, email, senha string) string {
	return toJSON(map[string]string{"nome": nome, "email": email, "password": senha})
}

// assertError confere status, Content-Type e o código no JSON de erro.
func assertError(t *testing.T, rec *httptest.ResponseRecorder, status int, code string) {
	t.Helper()
	if rec.Code != status {
		t.Fatalf("status = %d, esperado %d (corpo: %s)", rec.Code, status, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Errorf("Content-Type = %q, esperado application/json", ct)
	}
	var body struct {
		Error struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("resposta não é JSON: %v (%s)", err, rec.Body)
	}
	if body.Error.Code != code {
		t.Errorf("code = %q, esperado %q", body.Error.Code, code)
	}
	if body.Error.Message == "" {
		t.Error("mensagem de erro vazia")
	}
}

// ---------- POST /auth/register ----------

func TestRegister(t *testing.T) {
	e := newEnv(t)
	rec := e.do(http.MethodPost, "/auth/register", userJSON("  Ana  ", " Ana@Example.COM ", validPassword), nil)
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, esperado 201 (corpo: %s)", rec.Code, rec.Body)
	}
	if strings.Contains(rec.Body.String(), "password") || strings.Contains(rec.Body.String(), validPassword) {
		t.Errorf("a senha não pode aparecer na resposta: %s", rec.Body)
	}

	stored := e.users.users[1]
	if stored.Nome != "Ana" || stored.Email != "ana@example.com" {
		t.Errorf("nome/e-mail não normalizados: %+v", stored)
	}
	if stored.Password == validPassword || !services.CheckPassword(stored.Password, validPassword) {
		t.Error("a senha deveria ser salva como hash bcrypt, nunca em texto puro")
	}
	if sessionCookie(rec) != nil {
		t.Error("cadastro não deve iniciar sessão; o login é separado")
	}
}

func TestRegisterErrors(t *testing.T) {
	e := newEnv(t)
	e.addUser("Ana", "ana@example.com", validPassword)

	assertError(t, e.do(http.MethodPost, "/auth/register", "{nome:", nil), http.StatusBadRequest, "INVALID_JSON")
	assertError(t, e.do(http.MethodPost, "/auth/register", userJSON("Ana", "nao-e-email", validPassword), nil), http.StatusBadRequest, "VALIDATION_ERROR")
	assertError(t, e.do(http.MethodPost, "/auth/register", userJSON("Ana", "outra@example.com", "123"), nil), http.StatusBadRequest, "VALIDATION_ERROR")
	assertError(t, e.do(http.MethodPost, "/auth/register", userJSON("Outra", "ana@example.com", validPassword), nil), http.StatusConflict, "EMAIL_ALREADY_EXISTS")

	big := `{"nome":"` + strings.Repeat("a", 2<<20) + `"}`
	assertError(t, e.do(http.MethodPost, "/auth/register", big, nil), http.StatusRequestEntityTooLarge, "PAYLOAD_TOO_LARGE")
}

func TestRegisterDatabaseErrorDoesNotLeakDetails(t *testing.T) {
	e := newEnv(t)
	e.users.err = errors.New("Error 1045: Access denied for user 'root'")

	rec := e.do(http.MethodPost, "/auth/register", userJSON("Ana", "ana@example.com", validPassword), nil)
	assertError(t, rec, http.StatusInternalServerError, "INTERNAL_ERROR")
	if strings.Contains(rec.Body.String(), "1045") || strings.Contains(rec.Body.String(), "root") {
		t.Errorf("detalhe interno vazou para o cliente: %s", rec.Body)
	}
}

func TestRegisterRateLimitPerIP(t *testing.T) {
	e := newEnv(t)
	e.addUser("Ana", "ana@example.com", validPassword)

	// Dado inválido não consome o limite: errar o formulário não pode bloquear ninguém.
	for range maxRegisters + 5 {
		assertError(t, e.do(http.MethodPost, "/auth/register", userJSON("Ana", "ana@example.com", "123"), nil), http.StatusBadRequest, "VALIDATION_ERROR")
	}
	// E-mail repetido e conta criada contam igual.
	for i := range maxRegisters {
		if i%2 == 0 {
			assertError(t, e.do(http.MethodPost, "/auth/register", userJSON("Ana", "ana@example.com", validPassword), nil), http.StatusConflict, "EMAIL_ALREADY_EXISTS")
		} else if rec := e.do(http.MethodPost, "/auth/register", userJSON("Bia", fmt.Sprintf("bia%d@example.com", i), validPassword), nil); rec.Code != http.StatusCreated {
			t.Fatalf("cadastro %d: status = %d, esperado 201", i, rec.Code)
		}
	}
	// Bloqueado: nem revela se o e-mail existe, nem cria conta.
	for _, email := range []string{"ana@example.com", "nova@example.com"} {
		rec := e.do(http.MethodPost, "/auth/register", userJSON("Ana", email, validPassword), nil)
		assertError(t, rec, http.StatusTooManyRequests, "TOO_MANY_REQUESTS")
		if rec.Header().Get("Retry-After") == "" {
			t.Error("429 deveria trazer o header Retry-After")
		}
	}
	// O limite do cadastro não atrapalha quem já tem conta.
	e.login("ana@example.com", validPassword)
}

// Regressão: cada cadastro ocupava duas vagas enquanto gerava o hash, e uma
// turma se cadastrando junta era bloqueada na metade do limite.
func TestRegisterAllowsFullLimitAtOnce(t *testing.T) {
	e := newEnv(t)
	got := burst(maxRegisters+4, func(i int) int {
		return e.do(http.MethodPost, "/auth/register", userJSON("Aluno", fmt.Sprintf("aluno%d@example.com", i), validPassword), nil).Code
	})
	if got[http.StatusCreated] != maxRegisters || got[http.StatusTooManyRequests] != 4 {
		t.Errorf("respostas = %v, esperado %d com 201 e 4 com 429", got, maxRegisters)
	}
}

func TestRegisterServerErrorDoesNotConsumeLimit(t *testing.T) {
	e := newEnv(t)
	e.users.err = errors.New("banco fora do ar")
	for range maxRegisters + 5 {
		assertError(t, e.do(http.MethodPost, "/auth/register", userJSON("Ana", "ana@example.com", validPassword), nil), http.StatusInternalServerError, "INTERNAL_ERROR")
	}
	e.users.err = nil
	if rec := e.do(http.MethodPost, "/auth/register", userJSON("Ana", "ana@example.com", validPassword), nil); rec.Code != http.StatusCreated {
		t.Errorf("status = %d, esperado 201", rec.Code)
	}
}

// ---------- POST /auth/login ----------

func TestLoginSetsSecureCookieAndStoresOnlyHash(t *testing.T) {
	e := newEnv(t)
	id := e.addUser("Ana", "ana@example.com", validPassword)

	rec := e.do(http.MethodPost, "/auth/login", toJSON(map[string]string{"email": "ANA@example.com", "password": validPassword}), nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, esperado 200 (corpo: %s)", rec.Code, rec.Body)
	}
	if !strings.Contains(rec.Body.String(), `"nome":"Ana"`) {
		t.Errorf("resposta deveria trazer o usuário: %s", rec.Body)
	}

	c := sessionCookie(rec)
	if c == nil {
		t.Fatal("cookie de sessão não enviado")
	}
	if !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteLaxMode || c.Path != "/" || c.MaxAge != 3600 {
		t.Errorf("atributos do cookie inseguros/incorretos: %+v", c)
	}
	if _, raw := e.sessions.byHash[c.Value]; raw {
		t.Error("o token puro não pode ser salvo no banco, só o hash")
	}
	if _, ok := e.sessions.byHash[services.HashSessionToken(c.Value)]; !ok || e.sessions.countFor(id) != 1 {
		t.Error("sessão deveria estar salva pelo hash do token")
	}
}

func TestLoginInvalidCredentialsAreIndistinguishable(t *testing.T) {
	e := newEnv(t)
	e.addUser("Ana", "ana@example.com", validPassword)

	wrongPass := e.do(http.MethodPost, "/auth/login", toJSON(map[string]string{"email": "ana@example.com", "password": "errada#123"}), nil)
	unknown := e.do(http.MethodPost, "/auth/login", toJSON(map[string]string{"email": "ninguem@example.com", "password": "errada#123"}), nil)
	badFormat := e.do(http.MethodPost, "/auth/login", toJSON(map[string]string{"email": "nao-e-email", "password": "errada#123"}), nil)

	for _, rec := range []*httptest.ResponseRecorder{wrongPass, unknown, badFormat} {
		assertError(t, rec, http.StatusUnauthorized, "INVALID_CREDENTIALS")
		if sessionCookie(rec) != nil {
			t.Error("login com falha não pode enviar cookie de sessão")
		}
	}
	if wrongPass.Body.String() != unknown.Body.String() {
		t.Error("senha errada e e-mail inexistente devem ter a mesma resposta (não revelar contas)")
	}
}

func TestLoginRequiresFields(t *testing.T) {
	e := newEnv(t)
	assertError(t, e.do(http.MethodPost, "/auth/login", `{"email":"ana@example.com"}`, nil), http.StatusBadRequest, "VALIDATION_ERROR")
	assertError(t, e.do(http.MethodPost, "/auth/login", "{x", nil), http.StatusBadRequest, "INVALID_JSON")
}

func TestLoginRateLimitPerAccount(t *testing.T) {
	e := newEnv(t)
	e.addUser("Ana", "ana@example.com", validPassword)
	wrong := toJSON(map[string]string{"email": "ana@example.com", "password": "errada#123"})

	for i := 0; i < 5; i++ {
		assertError(t, e.do(http.MethodPost, "/auth/login", wrong, nil), http.StatusUnauthorized, "INVALID_CREDENTIALS")
	}
	// Bloqueado mesmo com a senha certa, até a janela acabar.
	rec := e.do(http.MethodPost, "/auth/login", toJSON(map[string]string{"email": "ana@example.com", "password": validPassword}), nil)
	assertError(t, rec, http.StatusTooManyRequests, "TOO_MANY_REQUESTS")
	if rec.Header().Get("Retry-After") == "" {
		t.Error("429 deveria trazer o header Retry-After")
	}
}

// burst dispara n requisições ao mesmo tempo e conta as respostas por status.
func burst(n int, send func(i int) int) map[int]int {
	codes := make([]int, n)
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i := range n {
		wg.Go(func() {
			<-start
			codes[i] = send(i)
		})
	}
	close(start)
	wg.Wait()
	count := map[int]int{}
	for _, c := range codes {
		count[c]++
	}
	return count
}

// Regressão: em rajada, todas as tentativas passavam pela checagem antes de a
// primeira falha ser contada.
func TestRateLimitHoldsUnderConcurrentAttempts(t *testing.T) {
	const n = 40
	tests := []struct {
		name    string
		allowed int // status de uma tentativa que chegou a verificar a senha
		max     int
		send    func(e *testEnv, c *http.Cookie, i int) int
	}{
		{"login na mesma conta", http.StatusUnauthorized, 5, func(e *testEnv, _ *http.Cookie, _ int) int {
			return e.do(http.MethodPost, "/auth/login", `{"email":"ana@example.com","password":"errada#123"}`, nil).Code
		}},
		{"login em várias contas do mesmo IP", http.StatusUnauthorized, 20, func(e *testEnv, _ *http.Cookie, i int) int {
			return e.do(http.MethodPost, "/auth/login", fmt.Sprintf(`{"email":"u%d@example.com","password":"errada#123"}`, i), nil).Code
		}},
		{"senha atual", http.StatusForbidden, 5, func(e *testEnv, c *http.Cookie, _ int) int {
			return e.do(http.MethodPut, "/me/password", `{"currentPassword":"errada#123","newPassword":"novaSenha#2"}`, c).Code
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			e := newEnv(t)
			e.addUser("Ana", "ana@example.com", validPassword)
			c := e.login("ana@example.com", validPassword)

			got := burst(n, func(i int) int { return tt.send(e, c, i) })
			if got[tt.allowed] == 0 || got[tt.allowed] > tt.max || got[tt.allowed]+got[http.StatusTooManyRequests] != n {
				t.Errorf("respostas = %v, esperado de 1 a %d com status %d e o resto 429", got, tt.max, tt.allowed)
			}
		})
	}
}

func TestLoginReplacesPreviousSession(t *testing.T) {
	e := newEnv(t)
	id := e.addUser("Ana", "ana@example.com", validPassword)
	first := e.login("ana@example.com", validPassword)

	rec := e.do(http.MethodPost, "/auth/login", toJSON(map[string]string{"email": "ana@example.com", "password": validPassword}), first)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	if e.sessions.countFor(id) != 1 {
		t.Errorf("o novo login deveria encerrar a sessão anterior deste navegador; há %d", e.sessions.countFor(id))
	}
	assertError(t, e.do(http.MethodGet, "/me", "", first), http.StatusUnauthorized, "UNAUTHORIZED")
}

// ---------- proteção das rotas ----------

func TestProtectedRoutesRequireSession(t *testing.T) {
	e := newEnv(t)
	id := e.addUser("Ana", "ana@example.com", validPassword)

	expiredToken, expiredHash, _ := services.NewSessionToken()
	e.sessions.byHash[expiredHash] = fakeSession{userID: id, expiresAt: time.Now().Add(-time.Minute)}

	cookies := map[string]*http.Cookie{
		"sem cookie":           nil,
		"token inventado":      {Name: middlewares.SessionCookieName, Value: "token-que-nao-existe"},
		"sessão expirada":      {Name: middlewares.SessionCookieName, Value: expiredToken},
		"cookie de outro nome": {Name: "outro", Value: expiredToken},
	}
	routesToCheck := []struct{ method, target, body string }{
		{http.MethodGet, "/me", ""},
		{http.MethodPut, "/me", `{"nome":"X","email":"x@example.com"}`},
		{http.MethodPut, "/me/password", `{"currentPassword":"a","newPassword":"b"}`},
		{http.MethodDelete, "/me", `{"currentPassword":"a"}`},
	}
	for name, c := range cookies {
		for _, rt := range routesToCheck {
			rec := e.do(rt.method, rt.target, rt.body, c)
			if rec.Code != http.StatusUnauthorized {
				t.Errorf("%s %s (%s): status = %d, esperado 401", rt.method, rt.target, name, rec.Code)
			}
		}
	}
	if _, ok := e.users.users[id]; !ok {
		t.Error("nenhuma requisição sem sessão válida pode alterar dados")
	}
}

func TestOldUnprotectedRoutesWereRemoved(t *testing.T) {
	e := newEnv(t)
	e.addUser("Ana", "ana@example.com", validPassword)
	for _, rt := range []struct{ method, target string }{
		{http.MethodPost, "/create-user"},
		{http.MethodGet, "/get-user?email=ana@example.com"},
		{http.MethodPut, "/update-user?id=1"},
		{http.MethodDelete, "/delete-user?id=1"},
	} {
		if rec := e.do(rt.method, rt.target, "", nil); rec.Code != http.StatusNotFound {
			t.Errorf("%s %s: status = %d, esperado 404 (rota antiga deve sumir)", rt.method, rt.target, rec.Code)
		}
	}
	if len(e.users.users) != 1 {
		t.Error("rotas antigas não podem alterar usuários")
	}
}

// ---------- GET /me ----------

func TestMeReturnsOnlyOwnUser(t *testing.T) {
	e := newEnv(t)
	e.addUser("Ana", "ana@example.com", validPassword)
	e.addUser("Bia", "bia@example.com", validPassword)
	bia := e.login("bia@example.com", validPassword)

	rec := e.do(http.MethodGet, "/me", "", bia)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d (corpo: %s)", rec.Code, rec.Body)
	}
	body := rec.Body.String()
	if !strings.Contains(body, "bia@example.com") || strings.Contains(body, "ana@example.com") {
		t.Errorf("/me deveria trazer só a própria conta: %s", body)
	}
	if strings.Contains(body, "password") || strings.Contains(body, "$2a$") {
		t.Errorf("senha/hash não podem aparecer: %s", body)
	}
}

// ---------- PUT /me ----------

func TestUpdateMe(t *testing.T) {
	e := newEnv(t)
	id := e.addUser("Ana", "ana@example.com", validPassword)
	e.addUser("Bia", "bia@example.com", validPassword)
	c := e.login("ana@example.com", validPassword)

	// Só o nome: não precisa de senha.
	rec := e.do(http.MethodPut, "/me", `{"nome":"Ana Maria","email":"ana@example.com"}`, c)
	if rec.Code != http.StatusOK || e.users.users[id].Nome != "Ana Maria" {
		t.Fatalf("troca de nome falhou: %d %s", rec.Code, rec.Body)
	}

	// Trocar e-mail exige a senha atual.
	assertError(t, e.do(http.MethodPut, "/me", `{"nome":"Ana","email":"nova@example.com"}`, c), http.StatusBadRequest, "VALIDATION_ERROR")
	assertError(t, e.do(http.MethodPut, "/me", `{"nome":"Ana","email":"nova@example.com","currentPassword":"errada#123"}`, c), http.StatusForbidden, "WRONG_PASSWORD")
	assertError(t, e.do(http.MethodPut, "/me", toJSON(map[string]string{"nome": "Ana", "email": "bia@example.com", "currentPassword": validPassword}), c), http.StatusConflict, "EMAIL_ALREADY_EXISTS")
	assertError(t, e.do(http.MethodPut, "/me", `{"nome":"","email":"ana@example.com"}`, c), http.StatusBadRequest, "VALIDATION_ERROR")

	rec = e.do(http.MethodPut, "/me", toJSON(map[string]string{"nome": "Ana", "email": "Nova@Example.com", "currentPassword": validPassword}), c)
	if rec.Code != http.StatusOK || e.users.users[id].Email != "nova@example.com" {
		t.Fatalf("troca de e-mail falhou: %d %s", rec.Code, rec.Body)
	}
}

func TestUpdateMeIgnoresIDInBody(t *testing.T) {
	e := newEnv(t)
	e.addUser("Ana", "ana@example.com", validPassword)
	biaID := e.addUser("Bia", "bia@example.com", validPassword)
	ana := e.login("ana@example.com", validPassword)

	// Tentativa de alterar a Bia informando o id dela: deve alterar só a Ana.
	e.do(http.MethodPut, "/me", toJSON(map[string]any{"id": biaID, "nome": "Hackeada", "email": "ana@example.com"}), ana)
	if e.users.users[biaID].Nome != "Bia" {
		t.Error("um usuário não pode alterar a conta de outro")
	}
}

// ---------- PUT /me/password ----------

func TestChangePassword(t *testing.T) {
	e := newEnv(t)
	id := e.addUser("Ana", "ana@example.com", validPassword)
	current := e.login("ana@example.com", validPassword)
	other := e.login("ana@example.com", validPassword) // outro dispositivo

	assertError(t, e.do(http.MethodPut, "/me/password", `{"currentPassword":"errada#123","newPassword":"novaSenha#2"}`, current), http.StatusForbidden, "WRONG_PASSWORD")
	assertError(t, e.do(http.MethodPut, "/me/password", toJSON(map[string]string{"currentPassword": validPassword, "newPassword": "fraca"}), current), http.StatusBadRequest, "VALIDATION_ERROR")
	assertError(t, e.do(http.MethodPut, "/me/password", `{"newPassword":"novaSenha#2"}`, current), http.StatusBadRequest, "VALIDATION_ERROR")

	rec := e.do(http.MethodPut, "/me/password", toJSON(map[string]string{"currentPassword": validPassword, "newPassword": "novaSenha#2"}), current)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d (corpo: %s)", rec.Code, rec.Body)
	}

	if !services.CheckPassword(e.users.users[id].Password, "novaSenha#2") {
		t.Error("nova senha não foi salva como hash")
	}
	if e.do(http.MethodGet, "/me", "", current).Code != http.StatusOK {
		t.Error("a sessão atual deve continuar válida")
	}
	assertError(t, e.do(http.MethodGet, "/me", "", other), http.StatusUnauthorized, "UNAUTHORIZED")
	assertError(t, e.do(http.MethodPost, "/auth/login", toJSON(map[string]string{"email": "ana@example.com", "password": validPassword}), nil), http.StatusUnauthorized, "INVALID_CREDENTIALS")
	e.login("ana@example.com", "novaSenha#2")
}

func TestCurrentPasswordGuessingIsRateLimited(t *testing.T) {
	e := newEnv(t)
	e.addUser("Ana", "ana@example.com", validPassword)
	c := e.login("ana@example.com", validPassword)

	for i := 0; i < 5; i++ {
		e.do(http.MethodPut, "/me/password", `{"currentPassword":"errada#123","newPassword":"novaSenha#2"}`, c)
	}
	rec := e.do(http.MethodPut, "/me/password", toJSON(map[string]string{"currentPassword": validPassword, "newPassword": "novaSenha#2"}), c)
	assertError(t, rec, http.StatusTooManyRequests, "TOO_MANY_REQUESTS")
}

// ---------- DELETE /me ----------

func TestDeleteMe(t *testing.T) {
	e := newEnv(t)
	id := e.addUser("Ana", "ana@example.com", validPassword)
	c := e.login("ana@example.com", validPassword)

	assertError(t, e.do(http.MethodDelete, "/me", `{}`, c), http.StatusBadRequest, "VALIDATION_ERROR")
	assertError(t, e.do(http.MethodDelete, "/me", `{"currentPassword":"errada#123"}`, c), http.StatusForbidden, "WRONG_PASSWORD")
	if _, ok := e.users.users[id]; !ok {
		t.Fatal("conta não pode ser excluída com senha errada")
	}

	rec := e.do(http.MethodDelete, "/me", toJSON(map[string]string{"currentPassword": validPassword}), c)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d (corpo: %s)", rec.Code, rec.Body)
	}
	if _, ok := e.users.users[id]; ok {
		t.Error("usuário deveria ter sido excluído")
	}
	if cleared := sessionCookie(rec); cleared == nil || cleared.MaxAge >= 0 {
		t.Error("o cookie de sessão deveria ser apagado")
	}
	assertError(t, e.do(http.MethodGet, "/me", "", c), http.StatusUnauthorized, "UNAUTHORIZED")
}

// ---------- POST /auth/logout ----------

func TestLogout(t *testing.T) {
	e := newEnv(t)
	id := e.addUser("Ana", "ana@example.com", validPassword)
	c := e.login("ana@example.com", validPassword)

	rec := e.do(http.MethodPost, "/auth/logout", "", c)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, esperado 204", rec.Code)
	}
	if cleared := sessionCookie(rec); cleared == nil || cleared.MaxAge >= 0 {
		t.Error("o cookie de sessão deveria ser apagado")
	}
	if e.sessions.countFor(id) != 0 {
		t.Error("a sessão deveria ser removida do banco")
	}
	assertError(t, e.do(http.MethodGet, "/me", "", c), http.StatusUnauthorized, "UNAUTHORIZED")

	// Logout sem sessão não é erro.
	if rec := e.do(http.MethodPost, "/auth/logout", "", nil); rec.Code != http.StatusNoContent {
		t.Errorf("logout sem sessão: status = %d, esperado 204", rec.Code)
	}
}

// ---------- CSRF, CORS e headers ----------

func TestCSRFBlocksCrossSiteRequests(t *testing.T) {
	e := newEnv(t)
	e.addUser("Ana", "ana@example.com", validPassword)
	c := e.login("ana@example.com", validPassword)

	// Site malicioso tentando excluir a conta usando o cookie da vítima.
	req := httptest.NewRequest(http.MethodDelete, "/me", strings.NewReader(toJSON(map[string]string{"currentPassword": validPassword})))
	req.AddCookie(c)
	req.Header.Set("Origin", "https://site-malicioso.example")
	req.Header.Set("Sec-Fetch-Site", "cross-site")
	rec := httptest.NewRecorder()
	e.router.ServeHTTP(rec, req)
	assertError(t, rec, http.StatusForbidden, "FORBIDDEN_ORIGIN")
	if len(e.users.users) != 1 {
		t.Fatal("requisição de outro site não pode excluir a conta")
	}

	// O frontend autorizado passa.
	req = httptest.NewRequest(http.MethodPost, "/auth/logout", nil)
	req.Header.Set("Origin", allowedOrigin)
	req.Header.Set("Sec-Fetch-Site", "cross-site")
	rec = httptest.NewRecorder()
	e.router.ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Errorf("origem autorizada foi bloqueada: status = %d", rec.Code)
	}
}

func TestCORS(t *testing.T) {
	e := newEnv(t)

	preflight := func(origin string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodOptions, "/me", nil)
		req.Header.Set("Origin", origin)
		req.Header.Set("Access-Control-Request-Method", http.MethodPut)
		rec := httptest.NewRecorder()
		e.router.ServeHTTP(rec, req)
		return rec
	}

	ok := preflight(allowedOrigin)
	if ok.Code != http.StatusNoContent ||
		ok.Header().Get("Access-Control-Allow-Origin") != allowedOrigin ||
		ok.Header().Get("Access-Control-Allow-Credentials") != "true" ||
		ok.Header().Get("Access-Control-Expose-Headers") != "Retry-After" ||
		!strings.Contains(ok.Header().Get("Access-Control-Allow-Methods"), "PUT") {
		t.Errorf("preflight da origem autorizada incorreto: %d %v", ok.Code, ok.Header())
	}

	bad := preflight("https://site-malicioso.example")
	if bad.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Error("origem não autorizada não pode receber Access-Control-Allow-Origin")
	}
}

func TestSecurityHeaders(t *testing.T) {
	rec := newEnv(t).do(http.MethodGet, "/health", "", nil)
	for header, want := range map[string]string{
		"X-Content-Type-Options": "nosniff",
		"X-Frame-Options":        "DENY",
		"Cache-Control":          "no-store",
	} {
		if got := rec.Header().Get(header); got != want {
			t.Errorf("%s = %q, esperado %q", header, got, want)
		}
	}
}

// ---------- roteamento e health ----------

func TestWrongMethodReturns405(t *testing.T) {
	e := newEnv(t)
	tests := []struct{ method, target, allow string }{
		{http.MethodGet, "/auth/login", "POST"},
		{http.MethodGet, "/auth/register", "POST"},
		{http.MethodPost, "/me", "GET"},
		{http.MethodGet, "/me/password", "PUT"},
	}
	for _, tt := range tests {
		rec := e.do(tt.method, tt.target, "", nil)
		if rec.Code != http.StatusMethodNotAllowed {
			t.Errorf("%s %s: status = %d, esperado 405", tt.method, tt.target, rec.Code)
		}
		if allow := rec.Header().Get("Allow"); !strings.Contains(allow, tt.allow) {
			t.Errorf("%s %s: Allow = %q, esperado conter %s", tt.method, tt.target, allow, tt.allow)
		}
	}
}

func TestHealth(t *testing.T) {
	rec := newEnv(t).do(http.MethodGet, "/health", "", nil)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"ok"`) {
		t.Errorf("status = %d, corpo = %s; esperado 200 com status ok", rec.Code, rec.Body)
	}

	rec = newEnvWithPing(t, errors.New("banco fora")).do(http.MethodGet, "/health", "", nil)
	if rec.Code != http.StatusServiceUnavailable {
		t.Errorf("status = %d, esperado 503", rec.Code)
	}
}
