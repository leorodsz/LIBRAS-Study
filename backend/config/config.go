package config

import (
	"errors"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"net/url"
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

	// Sessão e cookie de login.
	SessionTTL     time.Duration
	CookieSecure   bool
	CookieSameSite http.SameSite

	// Origens (ex.: https://librasstudy.pages.dev) do frontend autorizadas a
	// chamar a API pelo navegador com cookies (CORS).
	AllowedOrigins []string

	// TrustProxy: usar o X-Forwarded-For para descobrir o IP do cliente.
	// Só ligue quando a API estiver atrás de um proxy confiável (ex.: Render).
	TrustProxy bool
}

// Valores usados quando a variável opcional não está definida.
const (
	defaultPort              = "8080"
	defaultDBMaxOpenConns    = 10
	defaultDBMaxIdleConns    = 5
	defaultDBConnMaxLifetime = 5 * time.Minute
	defaultSessionTTL        = 7 * 24 * time.Hour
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

	if cfg.SessionTTL, err = durationFromEnv(getenv, "SESSION_TTL", defaultSessionTTL); err != nil {
		return Config{}, err
	}
	if cfg.SessionTTL <= 0 {
		return Config{}, fmt.Errorf("SESSION_TTL deve ser maior que zero")
	}
	// Seguro por padrão: o cookie só trafega em HTTPS. Em desenvolvimento
	// local (http) use COOKIE_SECURE=false.
	if cfg.CookieSecure, err = boolFromEnv(getenv, "COOKIE_SECURE", true); err != nil {
		return Config{}, err
	}
	if cfg.CookieSameSite, err = sameSiteFromEnv(getenv("COOKIE_SAMESITE")); err != nil {
		return Config{}, err
	}
	// Navegadores recusam SameSite=None sem Secure.
	if cfg.CookieSameSite == http.SameSiteNoneMode && !cfg.CookieSecure {
		return Config{}, fmt.Errorf("COOKIE_SAMESITE=none exige COOKIE_SECURE=true")
	}
	if cfg.AllowedOrigins, err = originsFromEnv(getenv("ALLOWED_ORIGINS")); err != nil {
		return Config{}, err
	}
	if cfg.TrustProxy, err = boolFromEnv(getenv, "TRUST_PROXY", false); err != nil {
		return Config{}, err
	}

	return cfg, nil
}

func boolFromEnv(getenv func(string) string, name string, def bool) (bool, error) {
	raw := getenv(name)
	if raw == "" {
		return def, nil
	}
	b, err := strconv.ParseBool(raw)
	if err != nil {
		return false, fmt.Errorf("%s deve ser true ou false", name)
	}
	return b, nil
}

// sameSiteFromEnv converte COOKIE_SAMESITE. Lax (padrão) bloqueia o envio do
// cookie em POST vindos de outros sites. Use "none" só se o frontend estiver
// em outro domínio (ex.: pages.dev chamando onrender.com).
func sameSiteFromEnv(raw string) (http.SameSite, error) {
	switch strings.ToLower(raw) {
	case "", "lax":
		return http.SameSiteLaxMode, nil
	case "strict":
		return http.SameSiteStrictMode, nil
	case "none":
		return http.SameSiteNoneMode, nil
	default:
		return 0, fmt.Errorf("COOKIE_SAMESITE deve ser lax, strict ou none")
	}
}

// originsFromEnv lê ALLOWED_ORIGINS, separadas por vírgula. Cada origem deve
// ser só esquema + host (+ porta), como o navegador envia no header Origin.
func originsFromEnv(raw string) ([]string, error) {
	var origins []string
	for _, item := range strings.Split(raw, ",") {
		origin := strings.TrimSpace(item)
		if origin == "" {
			continue
		}
		u, err := url.Parse(origin)
		if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" ||
			(u.Path != "" && u.Path != "/") || u.RawQuery != "" {
			return nil, fmt.Errorf("ALLOWED_ORIGINS: origem inválida %q (use algo como https://meusite.com)", origin)
		}
		origins = append(origins, u.Scheme+"://"+u.Host)
	}
	return origins, nil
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
