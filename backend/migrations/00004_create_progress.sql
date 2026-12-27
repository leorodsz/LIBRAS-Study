-- !! NÃO execute este arquivo no phpMyAdmin nem direto no mysql !!
-- Ele contém o Up (aplica) e o Down (DESFAZ, com DROP): só o goose separa os
-- dois. Fora dele, tudo é executado e os DADOS SÃO APAGADOS. Ver README.

-- Trilha de aprendizado e ranking (LBS-025/026).
--
-- lesson_completions guarda uma linha por lição concluída. XP, dias seguidos e
-- ranking são calculados a partir dela, então não há totais para dessincronizar.
-- completed_at é UTC; completed_on é o dia no horário de Brasília, que é o que
-- vale para "dias seguidos" e para a semana do ranking.
--
-- sign_progress guarda só acertos e erros por sinal. Nunca imagem nem pontos da mão.
--
-- ranking_profiles só tem linha para quem ESCOLHEU aparecer no ranking. O que
-- os outros veem é o apelido, nunca o nome ou o e-mail da conta.
--
-- ON DELETE CASCADE: excluir a conta apaga todo o progresso dela.

-- +goose Up
CREATE TABLE lesson_completions (
    id           BIGINT      NOT NULL AUTO_INCREMENT,
    user_id      INT         NOT NULL,
    lesson_id    VARCHAR(40) NOT NULL,
    xp           INT         NOT NULL,
    completed_at DATETIME    NOT NULL,
    completed_on DATE        NOT NULL,
    PRIMARY KEY (id),
    KEY idx_lesson_completions_user_day (user_id, completed_on),
    KEY idx_lesson_completions_day (completed_on),
    CONSTRAINT fk_lesson_completions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

CREATE TABLE sign_progress (
    user_id           INT         NOT NULL,
    sign_id           VARCHAR(20) NOT NULL,
    hits              INT         NOT NULL,
    misses            INT         NOT NULL,
    last_practiced_at DATETIME    NOT NULL,
    PRIMARY KEY (user_id, sign_id),
    CONSTRAINT fk_sign_progress_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

CREATE TABLE ranking_profiles (
    user_id    INT         NOT NULL,
    nickname   VARCHAR(20) NOT NULL,
    created_at DATETIME    NOT NULL,
    PRIMARY KEY (user_id),
    -- A collation ignora maiúsculas e acentos: "Ana" e "aná" não podem coexistir.
    UNIQUE KEY uq_ranking_profiles_nickname (nickname),
    CONSTRAINT fk_ranking_profiles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

-- +goose Down
DROP TABLE IF EXISTS ranking_profiles;
DROP TABLE IF EXISTS sign_progress;
DROP TABLE IF EXISTS lesson_completions;
