-- Aplicado no Supabase a 2026-12-11 (migrações limpar_politicas_duplicadas e funcoes_pt_search_path).
-- Remove políticas antigas que repetiam as políticas com is_admin(); fixa search_path das funções *_pt.
drop policy if exists orders_select_own on public.orders;
drop policy if exists orders_admin_select_all on public.orders;
drop policy if exists "Admin pode ver todas as encomendas" on public.orders;
drop policy if exists orders_insert_own on public.orders;
drop policy if exists orders_admin_update_all on public.orders;
drop policy if exists order_items_select_own on public.order_items;
drop policy if exists order_items_admin_select_all on public.order_items;
drop policy if exists "Admin pode ver todos os itens de encomenda" on public.order_items;
drop policy if exists order_items_insert_own on public.order_items;
drop policy if exists products_public_select_active on public.products;
drop policy if exists products_admin_select_all on public.products;
drop policy if exists "Admin pode ver todos os produtos" on public.products;
drop policy if exists products_admin_insert on public.products;
drop policy if exists products_admin_update on public.products;
drop policy if exists products_admin_delete on public.products;
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists "Admin pode ver todos os perfis" on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists "Users can view their own return requests" on public.return_requests;
drop policy if exists "Admin pode ver todos os pedidos de devolução" on public.return_requests;
drop policy if exists "Users can create their own return requests" on public.return_requests;

alter function public.corrigir_nome_pt(text) set search_path = public, pg_catalog;
alter function public.corrigir_palavras_pt(text) set search_path = public, pg_catalog;
alter function public.descricao_consumivel_outro_pt(text) set search_path = public, pg_catalog;
alter function public.descricao_consumivel_pt(text) set search_path = public, pg_catalog;
alter function public.descricao_filamento_pt(text) set search_path = public, pg_catalog;
alter function public.descricao_generica_pt(text,text) set search_path = public, pg_catalog;
alter function public.descricao_impressora_pt(text) set search_path = public, pg_catalog;
alter function public.gerar_descricao_pt(text,text) set search_path = public, pg_catalog;
alter function public.limpar_texto_pt(text) set search_path = public, pg_catalog;
alter function public.maiuscula_pt(text) set search_path = public, pg_catalog;
