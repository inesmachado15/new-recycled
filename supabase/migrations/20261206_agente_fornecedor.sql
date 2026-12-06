-- Agente do fornecedor (Muchocartucho)
-- Só acrescenta colunas e tabelas; não altera dados existentes.

-- Último estado visto no fornecedor (escrito pelo agente, nunca mexe em price/active)
alter table public.products
  add column if not exists supplier_in_stock boolean,
  add column if not exists supplier_image_url text,
  add column if not exists supplier_checked_at timestamptz;

-- Cada execução semanal do agente
create table if not exists public.supplier_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'a_correr',        -- a_correr | concluida | incompleta | erro
  pages_read integer not null default 0,
  supplier_products_seen integer not null default 0,
  store_products_matched integer not null default 0,
  changes_created integer not null default 0,
  notes text
);

-- Propostas de alteração que a Inês aprova ou rejeita no admin
create table if not exists public.supplier_changes (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.supplier_runs(id) on delete set null,
  product_id uuid not null references public.products(id) on delete cascade,
  kind text not null check (kind in ('preco', 'sem_stock', 'com_stock', 'imagem', 'descricao', 'desaparecido')),
  old_cost numeric,
  new_cost numeric,
  old_pvpr numeric,
  new_pvpr numeric,
  old_price numeric,
  suggested_price numeric,
  old_value text,
  new_value text,
  status text not null default 'pendente' check (status in ('pendente', 'aprovada', 'rejeitada', 'substituida')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text
);

create index if not exists supplier_changes_pendentes_idx
  on public.supplier_changes (status, kind) where status = 'pendente';
create index if not exists supplier_changes_produto_idx
  on public.supplier_changes (product_id, kind, status);

alter table public.supplier_runs enable row level security;
alter table public.supplier_changes enable row level security;

-- Só administradores (is_admin() já existe na base de dados)
drop policy if exists "Admin vê execuções do agente" on public.supplier_runs;
create policy "Admin vê execuções do agente" on public.supplier_runs
  for select using (is_admin());

drop policy if exists "Admin vê propostas" on public.supplier_changes;
create policy "Admin vê propostas" on public.supplier_changes
  for select using (is_admin());

drop policy if exists "Admin decide propostas" on public.supplier_changes;
create policy "Admin decide propostas" on public.supplier_changes
  for update using (is_admin()) with check (is_admin());
