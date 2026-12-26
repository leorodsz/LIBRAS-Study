package routes_test

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"libras_study/controllers"
	"libras_study/models"
	"libras_study/repositories"
	"libras_study/routes"
	"libras_study/services"
)

// fakeUserRepo guarda usuários em memória, no lugar do MySQL.
type fakeUserRepo struct {
	users  map[int64]models.User
	nextID int64
	err    error // se definido, todo método devolve esse erro (simula falha do banco)
}

func newFakeRepo() *fakeUserRepo {
	return &fakeUserRepo{users: map[int64]models.User{}, nextID: 1}
}

// add cadastra um usuário direto no fake e devolve o id.
func (f *fakeUserRepo) add(nome, email, senha string) int64 {
	id := f.nextID
	f.nextID++
	f.users[id] = models.User{Id: strconv.FormatInt(id, 10), Nome: nome, Email: email, Password: senha}
	return id
}

func (f *fakeUserRepo) Create(_ context.Context, u models.User) (int64, error) {
	if f.err != nil {
		return 0, f.err
	}
	return f.add(u.Nome, u.Email, u.Password), nil
}

func (f *fakeUserRepo) FindByEmail(_ context.Context, email string) (models.User, error) {
	if f.err != nil {
		return models.User{}, f.err
	}
	for _, u := range f.users {
		if u.Email == email {
			return u, nil // devolve com senha de propósito: o handler é que não pode expor
		}
	}
	return models.User{}, repositories.ErrNotFound
}

func (f *fakeUserRepo) Update(_ context.Context, id int64, u models.User) error {
	if f.err != nil {
		return f.err
	}
	if _, ok := f.users[id]; !ok {
		return repositories.ErrNotFound
	}
	u.Id = strconv.FormatInt(id, 10)
	f.users[id] = u
	return nil
}

func (f *fakeUserRepo) Delete(_ context.Context, id int64) error {
	if f.err != nil {
		return f.err
	}
	if _, ok := f.users[id]; !ok {
		return repositories.ErrNotFound
	}
	delete(f.users, id)
	return nil
}

func (f *fakeUserRepo) EmailExists(ctx context.Context, email string) (bool, error) {
	return f.EmailExistsForOtherUser(ctx, email, 0)
}

func (f *fakeUserRepo) EmailExistsForOtherUser(_ context.Context, email string, id int64) (bool, error) {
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

type fakePinger struct{ err error }

func (p fakePinger) PingContext(context.Context) error { return p.err }

const validPassword = "senhaForte#1"

func newTestRouter(repo *fakeUserRepo, pingErr error) http.Handler {
	logger := slog.New(slog.DiscardHandler)
	return routes.NewRouter(
		controllers.NewUserHandler(repo, logger),
		controllers.NewHealthHandler(fakePinger{err: pingErr}, logger),
	)
}

func do(t *testing.T, h http.Handler, method, target, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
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

func userJSON(nome, email, senha string) string {
	b, _ := json.Marshal(map[string]string{"nome": nome, "email": email, "password": senha})
	return string(b)
}

// ---------- POST /create-user ----------

func TestCreateUser(t *testing.T) {
	repo := newFakeRepo()
	rec := do(t, newTestRouter(repo, nil), http.MethodPost, "/create-user", userJSON("Ana", "ana@example.com", validPassword))

	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, esperado 201 (corpo: %s)", rec.Code, rec.Body)
	}
	if len(repo.users) != 1 {
		t.Fatalf("esperava 1 usuário salvo, há %d", len(repo.users))
	}
	assertPasswordHashed(t, repo.users[1].Password, validPassword)
}

func TestCreateUserNormalizesEmail(t *testing.T) {
	repo := newFakeRepo()
	rec := do(t, newTestRouter(repo, nil), http.MethodPost, "/create-user", userJSON("  Ana  ", "  Ana@Example.COM ", validPassword))
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, esperado 201 (corpo: %s)", rec.Code, rec.Body)
	}
	if u := repo.users[1]; u.Email != "ana@example.com" || u.Nome != "Ana" {
		t.Errorf("nome/e-mail não normalizados: %+v", u)
	}
}

// assertPasswordHashed garante que o que foi para o "banco" é um hash bcrypt
// da senha, e nunca a senha em texto puro.
func assertPasswordHashed(t *testing.T, stored, plain string) {
	t.Helper()
	if stored == plain {
		t.Fatal("a senha foi salva em texto puro")
	}
	if !services.CheckPassword(stored, plain) {
		t.Errorf("o valor salvo não é um hash bcrypt válido da senha: %q", stored)
	}
}

func TestCreateUserInvalidJSON(t *testing.T) {
	rec := do(t, newTestRouter(newFakeRepo(), nil), http.MethodPost, "/create-user", "{nome:")
	assertError(t, rec, http.StatusBadRequest, "INVALID_JSON")
}

func TestCreateUserValidationError(t *testing.T) {
	tests := map[string]string{
		"email inválido": userJSON("Ana", "nao-e-email", validPassword),
		"sem nome":       userJSON("", "ana@example.com", validPassword),
		"senha fraca":    userJSON("Ana", "ana@example.com", "123"),
	}
	for name, body := range tests {
		t.Run(name, func(t *testing.T) {
			rec := do(t, newTestRouter(newFakeRepo(), nil), http.MethodPost, "/create-user", body)
			assertError(t, rec, http.StatusBadRequest, "VALIDATION_ERROR")
		})
	}
}

func TestCreateUserEmailTaken(t *testing.T) {
	repo := newFakeRepo()
	repo.add("Ana", "ana@example.com", validPassword)

	rec := do(t, newTestRouter(repo, nil), http.MethodPost, "/create-user", userJSON("Outra", "ana@example.com", validPassword))
	assertError(t, rec, http.StatusConflict, "EMAIL_ALREADY_EXISTS")
}

func TestCreateUserBodyTooLarge(t *testing.T) {
	big := `{"nome":"` + strings.Repeat("a", 2<<20) + `"}`
	rec := do(t, newTestRouter(newFakeRepo(), nil), http.MethodPost, "/create-user", big)
	assertError(t, rec, http.StatusRequestEntityTooLarge, "PAYLOAD_TOO_LARGE")
}

func TestCreateUserInternalErrorDoesNotLeak(t *testing.T) {
	repo := newFakeRepo()
	repo.err = errors.New("dial tcp 10.0.0.1:3306: segredo interno")

	rec := do(t, newTestRouter(repo, nil), http.MethodPost, "/create-user", userJSON("Ana", "ana@example.com", validPassword))
	assertError(t, rec, http.StatusInternalServerError, "INTERNAL_ERROR")
	if strings.Contains(rec.Body.String(), "segredo") {
		t.Errorf("detalhe interno vazou para o cliente: %s", rec.Body)
	}
}

// ---------- GET /get-user ----------

func TestGetUser(t *testing.T) {
	repo := newFakeRepo()
	repo.add("Ana", "ana@example.com", validPassword)

	rec := do(t, newTestRouter(repo, nil), http.MethodGet, "/get-user?email=ana@example.com", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, esperado 200 (corpo: %s)", rec.Code, rec.Body)
	}

	var got map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("resposta não é JSON: %v", err)
	}
	if got["email"] != "ana@example.com" || got["nome"] != "Ana" {
		t.Errorf("resposta inesperada: %v", got)
	}
	if _, has := got["password"]; has || strings.Contains(rec.Body.String(), validPassword) {
		t.Errorf("a senha não pode aparecer na resposta: %s", rec.Body)
	}
}

func TestGetUserBadRequest(t *testing.T) {
	for _, target := range []string{"/get-user", "/get-user?email=nao-e-email"} {
		rec := do(t, newTestRouter(newFakeRepo(), nil), http.MethodGet, target, "")
		assertError(t, rec, http.StatusBadRequest, "VALIDATION_ERROR")
	}
}

func TestGetUserNotFound(t *testing.T) {
	rec := do(t, newTestRouter(newFakeRepo(), nil), http.MethodGet, "/get-user?email=ninguem@example.com", "")
	assertError(t, rec, http.StatusNotFound, "USER_NOT_FOUND")
}

// ---------- PUT /update-user ----------

func TestUpdateUser(t *testing.T) {
	repo := newFakeRepo()
	id := repo.add("Ana", "ana@example.com", validPassword)

	// Manter o próprio e-mail é permitido.
	rec := do(t, newTestRouter(repo, nil), http.MethodPut, "/update-user?id="+strconv.FormatInt(id, 10), userJSON("Ana Maria", "ana@example.com", validPassword))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, esperado 200 (corpo: %s)", rec.Code, rec.Body)
	}
	if repo.users[id].Nome != "Ana Maria" {
		t.Errorf("nome não foi atualizado: %+v", repo.users[id])
	}
	assertPasswordHashed(t, repo.users[id].Password, validPassword)
}

func TestUpdateUserNotFound(t *testing.T) {
	rec := do(t, newTestRouter(newFakeRepo(), nil), http.MethodPut, "/update-user?id=99", userJSON("Ana", "ana@example.com", validPassword))
	assertError(t, rec, http.StatusNotFound, "USER_NOT_FOUND")
}

func TestUpdateUserEmailOfAnotherUser(t *testing.T) {
	repo := newFakeRepo()
	id := repo.add("Ana", "ana@example.com", validPassword)
	repo.add("Bia", "bia@example.com", validPassword)

	rec := do(t, newTestRouter(repo, nil), http.MethodPut, "/update-user?id="+strconv.FormatInt(id, 10), userJSON("Ana", "bia@example.com", validPassword))
	assertError(t, rec, http.StatusConflict, "EMAIL_ALREADY_EXISTS")
}

func TestUpdateUserInvalidID(t *testing.T) {
	for _, target := range []string{"/update-user", "/update-user?id=abc", "/update-user?id=0"} {
		rec := do(t, newTestRouter(newFakeRepo(), nil), http.MethodPut, target, userJSON("Ana", "ana@example.com", validPassword))
		assertError(t, rec, http.StatusBadRequest, "INVALID_ID")
	}
}

func TestUpdateUserValidationError(t *testing.T) {
	repo := newFakeRepo()
	id := repo.add("Ana", "ana@example.com", validPassword)

	rec := do(t, newTestRouter(repo, nil), http.MethodPut, "/update-user?id="+strconv.FormatInt(id, 10), userJSON("", "ana@example.com", validPassword))
	assertError(t, rec, http.StatusBadRequest, "VALIDATION_ERROR")
}

// ---------- DELETE /delete-user ----------

func TestDeleteUser(t *testing.T) {
	repo := newFakeRepo()
	id := repo.add("Ana", "ana@example.com", validPassword)

	rec := do(t, newTestRouter(repo, nil), http.MethodDelete, "/delete-user?id="+strconv.FormatInt(id, 10), "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, esperado 200 (corpo: %s)", rec.Code, rec.Body)
	}
	if _, still := repo.users[id]; still {
		t.Error("usuário deveria ter sido removido")
	}
}

func TestDeleteUserNotFound(t *testing.T) {
	rec := do(t, newTestRouter(newFakeRepo(), nil), http.MethodDelete, "/delete-user?id=42", "")
	assertError(t, rec, http.StatusNotFound, "USER_NOT_FOUND")
}

func TestDeleteUserInvalidID(t *testing.T) {
	for _, target := range []string{"/delete-user", "/delete-user?id=-1"} {
		rec := do(t, newTestRouter(newFakeRepo(), nil), http.MethodDelete, target, "")
		assertError(t, rec, http.StatusBadRequest, "INVALID_ID")
	}
}

// ---------- roteamento ----------

func TestWrongMethodReturns405(t *testing.T) {
	tests := []struct {
		method, target, allow string
	}{
		{http.MethodGet, "/create-user", "POST"},
		{http.MethodPost, "/get-user", "GET"},
		{http.MethodPost, "/update-user", "PUT"},
		{http.MethodGet, "/delete-user", "DELETE"},
	}
	for _, tt := range tests {
		rec := do(t, newTestRouter(newFakeRepo(), nil), tt.method, tt.target, "")
		if rec.Code != http.StatusMethodNotAllowed {
			t.Errorf("%s %s: status = %d, esperado 405", tt.method, tt.target, rec.Code)
		}
		if allow := rec.Header().Get("Allow"); !strings.Contains(allow, tt.allow) {
			t.Errorf("%s %s: Allow = %q, esperado conter %s", tt.method, tt.target, allow, tt.allow)
		}
	}
}

// ---------- GET /health ----------

func TestHealth(t *testing.T) {
	rec := do(t, newTestRouter(newFakeRepo(), nil), http.MethodGet, "/health", "")
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"ok"`) {
		t.Errorf("status = %d, corpo = %s; esperado 200 com status ok", rec.Code, rec.Body)
	}

	rec = do(t, newTestRouter(newFakeRepo(), errors.New("banco fora")), http.MethodGet, "/health", "")
	if rec.Code != http.StatusServiceUnavailable {
		t.Errorf("status = %d, esperado 503", rec.Code)
	}
}
