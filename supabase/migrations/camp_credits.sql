-- Créditos de campeonato avulso: cada compra (RevenueCat, produto opeladeiro_campeonato_avulso) vira 1 crédito ligado à CONTA.
create table if not exists public.camp_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tx_id text not null,
  product_id text,
  refunded boolean not null default false,
  used_camp text,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists camp_credits_tx_uq on public.camp_credits(tx_id);
create index if not exists camp_credits_user_idx on public.camp_credits(user_id);
alter table public.camp_credits enable row level security;
drop policy if exists cc_read on public.camp_credits;
create policy cc_read on public.camp_credits for select to authenticated using (user_id = (select auth.uid()));

-- quantos créditos livres a conta tem
create or replace function public.camp_credits_free() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from camp_credits where user_id = auth.uid() and not refunded and used_camp is null;
$$;
revoke all on function public.camp_credits_free() from public, anon;
grant execute on function public.camp_credits_free() to authenticated;

-- gasta 1 crédito livre num campeonato; false se não houver
create or replace function public.use_camp_credit(p_camp text) returns boolean
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); cid uuid;
begin
  if u is null then raise exception 'auth'; end if;
  if p_camp is null or length(p_camp) > 64 then raise exception 'bad_camp'; end if;
  select id into cid from camp_credits where user_id = u and not refunded and used_camp is null order by created_at limit 1 for update skip locked;
  if cid is null then return false; end if;
  update camp_credits set used_camp = p_camp, used_at = now() where id = cid;
  return true;
end $$;
revoke all on function public.use_camp_credit(text) from public, anon;
grant execute on function public.use_camp_credit(text) to authenticated;
