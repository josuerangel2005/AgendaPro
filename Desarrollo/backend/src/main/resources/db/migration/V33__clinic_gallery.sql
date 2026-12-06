-- S1/S5: photos the auxiliary uploads from the clinic settings and the public home shows in
-- its carousel. Like every clinic-owned table it carries id_clinica and row level security.
-- A removed photo is deactivated, never deleted (backend prompt, section 7), so the asset
-- stays in Cloudinary and history keeps pointing at a real URL.
CREATE TABLE imagenes_clinica (
    id_imagen         BIGSERIAL PRIMARY KEY,
    id_clinica        BIGINT NOT NULL REFERENCES clinicas(id_clinica) ON DELETE RESTRICT,
    url               VARCHAR(500) NOT NULL,
    public_id         VARCHAR(255) NOT NULL,
    texto_alternativo VARCHAR(160),
    orden             SMALLINT NOT NULL DEFAULT 0 CHECK (orden >= 0),
    activa            BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en         TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX imagenes_clinica_orden
    ON imagenes_clinica (id_clinica, orden, id_imagen)
    WHERE activa;

ALTER TABLE imagenes_clinica ENABLE ROW LEVEL SECURITY;
ALTER TABLE imagenes_clinica FORCE ROW LEVEL SECURITY;
CREATE POLICY imagenes_clinica_tenant ON imagenes_clinica
    USING (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint)
    WITH CHECK (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint);

COMMENT ON TABLE imagenes_clinica IS
    'Photos of the clinic published in the home carousel, ordered by `orden`';
