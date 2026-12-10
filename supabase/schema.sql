-- Run this once in the Supabase SQL editor (Dashboard > SQL Editor > New query)

create extension if not exists vector;

-- One row per clothing item
create table if not exists items (
  id            uuid primary key default gen_random_uuid(),
  image_path    text not null,                       -- path inside the "wardrobe" storage bucket
  category      text not null
                check (category in ('top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory')),
  subcategory   text,                                -- e.g. "oxford shirt", "chinos"
  colors        jsonb not null default '[]'::jsonb,  -- [{ "name": "navy", "hex": "#1f2a44", "neutral": true }]
  pattern       text not null default 'solid',       -- solid, striped, checked, floral, graphic, other
  formality     smallint not null default 2 check (formality between 1 and 5),
  warmth        smallint not null default 2 check (warmth between 1 and 5),
  seasons       text[] not null default '{}',
  style_tags    text[] not null default '{}',        -- e.g. {minimal, streetwear, smart}
  description   text,
  embedding     vector(512),                         -- CLIP image embedding (normalised)
  last_worn_at  timestamptz,
  created_at    timestamptz not null default now()
);

create index if not exists items_category_idx on items (category);

-- Thumbs up / down on suggested outfits
create table if not exists outfit_feedback (
  id          uuid primary key default gen_random_uuid(),
  item_ids    uuid[] not null,
  rating      smallint not null check (rating in (-1, 1)),
  occasion    text,
  created_at  timestamptz not null default now()
);

-- Outfits actually worn
create table if not exists wear_log (
  id        uuid primary key default gen_random_uuid(),
  item_ids  uuid[] not null,
  worn_at   timestamptz not null default now()
);

-- The app talks to Supabase only from the server with the service role key,
-- so lock the tables down for the public (anon) key.
alter table items enable row level security;
alter table outfit_feedback enable row level security;
alter table wear_log enable row level security;

-- Private bucket for the photos (served to the app through short lived signed URLs)
insert into storage.buckets (id, name, public)
values ('wardrobe', 'wardrobe', false)
on conflict (id) do nothing;

-- Newer Supabase projects don't grant API roles access to new tables automatically.
-- The app uses the service role key, so give that role access (anon/authenticated get none).
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
