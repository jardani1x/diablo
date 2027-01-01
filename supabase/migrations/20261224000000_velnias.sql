-- Velnias: what an account keeps. Run it once, in the SQL editor of the Supabase project or with `supabase db push`.
-- Everybody can reach their own rows and nobody else's: the rules below are the only thing between the open internet and the tables.

create table public.heroes (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  rev        integer     not null default 1,
  data       jsonb       check (data is null or (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 120000)),
  gone       boolean     not null generated always as (data is null) stored,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
comment on table  public.heroes      is 'One row to a hero. data is null once the hero has been forgotten, so that other devices hear of it.';
comment on column public.heroes.rev  is 'Goes up by one with every change. A device may only write over the revision it has seen.';

create table public.vaults (
  user_id    uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  rev        integer     not null default 1,
  data       jsonb       not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 120000),
  updated_at timestamptz not null default now()
);
comment on table public.vaults is 'The coffin that all of one account''s heroes share.';

-- The database numbers the revisions, not the device.
create function public.velnias_stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.rev := 1;
  else
    new.rev := old.rev + 1;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger stamp before insert or update on public.heroes for each row execute function public.velnias_stamp();
create trigger stamp before insert or update on public.vaults for each row execute function public.velnias_stamp();

-- Enough heroes for anyone, and not enough to fill the disk.
create function public.velnias_room() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.data is not null and (select count(*) from public.heroes h where h.user_id = new.user_id and h.data is not null and h.id <> new.id) >= 60 then
    raise exception 'this account is full: 60 heroes' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.heroes h where h.user_id = new.user_id) >= 2000 then
    raise exception 'this account is full: 2000 names' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger room before insert or update of data on public.heroes for each row execute function public.velnias_room();

alter table public.heroes enable row level security;
alter table public.vaults enable row level security;

create policy "read your own"  on public.heroes for select to authenticated using ((select auth.uid()) = user_id);
create policy "add your own"   on public.heroes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change your own" on public.heroes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "read your own"  on public.vaults for select to authenticated using ((select auth.uid()) = user_id);
create policy "add your own"   on public.vaults for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change your own" on public.vaults for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Only these columns can be written, whatever the policies say.
revoke all on public.heroes, public.vaults from anon, authenticated;
grant select on public.heroes, public.vaults to authenticated;
grant insert (id, data), update (data) on public.heroes to authenticated;
grant insert (data), update (data) on public.vaults to authenticated;
revoke execute on function public.velnias_stamp(), public.velnias_room() from public, anon, authenticated;

-- Deleting an account takes its rows with it.
create function public.delete_my_account() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
