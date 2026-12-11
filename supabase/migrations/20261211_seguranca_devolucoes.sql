-- As políticas antigas abaixo deixavam QUALQUER utilizador com sessão ver e alterar
-- todos os pedidos de devolução (using true). O acesso de admin continua garantido
-- pelas políticas "Admin pode ver/atualizar pedidos de devolução" (is_admin()) e
-- o cliente continua a ver/editar só os seus.
drop policy if exists "Admins can view all return requests" on public.return_requests;
drop policy if exists "Admins can update all return requests" on public.return_requests;
