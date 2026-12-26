-- !! NÃO execute este arquivo no phpMyAdmin nem direto no mysql !!
-- Ele contém o Up (aplica) e o Down (DESFAZ, com DROP): só o goose separa os
-- dois. Fora dele, tudo é executado e os DADOS SÃO APAGADOS. Ver README.

-- Sessões de login (LBS-015/016).
--
-- O navegador guarda só um token aleatório num cookie HttpOnly; aqui fica
-- apenas o SHA-256 desse token. Assim, mesmo quem tiver acesso de leitura ao
-- banco não consegue reaproveitar uma sessão.
--
-- As datas são DATETIME sempre em UTC, gravadas pela aplicação. (TIMESTAMP
-- seria convertido pelo fuso horário da conexão e poderia deslocar a validade.)
-- ON DELETE CASCADE: excluir a conta encerra todas as sessões dela.

-- +goose Up
CREATE TABLE sessions (
    id         BIGINT   NOT NULL AUTO_INCREMENT,
    user_id    INT      NOT NULL,
    token_hash CHAR(64) NOT NULL,
    created_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_sessions_token_hash (token_hash),
    KEY idx_sessions_user_id (user_id),
    KEY idx_sessions_expires_at (expires_at),
    CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

-- +goose Down
DROP TABLE IF EXISTS sessions;
