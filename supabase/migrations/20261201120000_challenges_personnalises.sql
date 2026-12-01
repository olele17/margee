-- ══════════════════════════════════════════════════════════════════
-- Challenges personnalisés (Pro, Elite)
--   1. Texte libre : description du challenge.
--   2. Objectif libre (type « custom ») : unité choisie (abonnés,
--      clients…) et progression saisie à la main dans challenge_entries.
--      Les 5 objectifs automatiques restent calculés depuis les ventes.
--   3. Couverture : une couleur prête à l'emploi OU une photo envoyée
--      dans le stockage privé « challenge-covers » (dossier = compte).
-- ══════════════════════════════════════════════════════════════════

-- ── 1 + 2 + 3 : nouvelles colonnes ─────────────────────────────────
alter table public.challenges
  add column description text check (description is null or char_length(description) <= 500),
  add column unit_label  text check (unit_label is null or char_length(btrim(unit_label)) between 1 and 30),
  add column cover_color text check (cover_color is null or cover_color in ('gold', 'ink', 'green', 'blue', 'rose', 'violet', 'orange', 'teal')),
  add column cover_path  text;

-- La photo est forcément rangée dans le dossier du compte
alter table public.challenges
  add constraint challenges_cover_path_own check (
    cover_path is null
    or (split_part(cover_path, '/', 1) = account_id::text
        and cover_path ~ '^[0-9a-f-]{36}/[0-9a-z-]{1,80}\.(webp|jpg|png)$')
  );

-- Nouveau type « custom » (objectif libre)
alter table public.challenges drop constraint challenges_type_check;
alter table public.challenges
  add constraint challenges_type_check check (type in ('ca', 'profit', 'sales_count', 'product_units', 'ad_budget', 'custom'));
alter table public.challenges
  add constraint challenges_custom_unit check (type <> 'custom' or unit_label is not null);

-- Clé (id, compte) pour rattacher les avancées au bon compte
alter table public.challenges add constraint challenges_id_account_key unique (id, account_id);

-- ── Avancées saisies à la main (objectif libre) ────────────────────
create table public.challenge_entries (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  challenge_id uuid not null,
  amount       bigint not null check (amount <> 0 and amount between -1000000000 and 1000000000),
  entry_date   date not null,
  note         text check (note is null or char_length(note) <= 200),
  created_at   timestamptz not null default now(),
  constraint challenge_entries_challenge_fk foreign key (challenge_id, account_id)
    references public.challenges (id, account_id) on delete cascade
);
create index challenge_entries_challenge_idx on public.challenge_entries (challenge_id, entry_date);
create index challenge_entries_account_idx on public.challenge_entries (account_id);
alter table public.challenge_entries enable row level security;

-- Une avancée : seulement sur un objectif libre, dans sa période, pas dans le futur
create or replace function private.challenge_entry_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.challenges%rowtype;
begin
  select * into v_c from public.challenges where id = new.challenge_id and account_id = new.account_id;
  if not found then
    raise exception 'Challenge introuvable.' using errcode = 'P0002';
  end if;
  if v_c.type <> 'custom' then
    raise exception 'Ce challenge se calcule tout seul : pas de saisie manuelle.' using errcode = 'P0001';
  end if;
  if new.entry_date < v_c.start_date or new.entry_date > v_c.end_date then
    raise exception 'La date doit être dans la période du challenge.' using errcode = 'P0001';
  end if;
  if new.entry_date > (now() at time zone 'Africa/Dakar')::date then
    raise exception 'La date ne peut pas être dans le futur.' using errcode = 'P0001';
  end if;
  new.note := nullif(btrim(new.note), '');
  return new;
end;
$$;
revoke all on function private.challenge_entry_check() from public, anon, authenticated;

create trigger challenge_entries_check
  before insert or update on public.challenge_entries
  for each row execute function private.challenge_entry_check();

-- Comme les challenges : lecture par le propriétaire, écriture avec un plan payant
create policy challenge_entries_select_own on public.challenge_entries for select to authenticated
  using (account_id = (select auth.uid()));
create policy challenge_entries_insert_own on public.challenge_entries for insert to authenticated
  with check ((account_id = (select auth.uid())) and (select private.has_paid_plan()));
create policy challenge_entries_update_own on public.challenge_entries for update to authenticated
  using ((account_id = (select auth.uid())) and (select private.has_paid_plan()))
  with check (account_id = (select auth.uid()));
create policy challenge_entries_delete_own on public.challenge_entries for delete to authenticated
  using ((account_id = (select auth.uid())) and (select private.has_paid_plan()));

revoke all on public.challenge_entries from anon;
grant select, insert, update, delete on public.challenge_entries to authenticated;

-- ── Photos de couverture : stockage privé, 1 Mo, images seulement ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('challenge-covers', 'challenge-covers', false, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

-- Chacun ne voit et ne modifie que son propre dossier ; envoi réservé aux plans payants
create policy challenge_covers_select_own on storage.objects for select to authenticated
  using (bucket_id = 'challenge-covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy challenge_covers_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'challenge-covers' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select private.has_paid_plan()));
create policy challenge_covers_update_own on storage.objects for update to authenticated
  using (bucket_id = 'challenge-covers' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select private.has_paid_plan()));
create policy challenge_covers_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'challenge-covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
