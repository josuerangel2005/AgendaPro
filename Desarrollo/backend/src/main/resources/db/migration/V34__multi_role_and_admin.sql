-- Multi-role staff accounts with atomic permissions.
-- A user may hold several roles; the role catalog gains ADMIN (clinic owner).

INSERT INTO roles (nombre_rol)
VALUES ('ADMIN')
ON CONFLICT (nombre_rol) DO NOTHING;

CREATE TABLE usuario_roles (
    id_usuario BIGINT NOT NULL,
    id_rol BIGINT NOT NULL,
    CONSTRAINT usuario_roles_pk PRIMARY KEY (id_usuario, id_rol),
    CONSTRAINT usuario_roles_usuario_fk FOREIGN KEY (id_usuario)
        REFERENCES usuarios (id_usuario) ON DELETE CASCADE,
    CONSTRAINT usuario_roles_rol_fk FOREIGN KEY (id_rol)
        REFERENCES roles (id_rol) ON DELETE RESTRICT
);

-- Existing accounts keep exactly the role they already had.
INSERT INTO usuario_roles (id_usuario, id_rol)
SELECT u.id_usuario, u.id_rol
FROM usuarios u
WHERE NOT EXISTS (
    SELECT 1 FROM usuario_roles ur WHERE ur.id_usuario = u.id_usuario
);

ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_clinica_rol_check;
ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_fk;
ALTER TABLE usuarios DROP COLUMN id_rol;

-- A platform administrator is exclusive: no clinic and no other role. A clinic
-- account cannot carry PLATAFORMA.
CREATE OR REPLACE FUNCTION usuario_roles_check() RETURNS trigger AS $$
DECLARE
    user_clinic BIGINT;
    role_name VARCHAR(50);
    existing_roles INTEGER;
BEGIN
    SELECT id_clinica INTO user_clinic
    FROM usuarios WHERE id_usuario = NEW.id_usuario;

    SELECT nombre_rol INTO role_name
    FROM roles WHERE id_rol = NEW.id_rol;

    IF role_name = 'PLATAFORMA' THEN
        IF user_clinic IS NOT NULL THEN
            RAISE EXCEPTION 'PLATAFORMA no puede pertenecer a una clínica';
        END IF;
        SELECT count(*) INTO existing_roles
        FROM usuario_roles WHERE id_usuario = NEW.id_usuario;
        IF existing_roles > 0 THEN
            RAISE EXCEPTION 'PLATAFORMA no puede combinarse con otros roles';
        END IF;
    ELSIF user_clinic IS NULL THEN
        RAISE EXCEPTION 'Un usuario de plataforma solo puede tener el rol PLATAFORMA';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER usuario_roles_check_trigger
BEFORE INSERT OR UPDATE ON usuario_roles
FOR EACH ROW EXECUTE FUNCTION usuario_roles_check();

ALTER TABLE usuario_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE usuario_roles FORCE ROW LEVEL SECURITY;

CREATE POLICY usuario_roles_tenant ON usuario_roles
    USING (EXISTS (
        SELECT 1 FROM usuarios u
        WHERE u.id_usuario = usuario_roles.id_usuario
          AND u.id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint))
    WITH CHECK (EXISTS (
        SELECT 1 FROM usuarios u
        WHERE u.id_usuario = usuario_roles.id_usuario
          AND u.id_clinica = NULLIF(current_setting('app.clinic_id', true), '')::bigint));
