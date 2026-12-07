ALTER TABLE procedimientos ADD COLUMN precio_cop INTEGER;

UPDATE procedimientos SET precio_cop = 0 WHERE precio_cop IS NULL;

ALTER TABLE procedimientos ALTER COLUMN precio_cop SET NOT NULL;

ALTER TABLE procedimientos
    ADD CONSTRAINT ck_procedimientos_precio CHECK (precio_cop >= 0);
