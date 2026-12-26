package config

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"time"

	_ "github.com/go-sql-driver/mysql" // registra o driver "mysql" no database/sql
)

// OpenDB cria o pool de conexões com o banco e confirma que ele responde.
// Deve ser chamada UMA vez (no main); o *sql.DB é seguro para uso concorrente
// e deve ser compartilhado por toda a aplicação.
func OpenDB(ctx context.Context, cfg Config) (*sql.DB, error) {
	db, err := sql.Open("mysql", cfg.DSN())
	if err != nil {
		return nil, fmt.Errorf("erro ao configurar conexão com o banco: %w", err)
	}

	db.SetMaxOpenConns(cfg.DBMaxOpenConns)
	db.SetMaxIdleConns(cfg.DBMaxIdleConns)
	db.SetConnMaxLifetime(cfg.DBConnMaxLifetime)

	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := db.PingContext(pingCtx); err != nil {
		db.Close()
		return nil, fmt.Errorf("erro ao conectar no banco: %w", err)
	}

	return db, nil
}

// ConnectDB abre um pool novo a cada chamada e encerra o processo se falhar.
//
// Deprecated: use Load + OpenDB uma única vez no main e injete o *sql.DB.
// Mantida apenas porque services/serviceUser.go ainda a referencia;
// será removida na integração.
func ConnectDB() *sql.DB {
	cfg, err := Load()
	if err != nil {
		log.Fatal(err)
	}
	db, err := OpenDB(context.Background(), cfg)
	if err != nil {
		log.Fatal(err)
	}
	return db
}
