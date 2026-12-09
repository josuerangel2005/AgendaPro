-- RF16: every public booking keeps the patient's authorization to process their
-- personal data (Ley 1581 de 2012), together with the exact version of the privacy
-- policy that was in force when the patient accepted it.
--
-- One row per booking: the history is append-only, like the reminder log. The row is
-- clinic owned, so it is protected by row level security exactly like `citas`.
CREATE TABLE autorizaciones_datos_personales (
    id_autorizacion  BIGINT GENERATED ALWAYS AS IDENTITY,
    id_clinica       BIGINT NOT NULL,
    id_paciente      BIGINT NOT NULL,
    id_cita          BIGINT NOT NULL,
    whatsapp         BOOLEAN NOT NULL,
    version_politica VARCHAR(12) NOT NULL,
    otorgado_en      TIMESTAMPTZ NOT NULL,
    CONSTRAINT autorizaciones_datos_personales_pk PRIMARY KEY (id_autorizacion),
    CONSTRAINT autorizaciones_datos_personales_clinica_fk
        FOREIGN KEY (id_clinica) REFERENCES clinicas (id_clinica) ON DELETE RESTRICT,
    CONSTRAINT autorizaciones_datos_personales_paciente_fk
        FOREIGN KEY (id_clinica, id_paciente) REFERENCES pacientes (id_clinica, id_paciente) ON DELETE RESTRICT,
    CONSTRAINT autorizaciones_datos_personales_cita_fk
        FOREIGN KEY (id_clinica, id_cita) REFERENCES citas (id_clinica, id_cita) ON DELETE RESTRICT
);

-- Every export and every deletion reads the authorizations of one patient.
CREATE INDEX autorizaciones_datos_personales_paciente_idx
    ON autorizaciones_datos_personales (id_clinica, id_paciente, otorgado_en);

-- Row level security, exactly like every other clinic-owned table in V12: the
-- application pool only sees the authorizations of the current clinic.
ALTER TABLE autorizaciones_datos_personales ENABLE ROW LEVEL SECURITY;
ALTER TABLE autorizaciones_datos_personales FORCE ROW LEVEL SECURITY;
CREATE POLICY autorizaciones_datos_personales_tenant ON autorizaciones_datos_personales
    USING (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint)
    WITH CHECK (id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint);

COMMENT ON TABLE autorizaciones_datos_personales IS
    'Authorization to process the personal data of a patient, granted when booking publicly';
COMMENT ON COLUMN autorizaciones_datos_personales.id_paciente IS
    'Patient whose data may be processed; the statement never disappears, deletion anonymizes the patient';
COMMENT ON COLUMN autorizaciones_datos_personales.id_cita IS
    'Booking that captured the authorization; one row per booking keeps the history';
COMMENT ON COLUMN autorizaciones_datos_personales.whatsapp IS
    'Whether the patient also authorized receiving messages through WhatsApp';
COMMENT ON COLUMN autorizaciones_datos_personales.version_politica IS
    'First 12 hex characters of the SHA-256 of the privacy policy text in force when granted';
COMMENT ON COLUMN autorizaciones_datos_personales.otorgado_en IS
    'Moment the patient accepted the authorization';
