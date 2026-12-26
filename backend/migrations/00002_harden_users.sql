-- !! NÃO execute este arquivo no phpMyAdmin nem direto no mysql !!
-- Ele contém o Up (aplica) e o Down (DESFAZ, com DROP): só o goose separa os
-- dois. Fora dele, tudo é executado e os DADOS SÃO APAGADOS. Ver README.

-- Endurece a tabela de usuários (LBS-012):
--  * email com até 254 caracteres (limite prático da RFC 5321);
--  * senha obrigatória e com espaço para hash (bcrypt gera 60 caracteres;
--    255 deixa margem para trocar por argon2id no futuro);
--  * colunas de auditoria created_at / updated_at.
--
-- ATENÇÃO: esta migration NÃO converte senhas antigas em texto puro para hash.
-- Bancos que já têm usuários com senha em texto puro precisam de um plano
-- (ver "Senhas legadas" em CLAUDE.md) antes de o login com bcrypt entrar no ar.

-- +goose Up
ALTER TABLE users
    MODIFY email VARCHAR(254) NOT NULL,
    MODIFY senha VARCHAR(255) NOT NULL,
    ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

-- +goose Down
ALTER TABLE users
    DROP COLUMN updated_at,
    DROP COLUMN created_at,
    MODIFY senha VARCHAR(150) NULL,
    MODIFY email VARCHAR(200) NOT NULL;
