# Agente do fornecedor (Muchocartucho)

Todos os domingos de madrugada, o GitHub corre este agente sozinho. O agente:

1. entra no Muchocartucho com a conta de cliente;
2. lê as páginas de listagem de Tinta/Toner, Impressoras e Papelaria (custo, PVPr, stock e imagem);
3. compara com os produtos da loja (pelo número do produto no `mucho_url`);
4. deixa **propostas** em `/admin/fornecedor` e envia um email com o resumo.

O agente nunca muda preços nem ativa ou desativa produtos. Só o faz quando aprovas.

## Que propostas aparecem

| Tipo | Quando | Se aprovares |
|---|---|---|
| Preços | O custo mudou, ou o PVPr mudou num produto vendido ao PVPr | Atualiza o custo e o preço de venda (podes editar o preço) |
| Esgotados | Esgotou no fornecedor | Desativa o produto |
| Voltaram | Voltou a ter stock depois de ter esgotado | Reativa o produto |
| Desaparecidos | Já não aparece no catálogo (só se a leitura foi completa) | Desativa o produto |
| Imagens | O produto não tem imagem e o fornecedor tem | Usa a imagem do fornecedor |
| Descrições | O produto não tem descrição (até 25 por semana) | Usa o texto, que podes traduzir antes |

### Como é sugerido o preço
Regras atuais da loja (vistas nos produtos a 6/12/2026):
- Papelaria: preço = PVPr do fornecedor.
- Toners, tinteiros e consumíveis: base de custo × 1,30 × 1,23 (30% de margem + IVA). Os mais caros têm margens mais baixas, ajustadas à mão.
- Impressoras: custo × 1,10 × 1,23.

O agente mantém a relação preço/custo que cada produto já tem (assim respeita os ajustes manuais) e segue o PVPr quando o produto é vendido ao PVPr. Só usa as regras base em produtos sem histórico. Nunca sugere menos do que custo × 1,10.

### Proteções
- Se mais de 40% dos preços mudarem na mesma semana, o agente assume que leu mal (bloqueio do site) e não cria propostas de preço.
- O agente só marca produtos como desaparecidos se leu o catálogo todo, e nunca mais de 5% dos ativos.
- Se o mesmo custo alto aparecer repetido em muitos produtos, esses custos são ignorados.
- Espera 3 a 5 segundos entre páginas. Se o site bloquear, espera 1 minuto. Ao fim de 10 erros seguidos, para.

## Configurar (uma vez)

No GitHub: **Settings → Secrets and variables → Actions → New repository secret**:

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `MUCHO_EMAIL`, `MUCHO_PASSWORD`
- `EMAIL_USER`, `EMAIL_APP_PASSWORD` (Gmail com palavra-passe de aplicação, para o resumo por email)
- `ADMIN_ORDER_EMAIL` (opcional: para onde vai o resumo)

Depois vai a **Actions → Agente do fornecedor → Run workflow**, primeiro com "Modo teste" ligado.

## Correr no computador

```bash
npm install --no-save playwright && npx playwright install chromium
npm run agente:fornecedor:teste   # 2 páginas por categoria, não grava nada
npm run agente:fornecedor         # verificação completa
```

O agente usa as mesmas variáveis do `.env.local`. O modo teste escreve o resultado em `agente-output/propostas.json`.

## Importante
- Desliga o cron antigo (`run_atualizacao_precos.sh`), porque esse aplica os preços sem aprovação.
- A tabela de base de dados está em `supabase/migrations/20261206_agente_fornecedor.sql` (já foi aplicada).
