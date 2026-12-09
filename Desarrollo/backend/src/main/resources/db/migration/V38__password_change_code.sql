-- RF15: a six-digit code, sent by mail, to change the own password while signed in.
--
-- The forced temporary-password flow (PUT /api/v1/auth/password) stays as it is; this
-- table backs the email-code flow: POST /api/v1/auth/password/code issues a code and
-- POST /api/v1/auth/password/code/confirm consumes it. Only the BCrypt hash of the code
-- is stored, never the code itself.
--
-- `id_clinica` is nullable for the same reason `usuarios.id_clinica` and
-- `codigos_recuperacion_mfa.id_clinica` are: a PLATAFORMA account lives outside every
-- clinic, so its codes are reached through the platform pool, which bypasses row level
-- security. For every clinic account the column is set and the composite foreign key
-- keeps the code in the clinic of its owner.
CREATE TABLE codigos_cambio_password (
    id_codigo   BIGINT GENERATED ALWAYS AS IDENTITY,
    id_clinica  BIGINT,
    id_usuario  BIGINT NOT NULL,
    hash_codigo VARCHAR(100) NOT NULL,
    intentos    INT NOT NULL DEFAULT 0,
    expira_en   TIMESTAMPTZ NOT NULL,
    usado_en    TIMESTAMPTZ,
    creado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT codigos_cambio_password_pk PRIMARY KEY (id_codigo),
    CONSTRAINT codigos_cambio_password_clinica_fk
        FOREIGN KEY (id_clinica) REFERENCES clinicas (id_clinica) ON DELETE RESTRICT,
    -- MATCH SIMPLE, like every other composite key of the schema: for a platform
    -- account (NULL clinic) only the existence of the account goes unchecked, and
    -- `usuarios` rows are never deleted (section 7), so nothing is lost there.
    CONSTRAINT codigos_cambio_password_usuario_fk
        FOREIGN KEY (id_clinica, id_usuario) REFERENCES usuarios (id_clinica, id_usuario) ON DELETE RESTRICT
);

-- One account accumulates one row per send, so the lookup by account stays indexed.
CREATE INDEX codigos_cambio_password_usuario_idx
    ON codigos_cambio_password (id_clinica, id_usuario, creado_en);

-- Row level security, exactly like every other clinic-owned table in V12: the
-- application pool only sees the codes of the current clinic, so a code of one clinic
-- can never change the password of another. The platform rows (NULL clinic) are
-- invisible to it and are reached through the platform pool, as with `usuarios`.
ALTER TABLE codigos_cambio_password ENABLE ROW LEVEL SECURITY;
ALTER TABLE codigos_cambio_password FORCE ROW LEVEL SECURITY;
CREATE POLICY codigos_cambio_password_tenant ON codigos_cambio_password
    USING (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint)
    WITH CHECK (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint);

COMMENT ON TABLE codigos_cambio_password IS
    'Six-digit single-use codes that let a signed-in account change its own password';
COMMENT ON COLUMN codigos_cambio_password.hash_codigo IS
    'BCrypt hash of the six-digit code; the code itself only travels in the mail';
COMMENT ON COLUMN codigos_cambio_password.intentos IS
    'Failed confirmations so far; the code dies at five';
COMMENT ON COLUMN codigos_cambio_password.expira_en IS
    'Moment the code stops working';
COMMENT ON COLUMN codigos_cambio_password.usado_en IS
    'Moment the code was used or superseded by a new one; NULL means still usable';
