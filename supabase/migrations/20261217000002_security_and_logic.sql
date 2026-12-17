-- QARZDOR — tenancy helpers, plan limits, views, RPCs, audit triggers and RLS.

-- ===========================================================================
-- Tenancy helpers (security definer so they can be used inside RLS policies
-- without recursive policy evaluation)
-- ===========================================================================
create or replace function public.current_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select company_id from public.company_members where user_id = auth.uid()
$$;

create or replace function public.current_member_role()
returns public.member_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.company_members where user_id = auth.uid()
$$;

create or replace function public.is_company_member(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.company_members
    where user_id = auth.uid() and company_id = p_company_id
  )
$$;

create or replace function public.has_company_role(p_company_id uuid, p_roles public.member_role[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.company_members
    where user_id = auth.uid() and company_id = p_company_id and role = any (p_roles)
  )
$$;

create or replace function public.company_today(p_company_id uuid)
returns date
language sql
stable
security definer
set search_path = public
as $$
  select (now() at time zone coalesce(
    (select timezone from public.companies where id = p_company_id), 'Asia/Tashkent'))::date
$$;

-- ===========================================================================
-- Plans and subscription state
-- ===========================================================================
create or replace function public.plan_limits(p_plan public.plan_code)
returns table (
  max_customers int,      -- null = unlimited
  max_members int,        -- including the owner
  telegram boolean,
  advanced_reports boolean,
  import_export boolean
)
language sql
immutable
as $$
  select t.max_customers, t.max_members, t.telegram, t.advanced_reports, t.import_export from (values
    ('start'::public.plan_code,    100,  1,  false, false, false),
    ('business'::public.plan_code, null, 4,  true,  true,  true),
    ('pro'::public.plan_code,      null, 11, true,  true,  true)
  ) as t(plan, max_customers, max_members, telegram, advanced_reports, import_export)
  where t.plan = p_plan
$$;

-- Effective subscription status: a period that has ended is treated as expired
-- even before any background job flips the stored status.
create or replace function public.effective_subscription(p_company_id uuid)
returns table (plan public.plan_code, status public.subscription_status, current_period_end timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select s.plan,
         case
           when s.status in ('trialing', 'active', 'past_due') and s.current_period_end < now()
             then 'expired'::public.subscription_status
           else s.status
         end,
         s.current_period_end
  from public.subscriptions s
  where s.company_id = p_company_id
$$;

-- Writes are allowed only while the subscription is trialing/active
-- (past_due gets the remaining paid period as grace).
create or replace function public.company_is_writable(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select status in ('trialing', 'active', 'past_due') from public.effective_subscription(p_company_id)),
    false)
$$;

create or replace function public.company_feature(p_company_id uuid, p_feature text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case p_feature
      when 'telegram' then l.telegram
      when 'advanced_reports' then l.advanced_reports
      when 'import_export' then l.import_export
      else false
    end
    from public.effective_subscription(p_company_id) e
    cross join lateral public.plan_limits(e.plan) l
    where e.status in ('trialing', 'active', 'past_due')
  ), false)
$$;

-- ===========================================================================
-- Derived balances (security_invoker => RLS of the caller applies)
-- ===========================================================================
create or replace view public.debt_balances
with (security_invoker = true)
as
with paid as (
  select debt_id, sum(amount)::bigint as paid_amount, max(paid_at) as last_paid_at
  from public.payments
  where voided_at is null
  group by debt_id
)
select
  d.id,
  d.company_id,
  d.customer_id,
  c.full_name as customer_name,
  c.phone as customer_phone,
  d.title,
  d.description,
  d.original_amount,
  coalesce(p.paid_amount, 0)::bigint as paid_amount,
  case when d.cancelled_at is null then d.original_amount - coalesce(p.paid_amount, 0) else 0 end::bigint
    as remaining_amount,
  d.issued_on,
  d.due_date,
  d.cancelled_at,
  d.cancel_reason,
  p.last_paid_at,
  d.created_by,
  d.created_at,
  d.updated_at,
  case
    when d.cancelled_at is not null then 'cancelled'
    when d.original_amount - coalesce(p.paid_amount, 0) <= 0 then 'paid'
    when d.due_date is not null and d.due_date < public.company_today(d.company_id) then 'overdue'
    when coalesce(p.paid_amount, 0) > 0 then 'partially_paid'
    else 'unpaid'
  end as status,
  case
    when d.cancelled_at is null
      and d.original_amount - coalesce(p.paid_amount, 0) > 0
      and d.due_date is not null
      and d.due_date < public.company_today(d.company_id)
    then public.company_today(d.company_id) - d.due_date
    else 0
  end as days_overdue
from public.debts d
join public.customers c on c.id = d.customer_id
left join paid p on p.debt_id = d.id;

create or replace view public.customer_balances
with (security_invoker = true)
as
select
  c.id,
  c.company_id,
  c.full_name,
  c.phone,
  c.phone_normalized,
  c.business_name,
  c.address,
  c.notes,
  c.archived_at,
  c.created_at,
  c.updated_at,
  coalesce(sum(b.original_amount) filter (where b.status <> 'cancelled'), 0)::bigint as total_debt,
  coalesce(sum(b.paid_amount) filter (where b.status <> 'cancelled'), 0)::bigint as total_paid,
  coalesce(sum(b.remaining_amount), 0)::bigint as remaining_amount,
  coalesce(sum(b.remaining_amount) filter (where b.status = 'overdue'), 0)::bigint as overdue_amount,
  count(b.id) filter (where b.remaining_amount > 0)::int as active_debts
from public.customers c
left join public.debt_balances b on b.customer_id = c.id
group by c.id;

-- ===========================================================================
-- Audit trail
-- ===========================================================================
create or replace function public.log_activity(
  p_company_id uuid, p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.activity_logs (company_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_company_id, auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb))
$$;
revoke execute on function public.log_activity(uuid, text, text, uuid, jsonb) from public;

create or replace function public.audit_customer_debt()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text;
  v_meta jsonb := '{}'::jsonb;
begin
  if tg_table_name = 'customers' then
    if tg_op = 'INSERT' then
      v_action := 'customer.created';
      v_meta := jsonb_build_object('full_name', new.full_name);
    elsif old.archived_at is null and new.archived_at is not null then
      v_action := 'customer.archived';
      v_meta := jsonb_build_object('full_name', new.full_name);
    elsif old.archived_at is not null and new.archived_at is null then
      v_action := 'customer.restored';
      v_meta := jsonb_build_object('full_name', new.full_name);
    else
      v_action := 'customer.updated';
      v_meta := jsonb_build_object('full_name', new.full_name);
    end if;
    perform public.log_activity(new.company_id, v_action, 'customer', new.id, v_meta);
  else
    if tg_op = 'INSERT' then
      v_action := 'debt.created';
      v_meta := jsonb_build_object('title', new.title, 'amount', new.original_amount, 'customer_id', new.customer_id);
    elsif old.cancelled_at is null and new.cancelled_at is not null then
      v_action := 'debt.cancelled';
      v_meta := jsonb_build_object('title', new.title, 'reason', new.cancel_reason, 'customer_id', new.customer_id);
    else
      v_action := 'debt.updated';
      v_meta := jsonb_build_object(
        'title', new.title, 'customer_id', new.customer_id,
        'old_due_date', old.due_date, 'new_due_date', new.due_date);
    end if;
    perform public.log_activity(new.company_id, v_action, 'debt', new.id, v_meta);
  end if;
  return new;
end;
$$;

create trigger customers_audit after insert or update on public.customers
  for each row execute function public.audit_customer_debt();
create trigger debts_audit after insert or update on public.debts
  for each row execute function public.audit_customer_debt();

-- Customer-delete audit (rows with financial records cannot be deleted: FK restrict).
create or replace function public.audit_customer_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.log_activity(old.company_id, 'customer.deleted', 'customer', old.id,
    jsonb_build_object('full_name', old.full_name));
  return old;
end;
$$;
create trigger customers_audit_delete after delete on public.customers
  for each row execute function public.audit_customer_delete();

-- ===========================================================================
-- Plan enforcement: customer limit
-- ===========================================================================
create or replace function public.enforce_customer_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit int;
  v_count int;
begin
  if tg_op = 'UPDATE' and not (old.archived_at is not null and new.archived_at is null) then
    return new;
  end if;

  select l.max_customers into v_limit
  from public.effective_subscription(new.company_id) e
  cross join lateral public.plan_limits(e.plan) l;

  if v_limit is null then
    return new;
  end if;

  -- serialize concurrent inserts for the same company
  perform pg_advisory_xact_lock(hashtext('customer_limit:' || new.company_id::text));

  select count(*) into v_count
  from public.customers
  where company_id = new.company_id and archived_at is null and id <> new.id;

  if v_count >= v_limit then
    raise exception 'PLAN_LIMIT_CUSTOMERS' using errcode = 'P0001',
      detail = format('Limit: %s', v_limit);
  end if;
  return new;
end;
$$;

create trigger customers_limit before insert or update of archived_at on public.customers
  for each row execute function public.enforce_customer_limit();

-- Immutable financial fields on debts (defence in depth on top of column grants)
create or replace function public.protect_debt_fields()
returns trigger
language plpgsql
as $$
begin
  if new.original_amount <> old.original_amount
     or new.customer_id <> old.customer_id
     or new.company_id <> old.company_id
     or new.created_by is distinct from old.created_by then
    raise exception 'DEBT_IMMUTABLE_FIELDS' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger debts_protect before update on public.debts
  for each row execute function public.protect_debt_fields();

-- ===========================================================================
-- RPC: onboarding
-- ===========================================================================
create or replace function public.create_company(
  p_name text,
  p_owner_name text,
  p_phone text,
  p_business_type text,
  p_language text default 'uz',
  p_timezone text default 'Asia/Tashkent')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_company_id uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.company_members where user_id = v_uid) then
    raise exception 'ALREADY_MEMBER' using errcode = 'P0001';
  end if;
  if not exists (select 1 from pg_timezone_names where name = p_timezone) then
    raise exception 'INVALID_TIMEZONE' using errcode = 'P0001';
  end if;

  insert into public.companies (name, owner_name, phone, business_type, language, timezone, created_by)
  values (trim(p_name), trim(p_owner_name), trim(p_phone), p_business_type, p_language, p_timezone, v_uid)
  returning id into v_company_id;

  insert into public.company_members (company_id, user_id, role)
  values (v_company_id, v_uid, 'owner');

  insert into public.subscriptions (company_id, plan, status, current_period_start, current_period_end, provider)
  values (v_company_id, 'business', 'trialing', now(), now() + interval '14 days', 'manual');

  insert into public.subscription_events (company_id, event_type, plan, created_by, note)
  values (v_company_id, 'trial_started', 'business', v_uid, '14 kunlik sinov muddati');

  update public.profiles
  set full_name = trim(p_owner_name), phone = trim(p_phone), preferred_language = p_language
  where id = v_uid;

  perform public.log_activity(v_company_id, 'company.created', 'company', v_company_id,
    jsonb_build_object('name', p_name));
  return v_company_id;
end;
$$;

-- ===========================================================================
-- RPC: payments (the only way to write payments)
-- ===========================================================================
create or replace function public.record_payment(
  p_debt_id uuid,
  p_amount bigint,
  p_method public.payment_method,
  p_note text,
  p_paid_at timestamptz,
  p_idempotency_key uuid)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_company_id uuid := public.current_company_id();
  v_debt public.debts;
  v_paid bigint;
  v_existing public.payments;
  v_payment public.payments;
begin
  if v_uid is null or v_company_id is null then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  if p_idempotency_key is null then
    raise exception 'IDEMPOTENCY_KEY_REQUIRED' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;
  if p_paid_at is not null and p_paid_at > now() + interval '5 minutes' then
    raise exception 'PAYMENT_IN_FUTURE' using errcode = 'P0001';
  end if;

  -- Replay of an already-processed request returns the original payment.
  select * into v_existing from public.payments
  where company_id = v_company_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.debt_id <> p_debt_id or v_existing.amount <> p_amount then
      raise exception 'IDEMPOTENCY_CONFLICT' using errcode = 'P0001';
    end if;
    return v_existing;
  end if;

  if not public.company_is_writable(v_company_id) then
    raise exception 'SUBSCRIPTION_INACTIVE' using errcode = 'P0001';
  end if;

  -- Lock the debt row: concurrent payments on one debt are serialized.
  select * into v_debt from public.debts
  where id = p_debt_id and company_id = v_company_id
  for update;
  if not found then
    raise exception 'DEBT_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_debt.cancelled_at is not null then
    raise exception 'DEBT_CANCELLED' using errcode = 'P0001';
  end if;

  select coalesce(sum(amount), 0) into v_paid
  from public.payments where debt_id = v_debt.id and voided_at is null;

  if p_amount > v_debt.original_amount - v_paid then
    raise exception 'OVERPAYMENT' using errcode = 'P0001',
      detail = format('Remaining: %s', v_debt.original_amount - v_paid);
  end if;

  begin
    insert into public.payments (
      company_id, debt_id, customer_id, amount, payment_method, note,
      received_by, paid_at, idempotency_key)
    values (
      v_company_id, v_debt.id, v_debt.customer_id, p_amount, p_method, nullif(trim(p_note), ''),
      v_uid, coalesce(p_paid_at, now()), p_idempotency_key)
    returning * into v_payment;
  exception when unique_violation then
    -- Concurrent duplicate submission: return the winner.
    select * into v_payment from public.payments
    where company_id = v_company_id and idempotency_key = p_idempotency_key;
    return v_payment;
  end;

  perform public.log_activity(v_company_id, 'payment.recorded', 'payment', v_payment.id,
    jsonb_build_object(
      'debt_id', v_debt.id, 'customer_id', v_debt.customer_id, 'amount', p_amount,
      'method', p_method, 'remaining_after', v_debt.original_amount - v_paid - p_amount));

  return v_payment;
end;
$$;

create or replace function public.void_payment(p_payment_id uuid, p_reason text)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid := public.current_company_id();
  v_payment public.payments;
begin
  if v_company_id is null or not public.has_company_role(v_company_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'REASON_REQUIRED' using errcode = 'P0001';
  end if;
  if not public.company_is_writable(v_company_id) then
    raise exception 'SUBSCRIPTION_INACTIVE' using errcode = 'P0001';
  end if;

  update public.payments
  set voided_at = now(), voided_by = auth.uid(), void_reason = trim(p_reason)
  where id = p_payment_id and company_id = v_company_id and voided_at is null
  returning * into v_payment;
  if not found then
    raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0001';
  end if;

  perform public.log_activity(v_company_id, 'payment.voided', 'payment', v_payment.id,
    jsonb_build_object('amount', v_payment.amount, 'debt_id', v_payment.debt_id,
      'customer_id', v_payment.customer_id, 'reason', trim(p_reason)));
  return v_payment;
end;
$$;

create or replace function public.cancel_debt(p_debt_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid := public.current_company_id();
begin
  if v_company_id is null or not public.has_company_role(v_company_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'REASON_REQUIRED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.payments where debt_id = p_debt_id and voided_at is null) then
    raise exception 'DEBT_HAS_PAYMENTS' using errcode = 'P0001';
  end if;
  update public.debts
  set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
  where id = p_debt_id and company_id = v_company_id and cancelled_at is null;
  if not found then
    raise exception 'DEBT_NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;

-- ===========================================================================
-- RPC: analytics (security invoker: RLS applies)
-- ===========================================================================
create or replace function public.dashboard_metrics()
returns jsonb
language sql
stable
set search_path = public
as $$
  with cid as (select public.current_company_id() as id),
  today as (select public.company_today((select id from cid)) as d,
                   coalesce((select timezone from public.companies where id = (select id from cid)), 'Asia/Tashkent') as tz)
  select jsonb_build_object(
    'total_outstanding', coalesce((select sum(remaining_amount) from public.debt_balances
                                    where company_id = (select id from cid)), 0),
    'overdue', coalesce((select sum(remaining_amount) from public.debt_balances
                          where company_id = (select id from cid) and status = 'overdue'), 0),
    'overdue_count', (select count(*) from public.debt_balances
                       where company_id = (select id from cid) and status = 'overdue'),
    'customers_with_debt', (select count(distinct customer_id) from public.debt_balances
                             where company_id = (select id from cid) and remaining_amount > 0),
    'paid_today', coalesce((select sum(amount) from public.payments
                             where company_id = (select id from cid) and voided_at is null
                               and (paid_at at time zone (select tz from today))::date = (select d from today)), 0),
    'paid_this_month', coalesce((select sum(amount) from public.payments
                             where company_id = (select id from cid) and voided_at is null
                               and date_trunc('month', paid_at at time zone (select tz from today))
                                   = date_trunc('month', (select d from today)::timestamp)), 0)
  )
$$;

create or replace function public.monthly_series(p_months int default 6)
returns table (month date, debts_total bigint, payments_total bigint)
language sql
stable
set search_path = public
as $$
  with cid as (select public.current_company_id() as id),
  tz as (select coalesce((select timezone from public.companies where id = (select id from cid)), 'Asia/Tashkent') as name),
  months as (
    select (date_trunc('month', public.company_today((select id from cid))::timestamp)
            - make_interval(months => g))::date as month
    from generate_series(0, greatest(least(p_months, 24), 1) - 1) g
  )
  select m.month,
    coalesce((select sum(d.original_amount) from public.debts d
               where d.company_id = (select id from cid) and d.cancelled_at is null
                 and date_trunc('month', d.issued_on::timestamp)::date = m.month), 0)::bigint,
    coalesce((select sum(p.amount) from public.payments p
               where p.company_id = (select id from cid) and p.voided_at is null
                 and date_trunc('month', p.paid_at at time zone (select name from tz))::date = m.month), 0)::bigint
  from months m
  order by m.month
$$;

create or replace function public.aging_report()
returns table (bucket text, debts_count bigint, amount bigint)
language sql
stable
set search_path = public
as $$
  with b as (
    select case
             when days_overdue between 1 and 7 then '1-7'
             when days_overdue between 8 and 30 then '8-30'
             when days_overdue between 31 and 60 then '31-60'
             else '60+'
           end as bucket,
           remaining_amount
    from public.debt_balances
    where company_id = public.current_company_id() and status = 'overdue'
  ),
  buckets(bucket, ord) as (values ('1-7', 1), ('8-30', 2), ('31-60', 3), ('60+', 4))
  select k.bucket, count(b.bucket), coalesce(sum(b.remaining_amount), 0)::bigint
  from buckets k left join b on b.bucket = k.bucket
  group by k.bucket, k.ord
  order by k.ord
$$;

create or replace function public.collections_summary(p_from date, p_to date)
returns table (total bigint, payments_count bigint, cash bigint, bank_transfer bigint, other bigint)
language sql
stable
set search_path = public
as $$
  with tz as (select coalesce((select timezone from public.companies where id = public.current_company_id()), 'Asia/Tashkent') as name)
  select coalesce(sum(amount), 0)::bigint,
         count(*),
         coalesce(sum(amount) filter (where payment_method = 'cash'), 0)::bigint,
         coalesce(sum(amount) filter (where payment_method = 'bank_transfer'), 0)::bigint,
         coalesce(sum(amount) filter (where payment_method = 'other'), 0)::bigint
  from public.payments
  where company_id = public.current_company_id()
    and voided_at is null
    and (paid_at at time zone (select name from tz))::date between p_from and p_to
$$;

-- ===========================================================================
-- RPC: team
-- ===========================================================================
create or replace function public.create_invitation(p_email text, p_role public.member_role)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid := public.current_company_id();
  v_token text;
  v_limit int;
  v_used int;
begin
  if v_company_id is null or not public.has_company_role(v_company_id, array['owner']::public.member_role[]) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  if p_role = 'owner' then
    raise exception 'INVALID_ROLE' using errcode = 'P0001';
  end if;
  if not public.company_is_writable(v_company_id) then
    raise exception 'SUBSCRIPTION_INACTIVE' using errcode = 'P0001';
  end if;

  select l.max_members into v_limit
  from public.effective_subscription(v_company_id) e cross join lateral public.plan_limits(e.plan) l;
  select (select count(*) from public.company_members where company_id = v_company_id)
       + (select count(*) from public.invitations
          where company_id = v_company_id and accepted_at is null and revoked_at is null and expires_at > now())
    into v_used;
  if v_used >= coalesce(v_limit, 1) then
    raise exception 'PLAN_LIMIT_MEMBERS' using errcode = 'P0001';
  end if;

  -- Revoke any previous pending invitation for this email.
  update public.invitations set revoked_at = now()
  where company_id = v_company_id and email = lower(trim(p_email)) and accepted_at is null and revoked_at is null;

  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.invitations (company_id, email, role, token_hash, expires_at, invited_by)
  values (v_company_id, lower(trim(p_email)), p_role,
          encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), now() + interval '7 days', auth.uid());

  perform public.log_activity(v_company_id, 'team.invited', 'invitation', null,
    jsonb_build_object('email', lower(trim(p_email)), 'role', p_role));
  return v_token;
end;
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_inv public.invitations;
  v_limit int;
  v_members int;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.company_members where user_id = v_uid) then
    raise exception 'ALREADY_MEMBER' using errcode = 'P0001';
  end if;
  select lower(email) into v_email from auth.users where id = v_uid;

  select * into v_inv from public.invitations
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  for update;
  if not found or v_inv.accepted_at is not null or v_inv.revoked_at is not null or v_inv.expires_at < now() then
    raise exception 'INVITATION_INVALID' using errcode = 'P0001';
  end if;
  if v_inv.email <> v_email then
    raise exception 'INVITATION_EMAIL_MISMATCH' using errcode = 'P0001';
  end if;

  select l.max_members into v_limit
  from public.effective_subscription(v_inv.company_id) e cross join lateral public.plan_limits(e.plan) l;
  select count(*) into v_members from public.company_members where company_id = v_inv.company_id;
  if v_members >= coalesce(v_limit, 1) then
    raise exception 'PLAN_LIMIT_MEMBERS' using errcode = 'P0001';
  end if;

  insert into public.company_members (company_id, user_id, role) values (v_inv.company_id, v_uid, v_inv.role);
  update public.invitations set accepted_at = now(), accepted_by = v_uid where id = v_inv.id;
  perform public.log_activity(v_inv.company_id, 'team.joined', 'member', v_uid,
    jsonb_build_object('email', v_email, 'role', v_inv.role));
  return v_inv.company_id;
end;
$$;

create or replace function public.remove_member(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid := public.current_company_id();
begin
  if v_company_id is null or not public.has_company_role(v_company_id, array['owner']::public.member_role[]) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'CANNOT_REMOVE_SELF' using errcode = 'P0001';
  end if;
  delete from public.company_members where company_id = v_company_id and user_id = p_user_id and role <> 'owner';
  if not found then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0001';
  end if;
  perform public.log_activity(v_company_id, 'team.removed', 'member', p_user_id, '{}'::jsonb);
end;
$$;

create or replace function public.change_member_role(p_user_id uuid, p_role public.member_role)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid := public.current_company_id();
begin
  if v_company_id is null or not public.has_company_role(v_company_id, array['owner']::public.member_role[]) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  if p_role = 'owner' then
    raise exception 'INVALID_ROLE' using errcode = 'P0001';
  end if;
  update public.company_members set role = p_role
  where company_id = v_company_id and user_id = p_user_id and role <> 'owner';
  if not found then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0001';
  end if;
  perform public.log_activity(v_company_id, 'team.role_changed', 'member', p_user_id,
    jsonb_build_object('role', p_role));
end;
$$;

-- Team list with emails (auth.users is not exposed directly).
create or replace function public.team_members()
returns table (user_id uuid, email text, full_name text, role public.member_role, joined_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select m.user_id, u.email::text, p.full_name, m.role, m.created_at
  from public.company_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  where m.company_id = public.current_company_id()
  order by m.created_at
$$;

-- ===========================================================================
-- RPC: billing
-- ===========================================================================
create or replace function public.request_plan_change(p_plan public.plan_code, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid := public.current_company_id();
begin
  if v_company_id is null or not public.has_company_role(v_company_id, array['owner']::public.member_role[]) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  insert into public.subscription_events (company_id, event_type, plan, created_by, note)
  values (v_company_id, 'plan_change_requested', p_plan, auth.uid(), left(p_note, 500));
  perform public.log_activity(v_company_id, 'billing.plan_change_requested', 'subscription', null,
    jsonb_build_object('plan', p_plan));
end;
$$;

-- Authorized administrative activation (service_role only). Also the entry point
-- future Click/Payme webhook handlers call after verifying a provider event.
create or replace function public.admin_set_subscription(
  p_company_id uuid,
  p_plan public.plan_code,
  p_status public.subscription_status,
  p_period_end timestamptz,
  p_provider text default 'manual',
  p_provider_event_id text default null,
  p_amount bigint default null,
  p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event text;
begin
  insert into public.subscriptions (company_id, plan, status, current_period_start, current_period_end, provider)
  values (p_company_id, p_plan, p_status, now(), p_period_end, p_provider)
  on conflict (company_id) do update
    set plan = excluded.plan, status = excluded.status,
        current_period_start = case when public.subscriptions.status <> excluded.status
                                      or public.subscriptions.plan <> excluded.plan
                                    then now() else public.subscriptions.current_period_start end,
        current_period_end = excluded.current_period_end, provider = excluded.provider;

  v_event := case p_status when 'active' then 'activated' when 'canceled' then 'canceled'
                           when 'expired' then 'expired' else 'plan_changed' end;
  insert into public.subscription_events (company_id, event_type, plan, provider, provider_event_id, amount, note)
  values (p_company_id, v_event, p_plan, p_provider, p_provider_event_id, p_amount, p_note);
end;
$$;

-- Flip stored status of lapsed subscriptions (called by the daily cron job).
create or replace function public.expire_subscriptions()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  with expired as (
    update public.subscriptions set status = 'expired'
    where status in ('trialing', 'active', 'past_due') and current_period_end < now()
    returning company_id, plan
  ), ev as (
    insert into public.subscription_events (company_id, event_type, plan, note)
    select company_id, 'expired', plan, 'Muddati tugadi' from expired
    returning 1
  )
  select count(*) into v_count from ev;
  return v_count;
end;
$$;

-- ===========================================================================
-- RPC: Telegram
-- ===========================================================================
create or replace function public.create_telegram_link(p_customer_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid := public.current_company_id();
  v_token text;
begin
  if v_company_id is null or not public.has_company_role(v_company_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.company_feature(v_company_id, 'telegram') then
    raise exception 'PLAN_FEATURE_TELEGRAM' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.customers where id = p_customer_id and company_id = v_company_id and archived_at is null) then
    raise exception 'CUSTOMER_NOT_FOUND' using errcode = 'P0001';
  end if;

  -- 64 hex chars: fits Telegram's /start payload limit ([A-Za-z0-9_-]{1,64}).
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

  insert into public.telegram_connections (company_id, customer_id, status, link_token_hash, link_token_expires_at)
  values (v_company_id, p_customer_id, 'pending',
          encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), now() + interval '7 days')
  on conflict (customer_id) do update
    set link_token_hash = excluded.link_token_hash,
        link_token_expires_at = excluded.link_token_expires_at,
        -- an already-active link stays active until the customer re-links or opts out
        status = case when public.telegram_connections.status = 'active' then 'active'::public.telegram_status
                      else 'pending'::public.telegram_status end;

  perform public.log_activity(v_company_id, 'telegram.link_created', 'customer', p_customer_id, '{}'::jsonb);
  return v_token;
end;
$$;

-- Called by the webhook (service_role) when a customer presses Start.
create or replace function public.telegram_link_chat(p_token text, p_chat_id bigint, p_username text)
returns table (customer_name text, company_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conn public.telegram_connections;
begin
  update public.telegram_connections
  set chat_id = p_chat_id, telegram_username = left(p_username, 64), status = 'active',
      linked_at = now(), opted_out_at = null, link_token_hash = null, link_token_expires_at = null
  where link_token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
    and link_token_expires_at > now()
  returning * into v_conn;
  if not found then
    return;
  end if;
  insert into public.activity_logs (company_id, actor_id, action, entity_type, entity_id, metadata)
  values (v_conn.company_id, null, 'telegram.linked', 'customer', v_conn.customer_id, '{}'::jsonb);
  return query
    select c.full_name, co.name from public.customers c join public.companies co on co.id = c.company_id
    where c.id = v_conn.customer_id;
end;
$$;

create or replace function public.telegram_opt_out(p_chat_id bigint)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  with u as (
    update public.telegram_connections set status = 'opted_out', opted_out_at = now()
    where chat_id = p_chat_id and status = 'active'
    returning company_id, customer_id
  ), l as (
    insert into public.activity_logs (company_id, actor_id, action, entity_type, entity_id, metadata)
    select company_id, null, 'telegram.opted_out', 'customer', customer_id, '{}'::jsonb from u
    returning 1
  )
  select count(*) into v_count from l;
  return v_count;
end;
$$;

-- Internal: reserve a reminder slot (one per debt, type and company-local day).
create or replace function public._claim_reminder(
  p_company_id uuid, p_debt_id uuid, p_type public.reminder_type, p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_debt record;
  v_conn public.telegram_connections;
  v_company public.companies;
  v_key text;
  v_log public.notification_logs;
begin
  if not public.company_feature(p_company_id, 'telegram') then
    raise exception 'PLAN_FEATURE_TELEGRAM' using errcode = 'P0001';
  end if;

  select b.* into v_debt from public.debt_balances b where b.id = p_debt_id and b.company_id = p_company_id;
  if not found then
    raise exception 'DEBT_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_debt.remaining_amount <= 0 then
    raise exception 'DEBT_SETTLED' using errcode = 'P0001';
  end if;
  if p_type = 'overdue' and v_debt.status <> 'overdue' then
    raise exception 'DEBT_NOT_OVERDUE' using errcode = 'P0001';
  end if;
  if p_type = 'upcoming' and v_debt.status = 'overdue' then
    raise exception 'DEBT_ALREADY_OVERDUE' using errcode = 'P0001';
  end if;

  select * into v_conn from public.telegram_connections where customer_id = v_debt.customer_id;
  if not found or v_conn.status <> 'active' or v_conn.chat_id is null then
    raise exception 'TELEGRAM_NOT_LINKED' using errcode = 'P0001';
  end if;

  select * into v_company from public.companies where id = p_company_id;
  v_key := p_debt_id::text || ':' || p_type::text || ':' || public.company_today(p_company_id)::text;

  insert into public.notification_logs (company_id, customer_id, debt_id, reminder_type, status, dedupe_key, attempts, triggered_by)
  values (p_company_id, v_debt.customer_id, p_debt_id, p_type, 'queued', v_key, 1, p_actor)
  on conflict (dedupe_key) do update
    set status = 'queued', attempts = public.notification_logs.attempts + 1, error = null, triggered_by = p_actor
    where public.notification_logs.status = 'failed' and public.notification_logs.attempts < 5
  returning * into v_log;
  if not found then
    raise exception 'REMINDER_DUPLICATE' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'log_id', v_log.id,
    'chat_id', v_conn.chat_id,
    'customer_name', v_debt.customer_name,
    'business_name', v_company.name,
    'business_phone', v_company.phone,
    'remaining_amount', v_debt.remaining_amount,
    'due_date', v_debt.due_date,
    'title', v_debt.title,
    'type', p_type);
end;
$$;
revoke execute on function public._claim_reminder(uuid, uuid, public.reminder_type, uuid) from public;

-- Called by an authenticated owner/admin (manual "send reminder").
create or replace function public.claim_reminder(p_debt_id uuid, p_type public.reminder_type)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid := public.current_company_id();
begin
  if v_company_id is null or not public.has_company_role(v_company_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  return public._claim_reminder(v_company_id, p_debt_id, p_type, auth.uid());
end;
$$;

-- Called by the cron job (service_role).
create or replace function public.claim_reminder_system(p_company_id uuid, p_debt_id uuid, p_type public.reminder_type)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select public._claim_reminder(p_company_id, p_debt_id, p_type, null)
$$;

create or replace function public.complete_reminder(
  p_log_id uuid, p_status public.notification_status, p_message text, p_error text, p_provider_message_id text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.notification_logs
  set status = p_status, message = p_message, error = left(p_error, 500),
      provider_message_id = p_provider_message_id,
      sent_at = case when p_status = 'sent' then now() else sent_at end
  where id = p_log_id
$$;

-- Candidates for automatic reminders (service_role / cron).
create or replace function public.due_reminder_candidates()
returns table (company_id uuid, debt_id uuid, reminder_type public.reminder_type)
language sql
stable
security definer
set search_path = public
as $$
  select b.company_id, b.id,
         case when b.status = 'overdue' then 'overdue'::public.reminder_type else 'upcoming'::public.reminder_type end
  from public.debt_balances b
  join public.companies co on co.id = b.company_id
  join public.telegram_connections t on t.customer_id = b.customer_id and t.status = 'active'
  where co.auto_reminders
    and public.company_feature(b.company_id, 'telegram')
    and b.remaining_amount > 0
    and (
      (b.status <> 'overdue' and b.due_date = public.company_today(b.company_id) + co.reminder_days_before)
      or (b.status = 'overdue' and (b.days_overdue in (1, 3) or (b.days_overdue >= 7 and b.days_overdue % 7 = 0)))
    )
$$;

-- ===========================================================================
-- Privileges
-- ===========================================================================
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon;

grant usage on schema public to anon, authenticated, service_role;

grant select on public.profiles, public.companies, public.company_members, public.customers,
  public.debts, public.payments, public.telegram_connections, public.notification_logs,
  public.activity_logs, public.subscriptions, public.subscription_events, public.invitations,
  public.debt_balances, public.customer_balances
  to authenticated;

grant update (full_name, phone, preferred_language) on public.profiles to authenticated;
grant update (name, owner_name, phone, business_type, language, timezone, reminder_days_before, auto_reminders)
  on public.companies to authenticated;
grant insert (company_id, full_name, phone, business_name, address, notes, created_by) on public.customers to authenticated;
grant update (full_name, phone, business_name, address, notes, archived_at) on public.customers to authenticated;
grant delete on public.customers to authenticated;
grant insert (company_id, customer_id, title, description, original_amount, issued_on, due_date, created_by)
  on public.debts to authenticated;
grant update (title, description, due_date) on public.debts to authenticated;
-- payments, subscriptions, invitations, telegram_connections, notification_logs, activity_logs:
-- no direct writes; only through the security-definer functions above.

grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;

grant execute on function
  public.current_company_id(), public.current_member_role(), public.is_company_member(uuid),
  public.has_company_role(uuid, public.member_role[]), public.company_today(uuid),
  public.plan_limits(public.plan_code), public.effective_subscription(uuid),
  public.company_is_writable(uuid), public.company_feature(uuid, text),
  public.create_company(text, text, text, text, text, text),
  public.record_payment(uuid, bigint, public.payment_method, text, timestamptz, uuid),
  public.void_payment(uuid, text), public.cancel_debt(uuid, text),
  public.dashboard_metrics(), public.monthly_series(int), public.aging_report(),
  public.collections_summary(date, date),
  public.create_invitation(text, public.member_role), public.accept_invitation(text),
  public.remove_member(uuid), public.change_member_role(uuid, public.member_role), public.team_members(),
  public.request_plan_change(public.plan_code, text),
  public.create_telegram_link(uuid), public.claim_reminder(uuid, public.reminder_type)
  to authenticated;

grant execute on all functions in schema public to service_role;
-- Trigger functions run as table owner; nothing else needs them.

-- ===========================================================================
-- Row Level Security
-- ===========================================================================
alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.customers enable row level security;
alter table public.debts enable row level security;
alter table public.payments enable row level security;
alter table public.telegram_connections enable row level security;
alter table public.notification_logs enable row level security;
alter table public.activity_logs enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_events enable row level security;
alter table public.invitations enable row level security;

-- profiles: self, plus teammates (names in the team list)
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from public.company_members m
    where m.user_id = profiles.id and m.company_id = public.current_company_id()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- companies
create policy companies_select on public.companies for select to authenticated
  using (public.is_company_member(id));
create policy companies_update on public.companies for update to authenticated
  using (public.has_company_role(id, array['owner']::public.member_role[]))
  with check (public.has_company_role(id, array['owner']::public.member_role[]));

-- company_members (writes only via RPC)
create policy members_select on public.company_members for select to authenticated
  using (company_id = public.current_company_id());

-- customers
create policy customers_select on public.customers for select to authenticated
  using (public.is_company_member(company_id));
create policy customers_insert on public.customers for insert to authenticated
  with check (
    company_id = public.current_company_id()
    and public.company_is_writable(company_id)
    and (created_by is null or created_by = auth.uid()));
create policy customers_update on public.customers for update to authenticated
  using (public.has_company_role(company_id, array['owner', 'admin']::public.member_role[]))
  with check (
    public.has_company_role(company_id, array['owner', 'admin']::public.member_role[])
    and public.company_is_writable(company_id));
create policy customers_delete on public.customers for delete to authenticated
  using (public.has_company_role(company_id, array['owner', 'admin']::public.member_role[]));

-- debts
create policy debts_select on public.debts for select to authenticated
  using (public.is_company_member(company_id));
create policy debts_insert on public.debts for insert to authenticated
  with check (
    company_id = public.current_company_id()
    and public.company_is_writable(company_id)
    and created_by = auth.uid());
create policy debts_update on public.debts for update to authenticated
  using (public.has_company_role(company_id, array['owner', 'admin']::public.member_role[]))
  with check (
    public.has_company_role(company_id, array['owner', 'admin']::public.member_role[])
    and public.company_is_writable(company_id));

-- read-only (for clients) tables
create policy payments_select on public.payments for select to authenticated
  using (public.is_company_member(company_id));
create policy telegram_select on public.telegram_connections for select to authenticated
  using (public.is_company_member(company_id));
create policy notification_logs_select on public.notification_logs for select to authenticated
  using (public.is_company_member(company_id));
create policy activity_logs_select on public.activity_logs for select to authenticated
  using (public.is_company_member(company_id));
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (public.is_company_member(company_id));
create policy subscription_events_select on public.subscription_events for select to authenticated
  using (public.has_company_role(company_id, array['owner']::public.member_role[]));
create policy invitations_select on public.invitations for select to authenticated
  using (public.has_company_role(company_id, array['owner', 'admin']::public.member_role[]));
