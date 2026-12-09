-- RF18: registro autónomo de clínicas.
-- Una clínica creada desde el formulario público nace inactiva y con confirmada_en nulo:
-- no se publica y su administrador no puede ingresar hasta confirmar el correo.

alter table clinicas add column confirmada_en timestamptz;

comment on column clinicas.confirmada_en is
    'Momento en que la clínica quedó activa. Nulo mientras espera la confirmación del registro autónomo.';

-- Las clínicas que ya existían están confirmadas desde su creación.
update clinicas set confirmada_en = creado_en;

create table tokens_registro_clinica (
    id_token bigint generated always as identity primary key,
    id_clinica bigint not null,
    id_usuario bigint not null,
    hash_token varchar(64) not null unique,
    expira_en timestamptz not null,
    usado_en timestamptz,
    creado_en timestamptz not null default now()
);

comment on table tokens_registro_clinica is
    'Enlaces de un solo uso que confirman el correo de la clínica registrada desde el sitio público.';
comment on column tokens_registro_clinica.hash_token is
    'SHA-256 del token; el valor original solo viaja en el correo.';
comment on column tokens_registro_clinica.expira_en is
    'Vigencia del enlace: 24 horas desde su creación.';
comment on column tokens_registro_clinica.usado_en is
    'Momento en que el enlace se consumió; no vuelve a servir.';

alter table tokens_registro_clinica
    add constraint tokens_registro_clinica_clinica_fk
        foreign key (id_clinica) references clinicas (id_clinica) on delete restrict;

alter table tokens_registro_clinica
    add constraint tokens_registro_clinica_usuario_fk
        foreign key (id_clinica, id_usuario) references usuarios (id_clinica, id_usuario)
        on delete restrict;

create index tokens_registro_clinica_clinica_idx
    on tokens_registro_clinica (id_clinica, creado_en);

alter table tokens_registro_clinica enable row level security;
alter table tokens_registro_clinica force row level security;
create policy tokens_registro_clinica_tenant on tokens_registro_clinica
    using (id_clinica = nullif(current_setting('app.clinic_id', true), '')::bigint)
    with check (id_clinica = nullif(current_setting('app.clinic_id', true), '')::bigint);
