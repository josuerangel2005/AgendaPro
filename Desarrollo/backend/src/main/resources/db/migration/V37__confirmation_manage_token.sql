ALTER TABLE citas
    ADD COLUMN token_confirmacion_hash VARCHAR(64) UNIQUE;
