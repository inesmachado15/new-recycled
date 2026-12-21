import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { createClient } from "@supabase/supabase-js";
import SearchBar from "@/components/SearchBar";

export const metadata: Metadata = {
  title: "New & Recycled | Toners, tinteiros e material de escritório",
  description:
    "Mais de 9.000 produtos: toners, tinteiros e consumíveis para empresas e particulares. Portes fixos 3,75€ ou grátis em compras iguais ou superiores a 60€. Pagamento por Multibanco ou MB WAY.",
};

const categorias = [
  {
    titulo: "Toners",
    texto: "Originais e compatíveis para todas as marcas.",
    href: "/produtos?categoria=Toners",
    imagem: "/categorias/toners.jpg",
  },
  {
    titulo: "Tinteiros",
    texto: "Para impressoras domésticas e profissionais.",
    href: "/produtos?categoria=Tinteiros",
    imagem: "/categorias/tinteiros.jpg",
  },
  {
    titulo: "Consumíveis",
    texto: "Tambores, kits de manutenção e acessórios.",
    href: "/produtos?categoria=Consumíveis",
    imagem: "/categorias/consumiveis.jpg",
  },
  {
    titulo: "Rolos Térmicos",
    texto: "Rolos para caixas, TPAs e terminais de pagamento.",
    href: "/produtos?categoria=Rolos Térmicos",
    imagem: "/categorias/rolos-termicos.jpg",
  },
  {
    titulo: "Papelaria",
    texto: "Material de escritório, escolar e organização.",
    href: "/produtos?categoria=Papelaria",
    imagem: "/categorias/papelaria.jpg",
  },
  {
    titulo: "Impressoras",
    texto: "Impressoras, destruidoras e equipamento de escritório.",
    href: "/produtos?categoria=Impressoras",
    imagem: "/categorias/equipamento.jpg",
  },
];

const marcas = [
  { nome: "HP", href: "/produtos?marca=HP", logo: "/marcas/hp.png", imgClass: "max-h-7 max-w-[3rem]" },
  { nome: "Canon", href: "/produtos?marca=Canon", logo: "/marcas/canon.png", imgClass: "max-h-9 max-w-[5rem]" },
  { nome: "Brother", href: "/produtos?marca=Brother", logo: "/marcas/brother.webp", imgClass: "max-h-8 max-w-[5.5rem]" },
  { nome: "Epson", href: "/produtos?marca=Epson", logo: "/marcas/epson.png", imgClass: "max-h-6 max-w-[4.5rem]" },
  { nome: "Xerox", href: "/produtos?marca=Xerox", logo: "/marcas/xerox.png", imgClass: "max-h-8 max-w-[4.5rem]" },
  { nome: "Lexmark", href: "/produtos?marca=Lexmark", logo: "/marcas/lexmark.webp", imgClass: "max-h-6 max-w-[5rem]" },
  { nome: "Kyocera", href: "/produtos?marca=Kyocera", logo: "/marcas/kyocera.png", imgClass: "max-h-6 max-w-[5rem]" },
  { nome: "Konica Minolta", href: "/produtos?marca=Konica Minolta", logo: "/marcas/konica.png", imgClass: "max-h-6 max-w-[4.5rem]" },
];

const corMarca = (i: number) =>
  i % 2 === 0
    ? "bg-green-700 text-white hover:bg-green-800"
    : "bg-green-100 text-green-900 hover:bg-green-200";

const vantagens = [
  {
    icone: "lupa",
    titulo: "Compatibilidade garantida",
    texto: "Ajudamos a confirmar a referência certa para a tua impressora.",
  },
  {
    icone: "cartao",
    titulo: "Pagamento fácil",
    texto: "MB WAY e Multibanco. Portes 3,75€ ou grátis em compras iguais ou superiores a 60€.",
  },
  {
    icone: "caixa",
    titulo: "Para empresas e particulares",
    texto: "Escritórios, escolas, negócios e uso doméstico.",
  },
];

function IconeVantagem({ nome }: { nome: string }) {
  const caminhos: Record<string, React.ReactNode> = {
    lupa: (<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>),
    cartao: (<><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h4" /></>),
    caixa: (<><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" /><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" /></>),
  };
  return (
    <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-green-100 text-green-800">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {caminhos[nome]}
      </svg>
    </span>
  );
}

async function getProdutosDestaque() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  const { data } = await supabase
    .from("products")
    .select("slug, name, category, brand, reference, image_url, price, price_text")
    .eq("active", true)
    .in("category", ["Toners", "Tinteiros", "Consumíveis"])
    .not("image_url", "is", null)
    .not("price", "is", null)
    .gt("price", 8)
    .order("name", { ascending: true })
    .limit(16);
  return data || [];
}

export default async function HomePage() {
  const produtosDestaque = await getProdutosDestaque();
  return (
    <main className="min-h-screen text-slate-950">
      <section className="mx-auto max-w-7xl px-6 pb-12 pt-4">

        {/* Hero */}
        <div className="overflow-hidden rounded-[2rem] border border-green-900 bg-green-800 shadow-sm">
          <div className="flex flex-col gap-3 bg-green-800 px-5 py-5 sm:px-8 lg:grid lg:grid-cols-[1fr_200px] lg:items-center lg:gap-6 lg:px-10 lg:py-6">

            {/* Logo — mobile: centrado no topo; desktop: coluna direita */}
            <div className="flex justify-center lg:order-2 lg:justify-center">
              <Image
                src="/logotipo.png"
                alt="New & Recycled"
                width={220}
                height={220}
                className="h-auto w-24 object-contain drop-shadow-lg sm:w-28 lg:w-48"
                priority
              />
            </div>

            {/* Texto + pesquisa — desktop: coluna esquerda */}
            <div className="flex flex-col lg:order-1">
              <p className="text-center text-xs font-bold uppercase tracking-[0.3em] text-green-300 lg:text-left">
                New & Recycled
              </p>
              <h1 className="mt-2 text-center text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl lg:text-left">
                O toner certo. Ao melhor preço.
              </h1>
              <p className="mt-2 text-center text-sm leading-6 text-green-100 lg:text-left">
                Mais de 9.000 produtos para impressoras, escritórios e escolas.{" "}
                Portes fixos 3,75€ ou grátis em compras ≥ 60€.
              </p>
              <SearchBar />
              <div className="mt-3 flex flex-wrap justify-center gap-2 lg:justify-start">
                <Link href="/sobre" className="rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-bold text-slate-700 transition hover:border-green-700 hover:text-green-700">
                  Como encomendar
                </Link>
                <a href="https://wa.me/351968120503" target="_blank" rel="noreferrer" className="rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-bold text-slate-700 transition hover:border-green-700 hover:text-green-700">
                  Pedir ajuda
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Marcas — logo após o hero */}
        <section className="mt-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-slate-500">Marcas</p>
          <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-8">
            {marcas.map((m) => (
              <Link
                key={m.nome}
                href={m.href}
                className="flex h-12 w-20 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-2 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:w-auto"
              >
                <img src={m.logo} alt={m.nome} className={`object-contain mix-blend-multiply ${m.imgClass}`} />
              </Link>
            ))}
          </div>
        </section>

        {/* Categorias — logo após marcas */}
        <section className="mt-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-green-700">Categorias</p>
            <Link href="/produtos" className="text-xs font-bold text-green-700 transition hover:text-green-800">
              Ver tudo →
            </Link>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {categorias.map((cat) => (
              <Link
                key={cat.titulo}
                href={cat.href}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <div className="h-24 overflow-hidden bg-white">
                  <img
                    src={cat.imagem}
                    alt={cat.titulo}
                    className="h-full w-full object-contain transition duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-2">
                  <p className="text-xs font-black text-slate-950">{cat.titulo}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Produtos em destaque */}
        {produtosDestaque.length > 0 && (
          <section className="mt-8">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.25em] text-green-700">Toners e tinteiros</p>
                <h2 className="mt-1 text-xl font-black text-slate-950">Produtos em destaque</h2>
              </div>
              <Link href="/produtos" className="text-xs font-bold text-green-700 transition hover:text-green-800">
                Ver catálogo →
              </Link>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {produtosDestaque.map((p) => (
                <Link
                  key={p.slug}
                  href={`/produtos/${p.slug}`}
                  className="group flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex h-44 items-center justify-center overflow-hidden rounded-t-xl bg-slate-50 p-2">
                    <Image
                      src={p.image_url!}
                      alt={p.name}
                      width={160}
                      height={120}
                      className="max-h-36 w-auto object-contain"
                      unoptimized
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-3">
                    <span className="inline-block w-fit rounded-lg bg-green-100 px-2 py-0.5 text-[10px] font-bold uppercase text-green-700">{p.category}</span>
                    <p className="mt-1.5 text-sm font-black leading-snug text-slate-950 group-hover:text-green-700">{p.name}</p>
                    <p className="mt-auto pt-2 text-base font-black text-green-700">
                      {p.price_text
                        ? p.price_text
                        : p.price
                        ? `${p.price.toFixed(2).replace(".", ",")}€`
                        : "Sob consulta"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
            <div className="mt-6 text-center">
              <Link
                href="/produtos"
                className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-8 py-3 text-sm font-bold text-white transition hover:bg-green-800"
              >
                Ver todos os produtos →
              </Link>
            </div>
          </section>
        )}

        {/* Vantagens */}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {vantagens.map((v) => (
            <article key={v.titulo} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <IconeVantagem nome={v.icone} />
              <p className="mt-2 font-black text-slate-950">{v.titulo}</p>
              <p className="mt-1 text-sm leading-6 text-slate-600">{v.texto}</p>
            </article>
          ))}
        </div>

        {/* Como funciona + Ajuda */}
        <section className="mt-12 grid gap-6 lg:grid-cols-2">
          <article className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-green-700">Como funciona</p>
            <h2 className="mt-4 text-2xl font-black">Encomenda online, pagamento simples</h2>
            <p className="mt-4 leading-7 text-slate-600">
              Adicione produtos ao carrinho, crie conta e finalize a encomenda.
              O pagamento é feito no checkout por Multibanco ou MB WAY.
              Após confirmação, a encomenda é processada automaticamente.
              Portes fixos de 3,75€, grátis em compras iguais ou superiores a 60€.
            </p>
            <Link
              href="/como-encomendar"
              className="mt-6 inline-flex rounded-lg bg-green-700 px-6 py-3 text-sm font-bold text-white transition hover:bg-green-800"
            >
              Ver como encomendar
            </Link>
          </article>

          <article className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-green-700">Precisa de ajuda?</p>
            <h2 className="mt-4 text-2xl font-black">Confirme referências antes de comprar</h2>
            <p className="mt-4 leading-7 text-slate-600">
              Se tiver dúvidas sobre tinteiros, toners ou compatibilidade com a impressora,
              envie-nos a referência do consumível ou o modelo do equipamento antes de encomendar.
              A New & Recycled ajuda a confirmar a compatibilidade.
            </p>
            <Link
              href="/contacto"
              className="mt-6 inline-flex rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-slate-700 transition hover:border-green-700 hover:text-green-700"
            >
              Contactar
            </Link>
          </article>
        </section>

      </section>
    </main>
  );
}
