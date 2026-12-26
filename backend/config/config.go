package config

import (
	"errors"
	"fmt"
	"io/fs"
	"net"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/go-sql-driver/mysql"
	"github.com/joho/godotenv"
)

// Config reúne todas as configurações lidas das variáveis de ambiente.
type Config struct {
	Port string

	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName     string

	DBMaxOpenConns    int
	DBMaxIdleConns    int
	DBConnMaxLifetime time.Duration
}

// Valores usados quando a variável opcional não está definida.
const (
	defaultPort              = "8080"
	defaultDBMaxOpenConns    = 10
	defaultDBMaxIdleConns    = 5
	defaultDBConnMaxLifetime = 5 * time.Minute
)

// Load lê o arquivo .env (se existir) e monta a Config a partir das
// variáveis de ambiente. Em produção normalmente não há .env: as variáveis
// vêm do próprio ambiente, então a ausência do arquivo não é erro.
func Load() (Config, error) {
	if err := godotenv.Load(); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return Config{}, fmt.Errorf("erro ao ler arquivo .env: %w", err)
	}
	return loadFromEnv(os.LookupEnv)
}

// loadFromEnv recebe a função de leitura das variáveis (no formato de
// os.LookupEnv) para facilitar os testes.
func loadFromEnv(lookup func(string) (string, bool)) (Config, error) {
	getenv := func(name string) string {
		v, _ := lookup(name)
		return v
	}
	cfg := Config{
		Port:       getenv("PORT"),
		DBHost:     getenv("DB_HOST"),
		DBPort:     getenv("DB_PORT"),
		DBUser:     getenv("DB_USER"),
		DBPassword: getenv("DB_PASSWORD"),
		DBName:     getenv("DB_NAME"),
	}

	required := []struct {
		name  string
		value string
	}{
		{"DB_HOST", cfg.DBHost},
		{"DB_PORT", cfg.DBPort},
		{"DB_USER", cfg.DBUser},
		{"DB_NAME", cfg.DBName},
	}
	var missing []string
	for _, r := range required {
		if r.value == "" {
			missing = append(missing, r.name)
		}
	}
	// DB_PASSWORD precisa existir, mas pode ser vazia: é comum o MySQL local
	// de desenvolvimento não ter senha. Em produção, sempre use uma senha.
	if _, defined := lookup("DB_PASSWORD"); !defined {
		missing = append(missing, "DB_PASSWORD")
	}
	if len(missing) > 0 {
		return Config{}, fmt.Errorf("variáveis de ambiente obrigatórias não definidas: %s", strings.Join(missing, ", "))
	}

	if cfg.Port == "" {
		cfg.Port = defaultPort
	}

	var err error
	if cfg.DBMaxOpenConns, err = intFromEnv(getenv, "DB_MAX_OPEN_CONNS", defaultDBMaxOpenConns); err != nil {
		return Config{}, err
	}
	if cfg.DBMaxIdleConns, err = intFromEnv(getenv, "DB_MAX_IDLE_CONNS", defaultDBMaxIdleConns); err != nil {
		return Config{}, err
	}
	if cfg.DBConnMaxLifetime, err = durationFromEnv(getenv, "DB_CONN_MAX_LIFETIME", defaultDBConnMaxLifetime); err != nil {
		return Config{}, err
	}

	return cfg, nil
}

func intFromEnv(getenv func(string) string, name string, def int) (int, error) {
	raw := getenv(name)
	if raw == "" {
		return def, nil
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 0 {
		return 0, fmt.Errorf("%s deve ser um número inteiro maior ou igual a zero", name)
	}
	return n, nil
}

// durationFromEnv aceita o formato do Go, por exemplo "5m" ou "30s".
func durationFromEnv(getenv func(string) string, name string, def time.Duration) (time.Duration, error) {
	raw := getenv(name)
	if raw == "" {
		return def, nil
	}
	d, err := time.ParseDuration(raw)
	if err != nil || d < 0 {
		return 0, fmt.Errorf("%s deve ser uma duração válida (ex.: 5m, 30s)", name)
	}
	return d, nil
}

// DSN monta a string de conexão do MySQL. Usar mysql.Config em vez de
// fmt.Sprintf garante que caracteres especiais na senha sejam tratados.
func (c Config) DSN() string {
	mc := mysql.NewConfig() // já vem com os padrões do driver (ex.: AllowNativePasswords)
	mc.User = c.DBUser
	mc.Passwd = c.DBPassword
	mc.Net = "tcp"
	mc.Addr = net.JoinHostPort(c.DBHost, c.DBPort)
	mc.DBName = c.DBName
	mc.ParseTime = true
	mc.Timeout = 5 * time.Second
	// ClientFoundRows faz o RowsAffected() de um UPDATE contar as linhas
	// ENCONTRADAS pelo WHERE, e não só as que mudaram. Sem isso, atualizar
	// um usuário com os mesmos dados retornaria 0 e pareceria "não encontrado".
	// O repositório de usuários depende desse comportamento.
	mc.ClientFoundRows = true
	return mc.FormatDSN()
}
