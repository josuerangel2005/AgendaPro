-- RNF08: the platform panel shows the last successful sign-in of each clinic's staff.
alter table usuarios
    add column ultimo_acceso_en timestamptz;
