-- Rupkotha Fashion House — Supabase PostgreSQL Schema & Row-Level Security
-- Safe to run on Supabase Free Plan (SQL Editor -> New query -> Run)

-- 1. Products Catalog
create table if not exists public.products (
  id text primary key,
  name text not null,
  name_bn text,
  description text not null default '',
  description_bn text,
  category text not null check (category in ('women', 'baby')),
  subcategory text not null,
  regular_price numeric not null check (regular_price >= 0 and regular_price <= 1000000),
  discount_price numeric check (discount_price is null or (discount_price >= 0 and discount_price <= 1000000)),
  sku text not null,
  colors jsonb not null default '[]'::jsonb,
  sizes jsonb not null default '[]'::jsonb,
  variant_stock jsonb not null default '{}'::jsonb,
  fabric text not null default '',
  material text not null default '',
  care_instructions text not null default '',
  images jsonb not null default '[]'::jsonb,
  is_featured boolean not null default false,
  is_new_arrival boolean not null default true,
  is_best_seller boolean not null default false,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Discount Coupons
create table if not exists public.coupons (
  id text primary key,
  code text not null unique,
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  discount_value numeric not null check (discount_value > 0 and discount_value <= 100000),
  min_order_value numeric not null default 0 check (min_order_value >= 0 and min_order_value <= 1000000),
  expiry_date text not null,
  usage_limit integer not null default 100 check (usage_limit >= 1 and usage_limit <= 1000000),
  used_count integer not null default 0 check (used_count >= 0 and used_count <= 1000000),
  active boolean not null default true
);

-- 3. Storefront Settings
create table if not exists public.settings (
  id text primary key,
  hero_title text,
  hero_title_bn text,
  hero_subtitle text,
  hero_subtitle_bn text,
  hero_image text,
  about_us text,
  about_us_bn text,
  return_policy text,
  return_policy_bn text,
  delivery_info text,
  delivery_info_bn text,
  free_delivery_threshold numeric not null default 0 check (free_delivery_threshold >= 0),
  dhaka_delivery_fee numeric not null default 160 check (dhaka_delivery_fee >= 0),
  outside_dhaka_delivery_fee numeric not null default 160 check (outside_dhaka_delivery_fee >= 0),
  merchant_phone text,
  support_email text
);

-- 4. Customer Orders (Contains customer PII — protected by RLS)
create table if not exists public.orders (
  id text primary key,
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  phone text not null,
  alt_phone text,
  district text not null,
  upazila text,
  address text not null,
  order_notes text,
  items jsonb not null,
  subtotal numeric not null check (subtotal >= 0 and subtotal <= 5000000),
  delivery_fee numeric not null check (delivery_fee >= 0 and delivery_fee <= 5000),
  discount numeric not null default 0 check (discount >= 0 and discount <= 5000000),
  coupon_code text,
  total numeric not null check (total >= 0 and total <= 5000000),
  payment_method text not null check (payment_method in ('COD', 'bKash', 'Nagad', 'BanglaQR')),
  advance_method text check (advance_method is null or advance_method in ('bKash', 'Nagad', 'BanglaQR')),
  advance_paid numeric check (advance_paid is null or (advance_paid >= 0 and advance_paid <= 5000000)),
  due_on_delivery numeric check (due_on_delivery is null or (due_on_delivery >= 0 and due_on_delivery <= 5000000)),
  non_refundable_advance_accepted boolean,
  payment_trx_id text,
  payment_status text not null default 'Pending' check (payment_status in ('Pending', 'Verified', 'Failed')),
  order_status text not null default 'Order Placed' check (order_status in ('Order Placed', 'Order Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returned')),
  courier text,
  tracking_number text,
  created_at timestamptz not null default now(),
  status_history jsonb not null default '[]'::jsonb
);

create index if not exists idx_orders_user_id on public.orders(user_id);
create index if not exists idx_orders_created_at on public.orders(created_at desc);

-- 5. Public Non-PII Order Tracking Snapshots
create table if not exists public.order_tracking (
  id text primary key,
  order_status text not null check (order_status in ('Order Placed', 'Order Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returned')),
  payment_status text not null check (payment_status in ('Pending', 'Verified', 'Failed')),
  courier text,
  tracking_number text,
  item_count integer not null check (item_count >= 1 and item_count <= 500),
  total numeric not null check (total >= 0 and total <= 5000000),
  updated_at timestamptz not null default now(),
  status_history jsonb not null default '[]'::jsonb
);

-- Enable Row-Level Security on all tables
alter table public.products enable row level security;
alter table public.coupons enable row level security;
alter table public.settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_tracking enable row level security;

-- Helper: Store Admin JWT check (email must match store admin & be verified)
create or replace function public.is_rupkotha_admin()
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(
    auth.role() = 'authenticated'
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'rajuan.r34.gameing@gmail.com'
    and coalesce((auth.jwt() -> 'user_metadata' ->> 'email_verified')::boolean, true),
    false
  );
$$;

-- Products policies
drop policy if exists "Public can read published products" on public.products;
create policy "Public can read published products"
  on public.products for select
  using (published = true or public.is_rupkotha_admin());

drop policy if exists "Admin manages products" on public.products;
create policy "Admin manages products"
  on public.products for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

-- Coupons policies
drop policy if exists "Public can read active coupons" on public.coupons;
create policy "Public can read active coupons"
  on public.coupons for select
  using (active = true or public.is_rupkotha_admin());

drop policy if exists "Admin manages coupons" on public.coupons;
create policy "Admin manages coupons"
  on public.coupons for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

-- Settings policies
drop policy if exists "Public can read storefront settings" on public.settings;
create policy "Public can read storefront settings"
  on public.settings for select
  using (true);

drop policy if exists "Admin manages storefront settings" on public.settings;
create policy "Admin manages storefront settings"
  on public.settings for all
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

-- Orders policies
drop policy if exists "Customers read own orders" on public.orders;
create policy "Customers read own orders"
  on public.orders for select
  using (
    (auth.uid() is not null and user_id = auth.uid())
    or public.is_rupkotha_admin()
  );

drop policy if exists "Customers can place validated orders" on public.orders;
create policy "Customers can place validated orders"
  on public.orders for insert
  with check (
    (user_id is null or (auth.uid() is not null and user_id = auth.uid()))
    and order_status = 'Order Placed'
    and payment_status = 'Pending'
    and length(trim(coalesce(payment_trx_id, ''))) >= 4
    and (
      payment_method <> 'COD'
      or (
        advance_method in ('bKash', 'Nagad', 'BanglaQR')
        and advance_paid = 160
        and non_refundable_advance_accepted = true
      )
    )
  );

drop policy if exists "Admin updates orders" on public.orders;
create policy "Admin updates orders"
  on public.orders for update
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

drop policy if exists "Admin deletes orders" on public.orders;
create policy "Admin deletes orders"
  on public.orders for delete
  using (public.is_rupkotha_admin());

-- Order Tracking policies (no public list scraping; single-order lookup via RPC below)
drop policy if exists "Admin reads tracking" on public.order_tracking;
create policy "Admin reads tracking"
  on public.order_tracking for select
  using (public.is_rupkotha_admin());

drop policy if exists "Customers can create initial tracking snapshot" on public.order_tracking;
create policy "Customers can create initial tracking snapshot"
  on public.order_tracking for insert
  with check (
    order_status = 'Order Placed'
    and payment_status = 'Pending'
  );

drop policy if exists "Admin updates tracking" on public.order_tracking;
create policy "Admin updates tracking"
  on public.order_tracking for update
  using (public.is_rupkotha_admin())
  with check (public.is_rupkotha_admin());

drop policy if exists "Admin deletes tracking" on public.order_tracking;
create policy "Admin deletes tracking"
  on public.order_tracking for delete
  using (public.is_rupkotha_admin());

-- Single-order non-PII tracking lookup RPC (prevents table scraping)
create or replace function public.get_order_tracking(p_order_id text)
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
  where ot.id = upper(trim(coalesce(p_order_id, '')))
  limit 1;
$$;

grant execute on function public.get_order_tracking(text) to anon, authenticated;
