-- Data de reposição indicada pelo fornecedor ("Mas stock") para produtos esgotados
alter table public.products add column if not exists supplier_restock_date date;
