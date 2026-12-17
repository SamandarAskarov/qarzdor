-- QARZDOR — core schema
-- Money is stored as BIGINT whole so'm (UZS has no circulating sub-unit),
-- so all arithmetic in SQL and TypeScript is exact integer arithmetic.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('owner', 'admin', 'employee');
create type public.payment_method as enum ('cash', 'bank_transfer', 'other');
create type public.plan_code as enum ('start', 'business', 'pro');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled', 'expired');
create type public.telegram_status as enum ('pending', 'active', 'opted_out');
create type public.reminder_type as enum ('upcoming', 'overdue');
create type public.notification_status as enum ('queued', 'sent', 'failed');

-- ---------------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text check (phone is null or char_length(phone) <= 32),
  preferred_language text not null default 'uz' check (preferred_language in ('uz', 'ru')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- companies / members
-- ---------------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  owner_name text not null check (char_length(owner_name) between 2 and 120),
  phone text not null check (char_length(phone) between 7 and 32),
  business_type text not null default 'other'
    check (business_type in ('wholesale', 'construction', 'auto_parts', 'clothing', 'retail', 'other')),
  language text not null default 'uz' check (language in ('uz', 'ru')),
  timezone text not null default 'Asia/Tashkent' check (char_length(timezone) <= 64),
  currency text not null default 'UZS' check (currency = 'UZS'),
  reminder_days_before int not null default 1 check (reminder_days_before between 0 and 14),
  auto_reminders boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  -- A user belongs to exactly one workspace.
  constraint company_members_user_unique unique (user_id)
);
create index company_members_company_idx on public.company_members (company_id);

-- ---------------------------------------------------------------------------
-- customers
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text check (phone is null or char_length(phone) <= 32),
  phone_normalized text generated always as (regexp_replace(coalesce(phone, ''), '\D', '', 'g')) stored,
  business_name text check (business_name is null or char_length(business_name) <= 120),
  address text check (address is null or char_length(address) <= 255),
  notes text check (notes is null or char_length(notes) <= 2000),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_id_company_unique unique (id, company_id)
);
create trigger customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();
create index customers_company_idx on public.customers (company_id, created_at desc);
create index customers_phone_idx on public.customers (company_id, phone_normalized);
create index customers_name_idx on public.customers (company_id, lower(full_name));
-- No two active customers in one company may share a phone number.
create unique index customers_company_phone_unique
  on public.customers (company_id, phone_normalized)
  where phone_normalized <> '' and archived_at is null;

-- ---------------------------------------------------------------------------
-- debts
-- ---------------------------------------------------------------------------
create table public.debts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  customer_id uuid not null,
  title text not null check (char_length(title) between 2 and 160),
  description text check (description is null or char_length(description) <= 2000),
  original_amount bigint not null check (original_amount > 0 and original_amount <= 1000000000000),
  issued_on date not null default current_date,
  due_date date,
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users (id) on delete set null,
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint debts_customer_fk foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete restrict,
  constraint debts_identity_unique unique (id, company_id, customer_id),
  constraint debts_due_after_issue check (due_date is null or due_date >= issued_on)
);
create trigger debts_updated_at before update on public.debts
  for each row execute function public.set_updated_at();
create index debts_company_idx on public.debts (company_id, created_at desc);
create index debts_customer_idx on public.debts (customer_id);
create index debts_due_date_idx on public.debts (company_id, due_date);

-- ---------------------------------------------------------------------------
-- payments (append-only; corrections are done by voiding, never by editing)
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  debt_id uuid not null,
  customer_id uuid not null,
  amount bigint not null check (amount > 0),
  payment_method public.payment_method not null default 'cash',
  note text check (note is null or char_length(note) <= 500),
  received_by uuid references auth.users (id) on delete set null,
  paid_at timestamptz not null default now(),
  idempotency_key uuid not null,
  voided_at timestamptz,
  voided_by uuid references auth.users (id) on delete set null,
  void_reason text check (void_reason is null or char_length(void_reason) <= 500),
  created_at timestamptz not null default now(),
  constraint payments_debt_fk foreign key (debt_id, company_id, customer_id)
    references public.debts (id, company_id, customer_id) on delete restrict,
  constraint payments_idempotency_unique unique (company_id, idempotency_key)
);
create index payments_company_paid_idx on public.payments (company_id, paid_at desc);
create index payments_debt_idx on public.payments (debt_id);
create index payments_customer_idx on public.payments (customer_id);

-- ---------------------------------------------------------------------------
-- Telegram
-- ---------------------------------------------------------------------------
create table public.telegram_connections (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  customer_id uuid not null,
  status public.telegram_status not null default 'pending',
  chat_id bigint,
  telegram_username text,
  link_token_hash text unique,
  link_token_expires_at timestamptz,
  linked_at timestamptz,
  opted_out_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint telegram_customer_fk foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete cascade,
  constraint telegram_customer_unique unique (customer_id)
);
create trigger telegram_connections_updated_at before update on public.telegram_connections
  for each row execute function public.set_updated_at();
create index telegram_connections_company_idx on public.telegram_connections (company_id);
create index telegram_connections_chat_idx on public.telegram_connections (chat_id);

create table public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  customer_id uuid not null,
  debt_id uuid not null,
  channel text not null default 'telegram' check (channel = 'telegram'),
  reminder_type public.reminder_type not null,
  status public.notification_status not null default 'queued',
  dedupe_key text not null unique,
  message text,
  error text,
  attempts int not null default 0,
  provider_message_id text,
  triggered_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint notification_debt_fk foreign key (debt_id, company_id, customer_id)
    references public.debts (id, company_id, customer_id) on delete cascade
);
create index notification_logs_company_idx on public.notification_logs (company_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------------
create table public.activity_logs (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_logs_company_idx on public.activity_logs (company_id, created_at desc);
create index activity_logs_entity_idx on public.activity_logs (entity_id);

-- ---------------------------------------------------------------------------
-- Billing
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null unique references public.companies (id) on delete cascade,
  plan public.plan_code not null,
  status public.subscription_status not null,
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null,
  provider text not null default 'manual' check (provider in ('manual', 'click', 'payme')),
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

create table public.subscription_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  event_type text not null check (event_type in (
    'trial_started', 'plan_change_requested', 'activated', 'renewed',
    'plan_changed', 'canceled', 'expired', 'payment_received', 'payment_failed')),
  plan public.plan_code,
  amount bigint check (amount is null or amount >= 0),
  provider text not null default 'manual',
  provider_event_id text,
  note text,
  payload jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint subscription_events_provider_event_unique unique (provider, provider_event_id)
);
create index subscription_events_company_idx on public.subscription_events (company_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Team invitations
-- ---------------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) <= 254),
  role public.member_role not null check (role <> 'owner'),
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index invitations_company_idx on public.invitations (company_id);
