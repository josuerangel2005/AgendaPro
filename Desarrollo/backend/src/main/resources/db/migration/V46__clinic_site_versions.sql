-- S8: immutable copies of the published clinic site, used by the Versiones tab.
-- Every publish stores a row here in the same transaction, so the public page and the
-- history never diverge. The rows are tenant scoped with the same policy as sitio_clinica.

CREATE TABLE sitio_clinica_version (
    id bigserial NOT NULL,
    id_clinica bigint NOT NULL,
    contenido jsonb NOT NULL,
    nota varchar(120),
    publicado_en timestamptz NOT NULL,
    publicado_por bigint,
    CONSTRAINT sitio_clinica_version_pk PRIMARY KEY (id),
    CONSTRAINT sitio_clinica_version_clinica_fk FOREIGN KEY (id_clinica)
        REFERENCES clinicas (id_clinica) ON DELETE RESTRICT,
    CONSTRAINT sitio_clinica_version_publicado_por_fk FOREIGN KEY (publicado_por)
        REFERENCES usuarios (id_usuario) ON DELETE RESTRICT
);

CREATE INDEX sitio_clinica_version_clinica_fecha_idx
    ON sitio_clinica_version (id_clinica, publicado_en DESC, id DESC);

COMMENT ON TABLE sitio_clinica_version IS
    'Copias inmutables del sitio de cada clínica, una por publicación.';

ALTER TABLE sitio_clinica_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE sitio_clinica_version FORCE ROW LEVEL SECURITY;

CREATE POLICY sitio_clinica_version_tenant ON sitio_clinica_version
    USING (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint)
    WITH CHECK (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint);
