// A página /produtos lê os filtros do endereço (?marca=…&categoria=…).
// Gerada a cada pedido (e não como página estática) para o router do Next
// não reutilizar o endereço do primeiro carregamento ao mudar de filtro/página.
export const dynamic = "force-dynamic";

export default function ProdutosLayout({ children }: { children: React.ReactNode }) {
  return children;
}
