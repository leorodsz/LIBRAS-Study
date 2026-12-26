-- !! NÃO execute este arquivo no phpMyAdmin nem direto no mysql !!
-- Ele contém o Up (aplica) e o Down (DESFAZ, com DROP): só o goose separa os
-- dois. Fora dele, tudo é executado e os DADOS SÃO APAGADOS. Ver README.

-- Migration inicial: tabela de usuários.
-- Espelha o esquema que já existe nos bancos locais (por isso o IF NOT EXISTS),
-- então pode ser aplicada tanto num banco vazio quanto num banco já criado à mão.

-- +goose Up
CREATE TABLE IF NOT EXISTS users (
    id    INT          NOT NULL AUTO_INCREMENT,
    nome  VARCHAR(200) NOT NULL,
    email VARCHAR(200) NOT NULL,
    senha VARCHAR(150) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

-- +goose Down
DROP TABLE IF EXISTS users;
