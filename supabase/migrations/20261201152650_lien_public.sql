-- ══════════════════════════════════════════════════════════════════
-- Lien public des reçus, factures et devis (/d/:token)
--   Chaque vente (reçu) et chaque facture / devis a un jeton aléatoire
--   de 64 caractères, généré par la base (existants compris).
--   Seule porte d'entrée sans connexion : get_public_document(token),
--   qui ne renvoie que ce qui est affiché. Jamais le compte, les coûts,
--   les marges, ni le téléphone, l'email ou l'adresse du client.
--   rotate_public_link régénère le jeton : l'ancien lien ne marche plus.
--   RLS et record_sale inchangées.
-- ══════════════════════════════════════════════════════════════════

-- Deux UUID aléatoires (générateur cryptographique) : 244 bits
create or replace function private.new_public_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;
revoke all on function private.new_public_token() from public, anon;
-- Valeur par défaut des factures / devis créés par l'e-commerçant connecté
grant execute on function private.new_public_token() to authenticated;

alter table public.sales
  add column public_token text not null default private.new_public_token()
    constraint sales_public_token_format check (public_token ~ '^[0-9a-f]{64}$');
alter table public.sales add constraint sales_public_token_key unique (public_token);

alter table public.documents
  add column public_token text not null default private.new_public_token()
    constraint documents_public_token_format check (public_token ~ '^[0-9a-f]{64}$');
alter table public.documents add constraint documents_public_token_key unique (public_token);

-- Factures / devis : le navigateur peut modifier la ligne, mais jamais
-- choisir le jeton. (Ventes : aucune écriture directe possible.)
-- SECURITY INVOKER voulu : current_user distingue l'appel direct
-- (authenticated) d'une fonction de la base.
create or replace function private.documents_protect_share()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.public_token := private.new_public_token();
    else
      new.public_token := old.public_token;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.documents_protect_share() from public, anon, authenticated;

create trigger documents_protect_share before insert or update on public.documents
  for each row execute function private.documents_protect_share();

-- ── Lecture publique ─────────────────────────────────────────────
-- Jeton inconnu, révoqué, ou compte suspendu : null.
create or replace function public.get_public_document(p_token text)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
declare
  v_sale    public.sales%rowtype;
  v_doc     public.documents%rowtype;
  v_account uuid;
  v_body    jsonb;
  v_shop    jsonb;
  v_goods   bigint;
  v_deliv   bigint;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return null;
  end if;

  select * into v_sale from public.sales where public_token = p_token;
  if found then
    v_account := v_sale.account_id;
    v_goods := v_sale.unit_price * v_sale.qty;
    -- Livraison affichée seulement si le client l'a payée (comme sur le PDF)
    v_deliv := case when v_sale.delivery_paid_by_client then v_sale.delivery_cost else 0 end;
    v_body := jsonb_build_object(
      'type', 'receipt',
      'number', v_sale.receipt_number,
      'date', (v_sale.sold_at at time zone 'Africa/Dakar')::date,
      'client_name', v_sale.client_name,
      'items', jsonb_build_array(jsonb_build_object(
        'description', v_sale.product_name, 'qty', v_sale.qty,
        'unit_price', v_sale.unit_price, 'total', v_goods)),
      'delivery', v_deliv,
      'total', v_goods + v_deliv);
  else
    select * into v_doc from public.documents where public_token = p_token;
    if not found then
      return null;
    end if;
    v_account := v_doc.account_id;
    v_body := jsonb_build_object(
      'type', v_doc.kind,
      'number', v_doc.number,
      'date', v_doc.issue_date,
      'due_date', v_doc.due_date,
      -- Le client voit « payée » ou « annulée », pas les statuts internes
      'status', case when v_doc.status in ('paid', 'cancelled') then v_doc.status end,
      'paid_at', v_doc.paid_at,
      'client_name', v_doc.client_name,
      'items', (select coalesce(jsonb_agg(jsonb_build_object(
                  'description', it ->> 'description', 'qty', it -> 'qty',
                  'unit_price', it -> 'unit_price', 'total', it -> 'total') order by n), '[]'::jsonb)
                  from jsonb_array_elements(v_doc.items) with ordinality as x(it, n)),
      'subtotal', v_doc.subtotal,
      'discount_percent', v_doc.discount_percent,
      'discount_amount', v_doc.discount_amount,
      'tax_rate', v_doc.tax_rate,
      'tax_amount', v_doc.tax_amount,
      'total', v_doc.total,
      'notes', v_doc.notes);
  end if;

  -- Boutique : ce qui est imprimé sur le PDF. Email : celui de contact
  -- seulement, jamais l'email de connexion (Paramètres le préremplit comme
  -- email de contact : s'il est identique, il n'est pas renvoyé).
  select jsonb_build_object(
           'name', p.business_name,
           'phone', p.phone,
           'email', case when lower(btrim(p.receipt_email)) is distinct from lower(btrim(p.email))
                          and not exists (select 1 from auth.users u where u.id = p.id and lower(u.email) = lower(btrim(p.receipt_email)))
                         then p.receipt_email end,
           'address', p.receipt_address,
           'city', p.receipt_city,
           'note', p.receipt_note,
           'logo', p.receipt_logo,
           'signature', p.receipt_signature,
           'color_primary', p.receipt_color_primary,
           'color_accent', p.receipt_color_accent,
           'margee_mention', coalesce(s.plan_id, 'free') = 'free')
    into v_shop
    from public.profiles p
    left join public.subscriptions s on s.account_id = p.id
   where p.id = v_account and coalesce(s.status, '') <> 'suspended';
  if v_shop is null then
    return null;
  end if;

  return v_body || jsonb_build_object('shop', v_shop);
end;
$$;
revoke all on function public.get_public_document(text) from public;
grant execute on function public.get_public_document(text) to anon, authenticated;

-- ── Désactiver le lien : nouveau jeton ───────────────────────────
create or replace function public.rotate_public_link(p_type text, p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_token text;
begin
  if v_uid is null then
    raise exception 'Connecte-toi pour désactiver un lien.' using errcode = '42501';
  end if;
  if p_type = 'receipt' then
    update public.sales set public_token = private.new_public_token()
     where id = p_id and account_id = v_uid returning public_token into v_token;
  elsif p_type in ('quote', 'invoice') then
    update public.documents set public_token = private.new_public_token()
     where id = p_id and account_id = v_uid and kind = p_type returning public_token into v_token;
  else
    raise exception 'Type de document inconnu.' using errcode = '22023';
  end if;
  if v_token is null then
    raise exception 'Document introuvable.' using errcode = 'P0002';
  end if;
  return v_token;
end;
$$;
revoke all on function public.rotate_public_link(text, uuid) from public, anon;
grant execute on function public.rotate_public_link(text, uuid) to authenticated;
