-- Prototype schema. Run in Supabase SQL Editor.
-- IMPORTANT: review security policies and abuse controls before public launch.

create extension if not exists pgcrypto;

create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  visitor_a text not null,
  visitor_b text,
  status text not null default 'waiting' check (status in ('waiting','matched','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  sender_id text not null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.chat_reports (
  id bigint generated always as identity primary key,
  room_id uuid references public.chat_rooms(id) on delete set null,
  reporter_id text not null,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.chat_rooms enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reports enable row level security;

-- Keep direct table access closed. The client uses RPC functions for matching.
-- For a production launch, move all privileged operations into trusted server-side
-- functions/Edge Functions and add rate limits, moderation, retention and CAPTCHA.
create policy "room participants can read rooms"
on public.chat_rooms for select to anon
using (visitor_a = current_setting('request.jwt.claim.sub', true)
       or visitor_b = current_setting('request.jwt.claim.sub', true));

-- No anonymous direct writes are granted here. Implement hardened server-side
-- RPC/Edge Functions before enabling public traffic.

create or replace function public.join_random_chat(p_visitor_id text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare r public.chat_rooms%rowtype;
begin
  if p_visitor_id is null or length(p_visitor_id) < 10 or length(p_visitor_id) > 80 then
    raise exception 'Invalid visitor';
  end if;
  -- Reuse no previous room; match with the oldest waiting visitor.
  select * into r from public.chat_rooms
    where status = 'waiting' and visitor_a <> p_visitor_id
    order by created_at
    for update skip locked limit 1;
  if found then
    update public.chat_rooms set visitor_b=p_visitor_id,status='matched',updated_at=now()
      where id=r.id returning * into r;
    return json_build_object('room_id',r.id,'matched',true,'partner_id',r.visitor_a);
  end if;
  insert into public.chat_rooms(visitor_a) values (p_visitor_id) returning * into r;
  return json_build_object('room_id',r.id,'matched',false,'partner_id',null);
end; $$;

create or replace function public.check_chat_match(p_room_id uuid, p_visitor_id text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare r public.chat_rooms%rowtype; other_id text;
begin
  select * into r from public.chat_rooms where id=p_room_id;
  if not found or (r.visitor_a <> p_visitor_id and coalesce(r.visitor_b,'') <> p_visitor_id) then
    raise exception 'Room not found';
  end if;
  other_id := case when r.visitor_a=p_visitor_id then r.visitor_b else r.visitor_a end;
  return json_build_object('matched',r.status='matched','partner_id',other_id);
end; $$;

create or replace function public.leave_random_chat(p_room_id uuid, p_visitor_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.chat_rooms set status='closed',updated_at=now()
   where id=p_room_id and (visitor_a=p_visitor_id or visitor_b=p_visitor_id);
end; $$;

-- The three RPC functions are prototypes, not production-hardened.
-- Before public launch: validate caller identity server-side, add rate limits,
-- prevent arbitrary visitor_id spoofing, secure message insert/select policies,
-- expire abandoned waiting rooms, and add moderation/retention controls.
