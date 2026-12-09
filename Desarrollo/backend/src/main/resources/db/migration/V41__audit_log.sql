-- RF17: Registro de auditoría.
--
-- Dos bitácoras separadas, ambas de sólo anexar (append-only):
--
--   * auditoria_clinica: acciones de una clínica sobre datos de pacientes y
--     citas. Tiene columna id_clinica, RLS por clínica y se purga junto con la
--     clínica cuando la plataforma la elimina (RF16).
--   * auditoria_plataforma: acciones de la plataforma (suspender, reactivar,
--     exportar y eliminar clínicas). No tiene columna id_clinica para que la
--     purga de clínicas no la borre; usa id_clinica_objetivo. Así sobrevive el
--     registro «clínica eliminada».
--
-- Las filas nunca se modifican ni se borran desde la aplicación: el rol
-- agendapro_app sólo conserva INSERT y SELECT, y un trigger rechaza UPDATE en
-- ambas tablas y DELETE salvo cuando la sesión corre como agendapro_platform
-- (necesario para la purga de fin de vida de una clínica).

CREATE TABLE auditoria_clinica (
    id_auditoria    BIGINT GENERATED ALWAYS AS IDENTITY,
    id_clinica      BIGINT       NOT NULL,
    ocurrido_en     timestamptz  NOT NULL,
    tipo_actor      varchar(16)  NOT NULL,
    id_usuario      BIGINT,
    nombre_usuario  varchar(150),
    roles           varchar(200),
    accion          varchar(60)  NOT NULL,
    tipo_objetivo   varchar(32)  NOT NULL,
    id_objetivo     varchar(64),
    ip              varchar(64),
    CONSTRAINT auditoria_clinica_pk PRIMARY KEY (id_auditoria),
    CONSTRAINT auditoria_clinica_clinica_fk
        FOREIGN KEY (id_clinica) REFERENCES clinicas (id_clinica) ON DELETE RESTRICT,
    CONSTRAINT auditoria_clinica_actor_ck
        CHECK (tipo_actor IN ('STAFF', 'PACIENTE', 'SISTEMA'))
);

CREATE INDEX auditoria_clinica_clinica_fecha_idx
    ON auditoria_clinica (id_clinica, ocurrido_en DESC);

ALTER TABLE auditoria_clinica ENABLE ROW LEVEL SECURITY;
ALTER TABLE auditoria_clinica FORCE ROW LEVEL SECURITY;
CREATE POLICY auditoria_clinica_tenant ON auditoria_clinica
    USING (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint)
    WITH CHECK (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint);

CREATE TABLE auditoria_plataforma (
    id_auditoria          BIGINT GENERATED ALWAYS AS IDENTITY,
    ocurrido_en           timestamptz  NOT NULL,
    tipo_actor            varchar(16)  NOT NULL,
    id_usuario            BIGINT,
    nombre_usuario        varchar(150),
    roles                 varchar(200),
    accion                varchar(60)  NOT NULL,
    tipo_objetivo         varchar(32)  NOT NULL,
    id_objetivo           varchar(64),
    id_clinica_objetivo   BIGINT,
    slug_clinica_objetivo varchar(80),
    ip                    varchar(64),
    CONSTRAINT auditoria_plataforma_pk PRIMARY KEY (id_auditoria),
    CONSTRAINT auditoria_plataforma_actor_ck
        CHECK (tipo_actor IN ('STAFF', 'PACIENTE', 'SISTEMA'))
);

CREATE INDEX auditoria_plataforma_fecha_idx
    ON auditoria_plataforma (ocurrido_en DESC);

-- Inmutabilidad: las bitácoras no se editan y sólo la purga de una clínica
-- (rol agendapro_platform) puede borrar filas de auditoria_clinica.
CREATE FUNCTION auditoria_inmutable() RETURNS trigger
    LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'La auditoría no se modifica.';
    END IF;
    IF TG_OP = 'DELETE' AND current_user <> 'agendapro_platform' THEN
        RAISE EXCEPTION 'La auditoría no se elimina.';
    END IF;
    RETURN OLD;
END;
$$;

CREATE TRIGGER auditoria_clinica_inmutable
    BEFORE UPDATE OR DELETE ON auditoria_clinica
    FOR EACH ROW EXECUTE FUNCTION auditoria_inmutable();

CREATE TRIGGER auditoria_plataforma_inmutable
    BEFORE UPDATE OR DELETE ON auditoria_plataforma
    FOR EACH ROW EXECUTE FUNCTION auditoria_inmutable();

-- Los privilegios por defecto entregan DML completo a agendapro_app; la
-- bitácora sólo admite insertar y consultar.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agendapro_app') THEN
        REVOKE UPDATE, DELETE ON auditoria_clinica FROM agendapro_app;
        REVOKE SELECT, INSERT, UPDATE, DELETE ON auditoria_plataforma FROM agendapro_app;
    END IF;
END;
$$;

COMMENT ON TABLE auditoria_clinica IS
    'RF17: bitácora inmutable de las acciones de una clínica sobre datos de pacientes y citas.';
COMMENT ON TABLE auditoria_plataforma IS
    'RF17: bitácora inmutable de las acciones de la plataforma; sobrevive a la eliminación de la clínica objetivo.';
