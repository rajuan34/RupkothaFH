-- Rupkotha Fashion House — Migration 002: Complete E-commerce Management System
-- Safe and idempotent to run on existing Supabase PostgreSQL databases (Free Plan compatible)
-- Run in: Supabase Dashboard -> SQL Editor -> New query -> Run

-- 1. Extend existing products table (cost, low-stock threshold)
alter table if exists public.products
  add column if not exists cost_price numeric check (cost_price is null or (cost_price >= 0 and cost_price <= 1000000)),
  add column if not exists low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0 and low_stock_threshold <= 10000);

-- 2. Extend existing orders table (notes, actual courier cost, refund, courier status)
alter table if exists public.orders
  add column if not exists internal_notes text,
  add column if not exists courier_cost numeric not null default 0 check (courier_cost >= 0 and courier_cost <= 50000),
  add column if not exists refund_amount numeric not null default 0 check (refund_amount >= 0 and refund_amount <= 5000000),
  add column if not exists courier_consignment_id text,
  add column if not exists courier_status text,
  add column if not exists stock_deducted boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_orders_phone on public.orders(phone);
create index if not exists idx_orders_status on public.orders(order_status);

-- 3. Extend order_tracking with phone verification field (not returned publicly)
alter table if exists public.order_tracking
  add column if not exists customer_phone text;

-- Backfill customer_phone for existing orders
update public.order_tracking ot
set customer_phone = o.phone
from public.orders o
where ot.id = o.id and ot.customer_phone is null;

-- 4. Extend settings table (store details, CMS content, analytics IDs, non-secret integration config)
alter table if exists public.settings
  add column if not exists store_name text default 'Rupkotha Fashion House',
  add column if not exists logo_url text,
  add column if not exists store_address text,
  add column if not exists store_address_bn text,
  add column if not exists currency text default 'BDT',
  add column if not exists timezone text default 'Asia/Dhaka',
  add column if not exists default_courier text,
  add column if not exists extra_delivery_fee numeric not null default 0 check (extra_delivery_fee >= 0),
  add column if not exists order_prefix text default 'RK-',
  add column if not exists ga4_measurement_id text,
  add column if not exists meta_pixel_id text,
  add column if not exists promo_bar_text text,
  add column if not exists promo_bar_text_bn text,
  add column if not exists promo_bar_enabled boolean not null default false,
  add column if not exists privacy_policy text,
  add column if not exists privacy_policy_bn text,
  add column if not exists terms_conditions text,
  add column if not exists terms_conditions_bn text,
  add column if not exists contact_info text,
  add column if not exists contact_info_bn text,
  add column if not exists footer_tagline text,
  add column if not exists footer_tagline_bn text;

-- 5. Categories Management
create table if not exists public.categories (
  id text primary key,
  name text not null,
  name_bn text,
  slug text not null unique,
  image_url text,
  banner_url text,
  description text default '',
  description_bn text,
  display_order integer not null default 0,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. Homepage Banners
create table if not exists public.banners (
  id text primary key,
  title text not null,
  title_bn text,
  subtitle text default '',
  subtitle_bn text,
  image_url text not null,
  link_url text default '/shop',
  cta_label text default 'Explore',
  cta_label_bn text default 'দেখুন',
  display_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 7. Abandoned Checkouts / Incomplete Orders
create table if not exists public.abandoned_checkouts (
  id text primary key,
  customer_name text default '',
  phone text default '',
  district text default '',
  address text default '',
  items jsonb not null default '[]'::jsonb,
  subtotal numeric not null default 0 check (subtotal >= 0),
  progress_step text not null default 'contact',
  status text not null default 'new' check (status in ('new', 'contacted', 'recovered', 'dismissed')),
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_abandoned_status on public.abandoned_checkouts(status);
create index if not exists idx_abandoned_updated on public.abandoned_checkouts(updated_at desc);

-- 8. Expenses & Other Income (Profit & Loss)
create table if not exists public.expenses (
  id text primary key,
  category text not null check (category in ('product_purchase', 'courier', 'packaging', 'marketing', 'other')),
  amount numeric not null check (amount >= 0 and amount <= 100000000),
  description text not null default '',
  expense_date text not null,
  created_by text,
  created_at timestamptz not null default now()
);

create index if not exists idx_expenses_date on public.expenses(expense_date desc);

create table if not exists public.income_entries (
  id text primary key,
  category text not null default 'other' check (category in ('other', 'adjustment', 'wholesale')),
  amount numeric not null check (amount >= 0 and amount <= 100000000),
  description text not null default '',
  entry_date text not null,
  created_by text,
  created_at timestamptz not null default now()
);

-- 9. Search Analytics (Privacy-safe aggregate keyword logs — no user PII)
create table if not exists public.search_logs (
  id text primary key,
  keyword text not null,
  normalized_keyword text not null,
  result_count integer not null default 0 check (result_count >= 0),
  matched_product_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_search_logs_created on public.search_logs(created_at desc);
create index if not exists idx_search_logs_norm on public.search_logs(normalized_keyword);

-- 10. URL Redirect Management
create table if not exists public.redirects (
  id text primary key,
  source_path text not null unique,
  destination_url text not null,
  status_code integer not null default 301 check (status_code in (301, 302)),
  active boolean not null default true,
  hit_count integer not null default 0 check (hit_count >= 0),
  created_at timestamptz not null default now()
);

-- 11. Courier Shipments
create table if not exists public.courier_shipments (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  provider text not null check (provider in ('steadfast', 'redx', 'pathao')),
  consignment_id text,
  tracking_code text,
  status text not null default 'pending',
  cod_amount numeric not null default 0,
  delivery_charge numeric not null default 0,
  response_summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shipments_order on public.courier_shipments(order_id);
create index if not exists idx_shipments_provider on public.courier_shipments(provider);

-- 12. Inventory Movements Ledger
create table if not exists public.inventory_movements (
  id text primary key,
  product_id text not null,
  variant_key text not null,
  delta integer not null,
  previous_qty integer,
  new_qty integer,
  reason text not null,
  order_id text,
  created_by text,
  created_at timestamptz not null default now()
);

create index if not exists idx_inv_movements_prod on public.inventory_movements(product_id);
create index if not exists idx_inv_movements_created on public.inventory_movements(created_at desc);

-- 13. Staff & RBAC Accounts (Server-managed only via service role)
create table if not exists public.staff_users (
  id text primary key,
  username text not null unique,
  display_name text not null,
  email text,
  role text not null check (role in ('super_admin', 'admin', 'moderator')),
  permissions jsonb not null default '[]'::jsonb,
  password_salt text not null,
  password_hash text not null,
  active boolean not null default true,
  token_version integer not null default 1,
  last_login_at timestamptz,
  created_at timestamptz not null default now()
);

-- Enable RLS on all new tables
alter table public.categories enable row level security;
alter table public.banners enable row level security;
alter table public.abandoned_checkouts enable row level security;
alter table public.expenses enable row level security;
alter table public.income_entries enable row level security;
alter table public.search_logs enable row level security;
alter table public.redirects enable row level security;
alter table public.courier_shipments enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.staff_users enable row level security;

-- Public read-only policies for non-sensitive storefront tables
drop policy if exists "Public reads enabled categories" on public.categories;
create policy "Public reads enabled categories"
  on public.categories for select
  using (enabled = true or public.is_rupkotha_admin());

drop policy if exists "Admin manages categories" on public.categories;
create policy "Admin manages categories"
  on public.categories for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

drop policy if exists "Public reads active banners" on public.banners;
create policy "Public reads active banners"
  on public.banners for select
  using (active = true or public.is_rupkotha_admin());

drop policy if exists "Admin manages banners" on public.banners;
create policy "Admin manages banners"
  on public.banners for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

drop policy if exists "Public reads active redirects" on public.redirects;
create policy "Public reads active redirects"
  on public.redirects for select
  using (active = true or public.is_rupkotha_admin());

drop policy if exists "Admin manages redirects" on public.redirects;
create policy "Admin manages redirects"
  on public.redirects for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

-- Strict server-only / admin-only RLS on sensitive tables (no anon read/write)
drop policy if exists "Admin manages abandoned checkouts" on public.abandoned_checkouts;
create policy "Admin manages abandoned checkouts"
  on public.abandoned_checkouts for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

drop policy if exists "Admin manages expenses" on public.expenses;
create policy "Admin manages expenses"
  on public.expenses for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

drop policy if exists "Admin manages income" on public.income_entries;
create policy "Admin manages income"
  on public.income_entries for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

drop policy if exists "Admin manages courier shipments" on public.courier_shipments;
create policy "Admin manages courier shipments"
  on public.courier_shipments for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

drop policy if exists "Admin manages inventory movements" on public.inventory_movements;
create policy "Admin manages inventory movements"
  on public.inventory_movements for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

drop policy if exists "Admin reads search logs" on public.search_logs;
create policy "Admin reads search logs"
  on public.search_logs for select
  using (public.is_rupkotha_admin());

-- Staff users strictly locked to service role (never exposed to client JWTs)
drop policy if exists "No direct client access to staff_users" on public.staff_users;
create policy "No direct client access to staff_users"
  on public.staff_users for all
  using (false)
  with check (false);

-- Secure order tracking RPC requiring BOTH Order ID AND registered phone number
create or replace function public.get_order_tracking_verified(p_order_id text, p_phone text)
returns table (
  id text,
  order_status text,
  payment_status text,
  courier text,
  tracking_number text,
  item_count integer,
  total numeric,
  updated_at timestamptz,
  status_history jsonb
)
language sql
security definer
set search_path = public
as $$
  select
    ot.id,
    ot.order_status,
    ot.payment_status,
    ot.courier,
    ot.tracking_number,
    ot.item_count,
    ot.total,
    ot.updated_at,
    ot.status_history
  from public.order_tracking ot
  left join public.orders o on o.id = ot.id
  where ot.id = upper(trim(coalesce(p_order_id, '')))
    and length(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')) >= 10
    and right(regexp_replace(coalesce(ot.customer_phone, o.phone, ''), '[^0-9]', '', 'g'), 10)
        = right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 10)
  limit 1;
$$;

revoke execute on function public.get_order_tracking(text) from public, anon, authenticated;
grant execute on function public.get_order_tracking_verified(text, text) to anon, authenticated;

-- Atomic inventory deduction function (prevents negative stock & race conditions)
create or replace function public.adjust_variant_stock(
  p_product_id text,
  p_variant_key text,
  p_delta integer,
  p_reason text default 'order',
  p_order_id text default null,
  p_actor text default 'system'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stock jsonb;
  v_current integer;
  v_next integer;
begin
  select variant_stock into v_stock
  from public.products
  where id = p_product_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Product not found');
  end if;

  v_current := coalesce((v_stock ->> p_variant_key)::integer, 0);
  v_next := v_current + p_delta;

  if v_next < 0 then
    v_next := 0;
  end if;

  update public.products
  set variant_stock = jsonb_set(coalesce(variant_stock, '{}'::jsonb), array[p_variant_key], to_jsonb(v_next), true)
  where id = p_product_id;

  insert into public.inventory_movements(id, product_id, variant_key, delta, previous_qty, new_qty, reason, order_id, created_by)
  values (
    'mov-' || extract(epoch from now())::bigint || '-' || substr(md5(random()::text), 1, 6),
    p_product_id,
    p_variant_key,
    p_delta,
    v_current,
    v_next,
    p_reason,
    p_order_id,
    p_actor
  );

  return jsonb_build_object('ok', true, 'previous', v_current, 'next', v_next);
end;
$$;

revoke execute on function public.adjust_variant_stock(text, text, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.adjust_variant_stock(text, text, integer, text, text, text) to service_role;
