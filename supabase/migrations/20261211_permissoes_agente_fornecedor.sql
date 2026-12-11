-- Permissões em falta nas tabelas do agente do fornecedor (já aplicado no Supabase a 2026-12-11).
-- O agente (service_role) grava execuções e propostas; a admin (authenticated + RLS is_admin) lê e decide.
grant select, insert, update on public.supplier_runs to service_role;
grant select, insert, update on public.supplier_changes to service_role;
grant select on public.supplier_runs to authenticated;
grant select, update on public.supplier_changes to authenticated;
