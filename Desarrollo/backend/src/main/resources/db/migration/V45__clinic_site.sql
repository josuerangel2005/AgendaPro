-- RF20: Página pública editable por cada clínica.
--
-- Una fila por clínica con el documento JSON del borrador y el publicado.
-- version_borrador se incrementa en cada guardado y se usa para detectar
-- ediciones concurrentes (UPDATE ... WHERE version_borrador = ?). Las
-- escrituras y lecturas del panel pasan por RLS con app.clinic_id, igual que
-- el resto de las tablas por clínica (V12).

CREATE TABLE sitio_clinica (
    id_clinica       BIGINT       NOT NULL,
    borrador         jsonb,
    publicado        jsonb,
    version_borrador integer      NOT NULL,
    publicado_en     timestamptz,
    actualizado_en   timestamptz  NOT NULL,
    CONSTRAINT sitio_clinica_pk PRIMARY KEY (id_clinica),
    CONSTRAINT sitio_clinica_clinica_fk
        FOREIGN KEY (id_clinica) REFERENCES clinicas (id_clinica) ON DELETE RESTRICT,
    CONSTRAINT sitio_clinica_version_ck CHECK (version_borrador >= 1)
);

COMMENT ON TABLE sitio_clinica IS
    'Documento JSON de la página pública de cada clínica (RF20): borrador y publicado.';

ALTER TABLE sitio_clinica ENABLE ROW LEVEL SECURITY;
ALTER TABLE sitio_clinica FORCE ROW LEVEL SECURITY;
CREATE POLICY sitio_clinica_tenant ON sitio_clinica
    USING (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint)
    WITH CHECK (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint);
