create table items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, category text not null, path text not null,
  created_at timestamptz not null default now());
create table outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, item_ids uuid[] not null,
  created_at timestamptz not null default now());
alter table items enable row level security;
alter table outfits enable row level security;
create policy own_items on items for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_outfits on outfits for all using (user_id = auth.uid()) with check (user_id = auth.uid());
insert into storage.buckets (id, name, public) values ('clothes', 'clothes', false);
create policy own_files on storage.objects for all to authenticated
  using (bucket_id = 'clothes' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'clothes' and (storage.foldername(name))[1] = auth.uid()::text);
