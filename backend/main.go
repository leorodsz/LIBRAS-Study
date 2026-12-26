package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"

	"libras_study/config"
	"libras_study/controllers"
	"libras_study/repositories"
	"libras_study/routes"
)

func main() {
	logger := slog.New(slog.NewTextHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	cfg, err := config.Load()
	if err != nil {
		logger.Error("erro ao carregar configuração", "erro", err)
		os.Exit(1)
	}

	// Um único pool de conexões para a aplicação inteira.
	db, err := config.OpenDB(context.Background(), cfg)
	if err != nil {
		logger.Error("erro ao conectar no banco", "erro", err)
		os.Exit(1)
	}
	defer db.Close()

	userRepo := repositories.NewUserRepository(db)
	router := routes.NewRouter(
		controllers.NewUserHandler(userRepo, logger),
		controllers.NewHealthHandler(db, logger),
	)

	logger.Info("servidor rodando", "endereco", "http://localhost:"+cfg.Port)
	if err := http.ListenAndServe(":"+cfg.Port, router); err != nil {
		logger.Error("servidor encerrado com erro", "erro", err)
	}
}
