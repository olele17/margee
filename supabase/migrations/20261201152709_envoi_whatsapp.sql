-- ══════════════════════════════════════════════════════════════════
-- Envoi au client par WhatsApp
--   sent_via / sent_at : trace du clic sur « Envoyer sur WhatsApp »
--   (pas une preuve de réception ni de lecture).
--   Le numéro et la trace passent par des fonctions limitées au
--   propriétaire : les ventes restent non modifiables directement.
--   Réglages du compte : modèle de message, indicatif par défaut.
-- ══════════════════════════════════════════════════════════════════

alter table public.sales
  add column sent_via text constraint sales_sent_via_check check (sent_via in ('whatsapp')),
  add column sent_at  timestamptz,
  add constraint sales_sent_both check ((sent_via is null) = (sent_at is null));

alter table public.documents
  add column sent_via text constraint documents_sent_via_check check (sent_via in ('whatsapp')),
  add column sent_at  timestamptz,
  add constraint documents_sent_both check ((sent_via is null) = (sent_at is null));

-- Réglages « Envoi au client » (null = message par défaut)
alter table public.profiles
  add column whatsapp_template text
    constraint profiles_whatsapp_template_check check (char_length(btrim(whatsapp_template)) between 1 and 1000),
  add column default_country_code text not null default '221'
    constraint profiles_country_code_check check (default_country_code ~ '^[1-9][0-9]{0,2}$');
grant update (whatsapp_template, default_country_code) on public.profiles to authenticated;

-- Le navigateur ne choisit ni le jeton, ni la trace d'envoi
create or replace function private.documents_protect_share()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.public_token := private.new_public_token();
      new.sent_via := null;
      new.sent_at := null;
    else
      new.public_token := old.public_token;
      new.sent_via := old.sent_via;
      new.sent_at := old.sent_at;
    end if;
  end if;
  return new;
end;
$$;

-- ── Trace de l'envoi ─────────────────────────────────────────────
create or replace function public.mark_document_sent(p_type text, p_id uuid, p_via text default 'whatsapp')
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_at  timestamptz;
begin
  if v_uid is null then
    raise exception 'Connecte-toi pour envoyer un document.' using errcode = '42501';
  end if;
  if p_via is distinct from 'whatsapp' then
    raise exception 'Mode d''envoi inconnu.' using errcode = '22023';
  end if;
  if p_type = 'receipt' then
    update public.sales set sent_via = p_via, sent_at = now()
     where id = p_id and account_id = v_uid returning sent_at into v_at;
  elsif p_type in ('quote', 'invoice') then
    update public.documents set sent_via = p_via, sent_at = now()
     where id = p_id and account_id = v_uid and kind = p_type returning sent_at into v_at;
  else
    raise exception 'Type de document inconnu.' using errcode = '22023';
  end if;
  if v_at is null then
    raise exception 'Document introuvable.' using errcode = 'P0002';
  end if;
  return v_at;
end;
$$;
revoke all on function public.mark_document_sent(text, uuid, text) from public, anon;
grant execute on function public.mark_document_sent(text, uuid, text) to authenticated;

-- ── Numéro du client, saisi au moment de l'envoi ─────────────────
create or replace function public.set_client_phone(p_type text, p_id uuid, p_phone text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_phone text := btrim(coalesce(p_phone, ''));
  v_saved text;
begin
  if v_uid is null then
    raise exception 'Connecte-toi pour enregistrer un numéro.' using errcode = '42501';
  end if;
  if char_length(v_phone) > 40 or v_phone !~ '^[+0-9][0-9 ().\-]*$'
     or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) not between 7 and 17 then
    raise exception 'Numéro invalide, corrige-le avant d''envoyer.' using errcode = '22023';
  end if;
  if p_type = 'receipt' then
    update public.sales set client_phone = v_phone
     where id = p_id and account_id = v_uid returning client_phone into v_saved;
  elsif p_type in ('quote', 'invoice') then
    update public.documents set client_phone = v_phone
     where id = p_id and account_id = v_uid and kind = p_type returning client_phone into v_saved;
  else
    raise exception 'Type de document inconnu.' using errcode = '22023';
  end if;
  if v_saved is null then
    raise exception 'Document introuvable.' using errcode = 'P0002';
  end if;
  return v_saved;
end;
$$;
revoke all on function public.set_client_phone(text, uuid, text) from public, anon;
grant execute on function public.set_client_phone(text, uuid, text) to authenticated;
