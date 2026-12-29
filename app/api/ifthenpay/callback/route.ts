import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const key = searchParams.get("key");
    let orderId = searchParams.get("orderId");
    const amount = searchParams.get("amount");

    // Verificar chave anti-phishing
    const antiPhishingKey = process.env.IFTHENPAY_ANTI_PHISHING_KEY;
    if (antiPhishingKey && key !== antiPhishingKey) {
      console.warn("Callback Ifthenpay: chave anti-phishing inválida");
      return new NextResponse("Unauthorized", { status: 401 });
    }

    if (!orderId) {
      return new NextResponse("orderId em falta", { status: 400 });
    }

    // A Ifthenpay pode devolver o código curto (UUID sem hífens, 15 caracteres) enviado na criação do pagamento.
    if (!orderId.includes("-")) {
      const curto = orderId.toLowerCase();
      const { data: pendentes } = await supabaseAdmin
        .from("orders")
        .select("id")
        .neq("payment_status", "Pago")
        .is("ifthenpay_amount", null)
        .order("created_at", { ascending: false })
        .limit(500);
      const encontrada = (pendentes || []).find((o) =>
        String(o.id).replace(/-/g, "").startsWith(curto)
      );
      if (encontrada) orderId = String(encontrada.id);
    }

    // Verificar se a encomenda existe e se o valor bate certo
    const { data: encomenda, error: erroLeitura } = await supabaseAdmin
      .from("orders")
      .select("id, total_amount, status, payment_status, ifthenpay_amount")
      .eq("id", orderId)
      .single();

    if (erroLeitura || !encomenda) {
      console.warn(`Callback Ifthenpay: encomenda não encontrada: ${orderId}`);
      return new NextResponse("Encomenda não encontrada", { status: 404 });
    }

    if (encomenda.payment_status === "Pago" || encomenda.ifthenpay_amount !== null) {
      // Pagamento já foi processado anteriormente — responder OK sem duplicar
      return new NextResponse("OK", { status: 200 });
    }

    if (amount && encomenda.total_amount !== null) {
      const valorRecebido = parseFloat(amount);
      const valorEsperado = Number(encomenda.total_amount);
      if (Math.abs(valorRecebido - valorEsperado) > 0.01) {
        console.error(
          `Callback Ifthenpay: valor incorreto na encomenda ${orderId} — recebido ${valorRecebido}, esperado ${valorEsperado}`
        );
        return new NextResponse("Valor incorreto", { status: 400 });
      }
    }

    // Só regista que a Ifthenpay recebeu o dinheiro. O estado "Pago", o email e a fatura
    // ficam para quando o admin marcar a encomenda como paga.
    const { error } = await supabaseAdmin
      .from("orders")
      .update({
        ifthenpay_amount: amount ? parseFloat(amount) : Number(encomenda.total_amount),
      })
      .eq("id", orderId);

    if (error) {
      console.error("Callback Ifthenpay: erro ao atualizar encomenda", error);
      return new NextResponse("Erro ao atualizar", { status: 500 });
    }

    console.log(`Pagamento recebido na Ifthenpay: encomenda ${orderId} | valor ${amount}`);

    // Ifthenpay espera "OK" em texto plano como resposta de sucesso
    return new NextResponse("OK", { status: 200 });
  } catch (err) {
    console.error("Callback Ifthenpay erro:", err);
    return new NextResponse("Erro interno", { status: 500 });
  }
}
