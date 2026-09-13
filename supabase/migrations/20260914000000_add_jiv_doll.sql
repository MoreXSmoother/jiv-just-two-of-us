-- Jiv Living Dolls: persisted user choice. Kept on profiles so it follows the account.
alter table public.profiles
  add column if not exists doll_id smallint not null default 1;

alter table public.profiles
  add constraint profiles_doll_id_range
  check (doll_id between 1 and 10);
