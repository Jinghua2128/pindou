create table public.physical_orders (
  id text primary key check (id ~ '^[a-f0-9]{32}$'),
  owner_hash text not null,
  request_hash text not null,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','paid','failed','expired')),
  test_mode boolean not null,
  snapshot jsonb not null,
  quote jsonb not null,
  checkout_params jsonb not null,
  stripe_session_id text unique,
  checkout_url text,
  paid_at timestamptz,
  delivery jsonb,
  email text
);
create table public.physical_order_events (
  event_id text primary key,
  order_id text not null references public.physical_orders(id),
  received_at timestamptz not null default now()
);
alter table public.physical_orders enable row level security;
alter table public.physical_order_events enable row level security;
revoke all on public.physical_orders, public.physical_order_events from public, anon, authenticated;
grant all on public.physical_orders, public.physical_order_events to service_role;

create function public.attach_physical_checkout(p_id text, p_session text, p_url text)
returns void language plpgsql set search_path = '' as $$
declare current_session text;
begin
  select stripe_session_id into current_session from public.physical_orders where id=p_id for update;
  if not found then raise exception 'Unknown order'; end if;
  if current_session is not null and current_session <> p_session then raise exception 'Session mismatch'; end if;
  update public.physical_orders set stripe_session_id=p_session, checkout_url=p_url where id=p_id;
end $$;

create function public.apply_physical_payment(p_id text, p_event text, p_session text, p_status text, p_delivery jsonb, p_email text)
returns void language plpgsql set search_path = '' as $$
declare current_order public.physical_orders;
begin
  select * into current_order from public.physical_orders where id=p_id for update;
  if not found then raise exception 'Unknown order'; end if;
  if current_order.stripe_session_id is not null and current_order.stripe_session_id <> p_session then raise exception 'Session mismatch'; end if;
  insert into public.physical_order_events(event_id,order_id) values(p_event,p_id) on conflict do nothing;
  if not found or current_order.status='paid' then return; end if;
  update public.physical_orders set stripe_session_id=p_session,
    status=case when status='paid' or p_status='pending' then status else p_status end,
    paid_at=case when p_status='paid' then coalesce(paid_at,now()) else paid_at end,
    delivery=case when p_status='paid' then p_delivery else delivery end,
    email=case when p_status='paid' then p_email else email end
  where id=p_id;
end $$;
revoke all on function public.attach_physical_checkout(text,text,text) from public, anon, authenticated;
revoke all on function public.apply_physical_payment(text,text,text,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.attach_physical_checkout(text,text,text) to service_role;
grant execute on function public.apply_physical_payment(text,text,text,text,jsonb,text) to service_role;
