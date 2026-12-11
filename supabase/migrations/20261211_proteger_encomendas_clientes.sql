-- Aplicado no Supabase a 2026-12-11.
-- Clientes (sessão authenticated, não admin) não podem escolher estado/pagamento ao criar
-- a encomenda, nem alterá-la depois — exceto pedir devolução de uma encomenda entregue.
create or replace function public.proteger_encomenda_cliente()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_catalog
as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'Aprovada - aguarda pagamento';
    new.payment_status := 'Pendente';
    new.stock_deducted := false;
    new.paid_at := null; new.shipped_at := null; new.delivered_at := null;
    new.tracking_code := null; new.tracking_url := null; new.shipping_carrier := null;
    new.ifthenpay_transaction_id := null;
    new.keyinvoice_doc_type := null; new.keyinvoice_doc_series := null; new.keyinvoice_doc_num := null;
    new.keyinvoice_full_doc_number := null; new.keyinvoice_invoice_issued_at := null;
    new.keyinvoice_invoice_sent_at := null; new.keyinvoice_invoice_issuing_at := null;
    new.approval_email_sent_at := null; new.approval_email_sending_at := null;
    new.preparation_email_sent_at := null; new.preparation_email_sending_at := null;
    new.shipping_email_sent_at := null; new.shipping_email_sending_at := null;
    return new;
  end if;

  if (to_jsonb(new) - 'status') = (to_jsonb(old) - 'status')
     and (new.status is not distinct from old.status
          or (new.status = 'Devolução solicitada' and old.status in ('Entregue', 'Concluído'))) then
    return new;
  end if;

  raise exception 'Não é possível alterar esta encomenda.' using errcode = '42501';
end;
$$;

revoke execute on function public.proteger_encomenda_cliente() from public, anon, authenticated;

drop trigger if exists proteger_encomenda_cliente on public.orders;
create trigger proteger_encomenda_cliente
  before insert or update on public.orders
  for each row execute function public.proteger_encomenda_cliente();
