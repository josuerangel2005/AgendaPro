-- The dark theme is gone; the light logo is the only brand image.
ALTER TABLE configuracion_clinica
    DROP COLUMN logo_oscuro_url;
