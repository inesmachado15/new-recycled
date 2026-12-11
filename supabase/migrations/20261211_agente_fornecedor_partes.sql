-- Leitura do fornecedor dividida em partes (domingo consumíveis/impressoras, quarta papelaria).
alter table public.supplier_runs add column if not exists parte text;
