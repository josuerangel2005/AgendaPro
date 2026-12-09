-- RF19 — Planes de suscripción.
--
-- Every clinic has a plan. Gratis keeps one active dentist and fifty appointments per
-- month; Pro lifts both limits and may carry an expiry date. Clinics that already exist
-- move to Pro without expiry so nothing they use today stops working, and the column
-- default keeps that behaviour for clinics created from the platform panel. The public
-- signup writes Gratis explicitly.
alter table clinicas add column plan_vence_en date;

update clinicas
   set plan = 'PRO',
       plan_vence_en = null;

alter table clinicas alter column plan set default 'PRO';
alter table clinicas alter column plan set not null;

alter table clinicas
    add constraint clinicas_plan_check check (plan in ('GRATIS', 'PRO'));

comment on column clinicas.plan is
    'Plan de suscripción: GRATIS (límites de odontólogos y citas) o PRO (sin límites).';
comment on column clinicas.plan_vence_en is
    'Fecha de vencimiento del plan PRO; nula cuando no vence o el plan es GRATIS.';
