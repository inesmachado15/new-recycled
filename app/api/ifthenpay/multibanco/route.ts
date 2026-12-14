import { NextRequest, NextResponse } from "next/server";
import { exigirDonoOuAdmin } from "@/lib/autorizacaoApi";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  try {
    const { orderId } = await req.json();
    const autorizacao = await exigirDonoOuAdmin(req, "orders", orderId);
    if (!autorizacao.ok) return autorizacao.resposta;

    // O valor a pagar vem SEMPRE da encomenda na base de dados (calculado pelo Supabase),
    // nunca do browser.
    const { data: encomendaValor } = await supabaseAdmin
      .from("orders").select("total_amount").eq("id", String(orderId || "")).maybeSingle();
    const amount = Number(encomendaValor?.total_amount || 0);

    if (!orderId || !amount) {
      return NextResponse.json({ error: "orderId e amount obrigatórios" }, { status: 400 });
    }

    const mbKey = process.env.IFTHENPAY_MB_KEY;
    if (!mbKey) {
      return NextResponse.json({ error: "IFTHENPAY_MB_KEY não configurado" }, { status: 500 });
    }

    const callbackUrl = `${process.env.NEXT_PUBLIC_SITE_URL}/api/ifthenpay/callback?orderId=${orderId}&key=${encodeURIComponent(process.env.IFTHENPAY_ANTI_PHISHING_KEY || "")}`;

    const shortOrderId = orderId.replace(/-/g, "").slice(0, 15);

    const body = {
      mbKey,
      orderId: shortOrderId,
      amount: Number(amount).toFixed(2),
      description: `Encomenda New & Recycled ${shortOrderId}`,
      notificationUrl: callbackUrl,
      clientCode: "",
      clientName: "",
      clientEmail: "",
      clientUsername: "",
      clientPhone: "",
      expiryDays: 3,
    };

    const res = await fetch("https://api.ifthenpay.com/multibanco/reference/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await res.json();

    if (data.Status !== "0") {
      console.error("Ifthenpay MB erro:", data);
      return NextResponse.json({ error: data.Message || "Erro Ifthenpay" }, { status: 502 });
    }

    // Guardar referência na encomenda
    await supabaseAdmin
      .from("orders")
      .update({
        payment_provider: "multibanco",
        payment_entity: data.Entity,
        payment_reference: data.Reference,
        payment_expiry: data.ExpiryDate,
        payment_status: "Pendente",
      })
      .eq("id", orderId);

    return NextResponse.json({
      entity: data.Entity,
      reference: data.Reference,
      amount: data.Amount,
      expiry: data.ExpiryDate,
    });
  } catch (err) {
    console.error("Ifthenpay MB route erro:", err);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
