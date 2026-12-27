package main

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"libras_study/config"
	"libras_study/controllers"
	"libras_study/ratelimit"
	"libras_study/repositories"
	"libras_study/routes"
)

const (
	// Limites de tentativas de login / confirmação de senha.
	maxFailuresPerAccount = 5
	maxFailuresPerIP      = 20
	failureWindow         = 15 * time.Minute

	// Cadastros por IP. Folgado de propósito: uma turma inteira pode se
	// cadastrar pela mesma rede da escola.
	maxRegistersPerIP = 40
	registerWindow    = time.Hour

	// Lições concluídas por usuário. Ninguém faz tantas em uma hora; serve para
	// um programa não encher a tabela de progresso.
	maxLessonsPerUser = 60
	lessonWindow      = time.Hour
)

func main() {
	logger := slog.New(slog.NewTextHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	// A lógica fica em run() para que os defers (ex.: db.Close) rodem
	// antes do os.Exit, que encerra o processo sem executá-los.
	if err := run(logger); err != nil {
		logger.Error("servidor encerrado com erro", "erro", err)
		os.Exit(1)
	}
}

func run(logger *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("carregar configuração: %w", err)
	}

	// ctx é cancelado quando o processo recebe Ctrl+C (SIGINT) ou SIGTERM.
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// Um único pool de conexões para a aplicação inteira.
	db, err := config.OpenDB(ctx, cfg)
	if err != nil {
		return err
	}
	defer db.Close()

	userRepo := repositories.NewUserRepository(db)
	sessionRepo := repositories.NewSessionRepository(db)
	progressRepo := repositories.NewProgressRepository(db)
	rankingRepo := repositories.NewRankingRepository(db)

	cookie := controllers.CookieSettings{Secure: cfg.CookieSecure, SameSite: cfg.CookieSameSite, TTL: cfg.SessionTTL}
	accountLimiter := ratelimit.New(maxFailuresPerAccount, failureWindow)
	limits := controllers.AuthLimits{
		PerAccount: accountLimiter,
		PerIP:      ratelimit.New(maxFailuresPerIP, failureWindow),
		Register:   ratelimit.New(maxRegistersPerIP, registerWindow),
		TrustProxy: cfg.TrustProxy,
	}

	router, err := routes.NewRouter(routes.Deps{
		Auth:           controllers.NewAuthHandler(userRepo, sessionRepo, cookie, limits, logger),
		Users:          controllers.NewUserHandler(userRepo, sessionRepo, cookie, accountLimiter, logger),
		Progress:       controllers.NewProgressHandler(progressRepo, ratelimit.New(maxLessonsPerUser, lessonWindow), logger),
		Ranking:        controllers.NewRankingHandler(rankingRepo, logger),
		Health:         controllers.NewHealthHandler(db, logger),
		Sessions:       sessionRepo,
		AllowedOrigins: cfg.AllowedOrigins,
		Logger:         logger,
	})
	if err != nil {
		return fmt.Errorf("montar rotas: %w", err)
	}
	if !cfg.CookieSecure {
		logger.Warn("COOKIE_SECURE=false: use apenas em desenvolvimento local (http)")
	}

	// Timeouts evitam que clientes lentos ou travados prendam conexões para sempre.
	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
		ErrorLog:          slog.NewLogLogger(logger.Handler(), slog.LevelError),
	}

	serverErr := make(chan error, 1)
	go func() {
		logger.Info("servidor rodando", "endereco", "http://localhost:"+cfg.Port)
		serverErr <- srv.ListenAndServe()
	}()

	select {
	case err := <-serverErr:
		// Falhou ao subir (ex.: porta em uso).
		return fmt.Errorf("iniciar servidor: %w", err)
	case <-ctx.Done():
	}

	logger.Info("desligando servidor...")
	// Dá um tempo para as requisições em andamento terminarem.
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("desligar servidor: %w", err)
	}
	logger.Info("servidor desligado")
	return nil
}
