-- RF16 (ext.): clinic offboarding tombstone.
-- When a clinic is deactivated and purged, its row is kept as a tombstone so the
-- slug stays reserved and the clinic can no longer be resolved. Every other row
-- that belongs to the clinic is physically removed by the purge service.
alter table clinicas add column eliminada_en timestamptz;

comment on column clinicas.eliminada_en is
    'Timestamp of the clinic offboarding. When set, the clinic is a tombstone: its data was purged and the slug stays reserved.';

create index clinicas_eliminada_en_idx on clinicas (eliminada_en)
    where eliminada_en is not null;
