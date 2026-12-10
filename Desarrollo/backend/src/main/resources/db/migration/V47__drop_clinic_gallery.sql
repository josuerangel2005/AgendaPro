-- Drops the orphaned clinic gallery (home carousel). Since RF20 the public landing
-- is built from site blocks, and the site's own "gallery" block keeps its images in
-- the site document, so no feature reads this table any more. CASCADE removes the
-- index, the row level security policy and the BIGSERIAL sequence that V33 created.
DROP TABLE IF EXISTS imagenes_clinica CASCADE;
