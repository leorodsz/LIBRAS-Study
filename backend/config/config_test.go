package config

import (
	"strings"
	"testing"
	"time"

	"github.com/go-sql-driver/mysql"
)

// fakeEnv devolve uma função no formato de os.LookupEnv a partir de um mapa.
func fakeEnv(vars map[string]string) func(string) (string, bool) {
	return func(name string) (string, bool) {
		v, ok := vars[name]
		return v, ok
	}
}

func validEnv() map[string]string {
	return map[string]string{
		"DB_HOST":     "localhost",
		"DB_PORT":     "3306",
		"DB_USER":     "app",
		"DB_PASSWORD": "p@ss:w/rd?",
		"DB_NAME":     "libras",
	}
}

func TestLoadFromEnvListsMissingVariables(t *testing.T) {
	_, err := loadFromEnv(fakeEnv(map[string]string{"DB_HOST": "localhost", "DB_USER": "app"}))
	if err == nil {
		t.Fatal("esperava erro com variáveis faltando")
	}
	for _, name := range []string{"DB_PORT", "DB_PASSWORD", "DB_NAME"} {
		if !strings.Contains(err.Error(), name) {
			t.Errorf("erro deveria citar %s: %v", name, err)
		}
	}
	for _, name := range []string{"DB_HOST", "DB_USER"} {
		if strings.Contains(err.Error(), name) {
			t.Errorf("erro não deveria citar %s (está definida): %v", name, err)
		}
	}
}

func TestLoadFromEnvAllowsEmptyPassword(t *testing.T) {
	env := validEnv()
	env["DB_PASSWORD"] = "" // definida, porém vazia (MySQL local sem senha)
	if _, err := loadFromEnv(fakeEnv(env)); err != nil {
		t.Fatalf("senha vazia porém definida deveria ser aceita: %v", err)
	}
}

func TestLoadFromEnvDefaults(t *testing.T) {
	cfg, err := loadFromEnv(fakeEnv(validEnv()))
	if err != nil {
		t.Fatalf("erro inesperado: %v", err)
	}
	if cfg.Port != "8080" {
		t.Errorf("Port = %q, esperado 8080", cfg.Port)
	}
	if cfg.DBMaxOpenConns != defaultDBMaxOpenConns || cfg.DBMaxIdleConns != defaultDBMaxIdleConns {
		t.Errorf("pool = %d/%d, esperado padrões", cfg.DBMaxOpenConns, cfg.DBMaxIdleConns)
	}
	if cfg.DBConnMaxLifetime != defaultDBConnMaxLifetime {
		t.Errorf("DBConnMaxLifetime = %v, esperado %v", cfg.DBConnMaxLifetime, defaultDBConnMaxLifetime)
	}
}

func TestLoadFromEnvOptionalValues(t *testing.T) {
	env := validEnv()
	env["PORT"] = "9000"
	env["DB_MAX_OPEN_CONNS"] = "20"
	env["DB_MAX_IDLE_CONNS"] = "7"
	env["DB_CONN_MAX_LIFETIME"] = "30s"

	cfg, err := loadFromEnv(fakeEnv(env))
	if err != nil {
		t.Fatalf("erro inesperado: %v", err)
	}
	if cfg.Port != "9000" || cfg.DBMaxOpenConns != 20 || cfg.DBMaxIdleConns != 7 || cfg.DBConnMaxLifetime != 30*time.Second {
		t.Errorf("config inesperada: %+v", cfg)
	}
}

func TestLoadFromEnvInvalidOptionalValue(t *testing.T) {
	env := validEnv()
	env["DB_MAX_OPEN_CONNS"] = "muitas"

	_, err := loadFromEnv(fakeEnv(env))
	if err == nil || !strings.Contains(err.Error(), "DB_MAX_OPEN_CONNS") {
		t.Fatalf("esperava erro citando DB_MAX_OPEN_CONNS, veio: %v", err)
	}
}

func TestDSNEscapesPasswordAndSetsOptions(t *testing.T) {
	cfg, err := loadFromEnv(fakeEnv(validEnv()))
	if err != nil {
		t.Fatalf("erro inesperado: %v", err)
	}
	dsn := cfg.DSN()
	for _, want := range []string{"tcp(localhost:3306)/libras", "parseTime=true", "clientFoundRows=true"} {
		if !strings.Contains(dsn, want) {
			t.Errorf("DSN deveria conter %q", want)
		}
	}

	// A senha com caracteres especiais precisa voltar intacta ao ler o DSN.
	parsed, err := mysql.ParseDSN(dsn)
	if err != nil {
		t.Fatalf("DSN inválido: %v", err)
	}
	if parsed.Passwd != cfg.DBPassword {
		t.Error("senha não sobreviveu à montagem do DSN")
	}
}
