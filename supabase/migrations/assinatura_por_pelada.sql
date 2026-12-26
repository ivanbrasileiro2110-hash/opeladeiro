-- Assinatura Pro por pelada (RevenueCat): cada "vaga" (slot) é um produto de loja; o dono liga a vaga a uma pelada.
create table if not exists public.pelada_subs (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot int not null check (slot between 1 and 10),
  pelada_id text references public.peladas(id) on delete set null,
  active boolean not null default false,
  period text,
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, slot)
);
create unique index if not exists pelada_subs_pelada_uq on public.pelada_subs(pelada_id) where pelada_id is not null;
alter table public.pelada_subs enable row level security;
drop policy if exists ps_read on public.pelada_subs;
create policy ps_read on public.pelada_subs for select to authenticated using (user_id = (select auth.uid()));

-- assinatura mudou → a pelada recalcula o plano
create or replace function public.op_pelada_subs_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op <> 'DELETE' and new.pelada_id is not null then update peladas set version = version + 1 where id = new.pelada_id; end if;
  if tg_op <> 'INSERT' and old.pelada_id is not null and old.pelada_id is distinct from (case when tg_op='DELETE' then null else new.pelada_id end) then
    update peladas set version = version + 1 where id = old.pelada_id;
  end if;
  return null;
end $$;
drop trigger if exists op_pelada_subs_after on public.pelada_subs;
create trigger op_pelada_subs_after after insert or update or delete on public.pelada_subs for each row execute function public.op_pelada_subs_after();

-- o dono liga uma vaga paga e ativa a uma pelada dele
create or replace function public.attach_pelada_sub(p_slot int, p_pelada text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'auth'; end if;
  if not exists (select 1 from peladas where id = p_pelada and owner = u) then raise exception 'not_owner'; end if;
  if not exists (select 1 from pelada_subs where user_id = u and slot = p_slot and active) then raise exception 'no_active_sub'; end if;
  update pelada_subs set pelada_id = null, updated_at = now() where pelada_id = p_pelada and not (user_id = u and slot = p_slot);
  update pelada_subs set pelada_id = p_pelada, updated_at = now() where user_id = u and slot = p_slot;
end $$;
revoke all on function public.attach_pelada_sub(int, text) from public, anon;
grant execute on function public.attach_pelada_sub(int, text) to authenticated;

-- plano da pelada: Pro se o dono tem Acesso Total OU a pelada tem assinatura ativa
create or replace function public.op_peladas_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare p text; nowner uuid;
begin
  if tg_op = 'INSERT' then
    new.owner := coalesce(auth.uid(), new.owner);
    if new.code is null or new.code = '' then
      new.code := 'OP' || lpad(nextval('pelada_code_seq')::text, 4, '0');
    end if;
  else
    new.code := old.code;
    nowner := try_uuid(new.doc->>'ownerUid');
    if nowner is not null and nowner is distinct from old.owner and (
         auth.uid() = old.owner or is_creator()
         or (nowner = auth.uid() and jsonb_typeof(old.doc->'state'->'transfer') = 'object')) then
      new.owner := nowner;
    else
      new.owner := old.owner;
    end if;
  end if;
  select plan into p from profiles where id = new.owner;
  if coalesce(p, 'free') <> 'pro' and exists (select 1 from pelada_subs s where s.pelada_id = new.id and s.active and (s.expires_at is null or s.expires_at > now())) then
    p := 'pro';
  end if;
  new.doc := jsonb_set(jsonb_set(new.doc, '{code}', to_jsonb(new.code)), '{ownerUid}', to_jsonb(new.owner::text));
  if jsonb_typeof(new.doc->'state'->'pelada') = 'object' then
    new.doc := jsonb_set(new.doc, '{state,pelada,plan}', to_jsonb(coalesce(p, 'free')));
  end if;
  return new;
end $$;
