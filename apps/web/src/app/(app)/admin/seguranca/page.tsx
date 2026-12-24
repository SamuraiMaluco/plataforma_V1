import { type Prisma, prisma, type TipoEventoSeguranca } from "@app/db";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { CabecalhoSecao, EstadoVazio } from "@/components/admin";
import { Cartao } from "@/components/ui";
import { ipDaRequisicao } from "@/lib/seguranca";
import { exigirAdmin } from "@/lib/sessao";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Segurança" };

const ROTULO: Record<TipoEventoSeguranca, string> = {
  LOGIN_SUCESSO: "Login",
  LOGIN_FALHA: "Login recusado",
  RATE_LIMIT_LOGIN: "Login bloqueado por excesso",
  RATE_LIMIT: "Limite de tentativas",
  CADASTRO_SUCESSO: "Cadastro",
  RESET_SENHA_SOLICITADO: "Pediu redefinição de senha",
  RESET_SENHA_CONCLUIDO: "Redefiniu a senha",
  RESET_SENHA_FALHOU: "Link de redefinição recusado",
  OAUTH_LOGIN_SUCESSO: "Login pelo Google",
  OAUTH_LOGIN_FALHA: "Login pelo Google recusado",
  OAUTH_VINCULADO: "Conectou o Google",
  OAUTH_DESVINCULADO: "Desconectou o Google",
  SENHA_ALTERADA: "Trocou a senha",
  EMAIL_ALTERADO: "Trocou o e-mail",
  SESSAO_REVOGADA: "Sessão encerrada",
  PAGAMENTO_CONECTADO: "Conectou a conta do Mercado Pago",
  PAGAMENTO_DESCONECTADO: "Desconectou a conta do Mercado Pago",
  PROFESSOR_CONVIDADO: "Convidou um professor",
  PROFESSOR_ACEITOU: "Aceitou o convite de professor",
  PROFESSOR_REVOGADO: "Revogou o acesso de professor",
  PROFESSOR_REATIVADO: "Reativou o acesso de professor",
  SITE_PUBLICADO: "Publicou o site",
  SITE_RESTAURADO: "Restaurou uma versão do site",
  MIDIA_APAGADA: "Apagou uma mídia do site",
};

// Códigos gravados em "detalhe" -> texto.
const DETALHE: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "e-mail ou senha incorretos",
  EMAIL_NOT_VERIFIED: "e-mail ainda não confirmado",
  LOGIN: "login",
  CADASTRO: "cadastro",
  RESET_SENHA: "pedido de redefinição",
  NOVA_SENHA: "link de redefinição",
  REENVIO_CONFIRMACAO: "reenvio da confirmação",
  CONFIRMAR_EMAIL: "confirmação de e-mail",
  OAUTH_LOGIN: "login pelo Google",
  OAUTH_VINCULO: "conectar Google",
  TROCA_SENHA: "troca de senha",
  TROCA_EMAIL: "troca de e-mail",
};

const FILTROS = {
  todos: { rotulo: "Todos", tipos: null },
  falhas: {
    rotulo: "Falhas e bloqueios",
    tipos: ["LOGIN_FALHA", "RATE_LIMIT_LOGIN", "RATE_LIMIT", "RESET_SENHA_FALHOU", "OAUTH_LOGIN_FALHA"],
  },
  conta: {
    rotulo: "Mudanças na conta",
    tipos: [
      "SENHA_ALTERADA",
      "EMAIL_ALTERADO",
      "RESET_SENHA_CONCLUIDO",
      "OAUTH_VINCULADO",
      "OAUTH_DESVINCULADO",
      "SESSAO_REVOGADA",
      "PAGAMENTO_CONECTADO",
      "PAGAMENTO_DESCONECTADO",
      "PROFESSOR_CONVIDADO",
      "PROFESSOR_ACEITOU",
      "PROFESSOR_REVOGADO",
      "PROFESSOR_REATIVADO",
    ],
  },
} satisfies Record<string, { rotulo: string; tipos: TipoEventoSeguranca[] | null }>;
type Filtro = keyof typeof FILTROS;

const quando = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "America/Sao_Paulo",
});

const RUINS = new Set<TipoEventoSeguranca>(FILTROS.falhas.tipos);

export default async function PaginaSeguranca({ searchParams }: PageProps<"/admin/seguranca">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const busca = await searchParams;
  const filtro: Filtro =
    typeof busca.filtro === "string" && busca.filtro in FILTROS ? (busca.filtro as Filtro) : "todos";
  const tipos = FILTROS[filtro].tipos;
  const onde: Prisma.EventoSegurancaWhereInput = tipos ? { tipo: { in: tipos } } : {};
  const desde = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [eventos, ultimas24h, ip] = await Promise.all([
    prisma.eventoSeguranca.findMany({
      where: onde,
      orderBy: { criadoEm: "desc" },
      take: 100,
      select: {
        id: true,
        tipo: true,
        detalhe: true,
        navegador: true,
        chaveIp: true,
        criadoEm: true,
        usuario: { select: { name: true, email: true } },
      },
    }),
    prisma.eventoSeguranca.groupBy({ by: ["tipo"], where: { criadoEm: { gte: desde } }, _count: true }),
    headers().then(ipDaRequisicao),
  ]);
  const conta = (t: TipoEventoSeguranca[]) =>
    ultimas24h.filter((g) => t.includes(g.tipo)).reduce((s, g) => s + g._count, 0);

  const tiles = [
    { rotulo: "Logins", valor: conta(["LOGIN_SUCESSO", "OAUTH_LOGIN_SUCESSO"]) },
    { rotulo: "Logins recusados", valor: conta(["LOGIN_FALHA", "OAUTH_LOGIN_FALHA"]) },
    { rotulo: "Bloqueios por excesso", valor: conta(["RATE_LIMIT_LOGIN", "RATE_LIMIT"]) },
    { rotulo: "Cadastros", valor: conta(["CADASTRO_SUCESSO"]) },
  ];

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoSecao
        titulo="Segurança"
        descricao="Eventos de conta dos últimos 90 dias (depois disso são apagados). IP e e-mail nunca são guardados: eventos do mesmo IP têm o mesmo código."
      />

      <dl className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
        {tiles.map((t) => (
          <Cartao key={t.rotulo} className="px-5 py-4">
            <dt className="text-[13px] font-medium text-secundario">{t.rotulo}</dt>
            <dd className="mt-1 text-[26px] font-semibold tracking-[-0.02em]">{t.valor}</dd>
            <dd className="text-[12px] text-secundario">últimas 24 horas</dd>
          </Cartao>
        ))}
      </dl>

      <Cartao className="px-5 py-4 text-sm sm:px-6">
        <p>
          <span className="font-medium">Seu IP, como o servidor vê:</span>{" "}
          {ip ?? <span className="text-erro">não identificado</span>}
        </p>
        <p className="mt-1 text-secundario">
          Confira se é o IP da sua internet (busque "qual é meu ip"). Se aparecer um endereço interno da hospedagem ou
          "não identificado", ajuste IP_CABECALHO / IP_PROXIES_CONFIAVEIS: sem isso, o limite de tentativas por IP fica
          desligado.
        </p>
      </Cartao>

      <Cartao>
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-borda px-5 pt-5 pb-4 sm:px-6">
          <h2 className="text-[17px] font-semibold">Últimos eventos</h2>
          <nav aria-label="Filtrar eventos" className="flex flex-wrap gap-1.5 text-sm">
            {(Object.keys(FILTROS) as Filtro[]).map((f) => (
              <Link
                key={f}
                href={f === "todos" ? "/admin/seguranca" : `/admin/seguranca?filtro=${f}`}
                aria-current={f === filtro ? "page" : undefined}
                className={`rounded-full border px-3 py-1 ${f === filtro ? "border-foco bg-foco-claro text-foco" : "border-borda-forte"}`}
              >
                {FILTROS[f].rotulo}
              </Link>
            ))}
          </nav>
        </div>
        {eventos.length === 0 ? (
          <EstadoVazio titulo="Nenhum evento aqui ainda." />
        ) : (
          <ul className="divide-y divide-borda">
            {eventos.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3 sm:px-6"
              >
                <div className="min-w-0">
                  <p className={`font-medium ${RUINS.has(e.tipo) ? "text-erro" : ""}`}>
                    {ROTULO[e.tipo]}
                    {e.detalhe && e.tipo !== "RATE_LIMIT_LOGIN" ? (
                      <span className="font-normal text-secundario"> · {DETALHE[e.detalhe] ?? e.detalhe}</span>
                    ) : null}
                  </p>
                  <p className="text-[13px] text-secundario">
                    {e.usuario ? `${e.usuario.name} (${e.usuario.email})` : "sem conta identificada"}
                    {e.navegador ? ` · ${e.navegador}` : ""}
                    {e.chaveIp ? ` · IP #${e.chaveIp.slice(0, 6)}` : ""}
                  </p>
                </div>
                <time dateTime={e.criadoEm.toISOString()} className="text-[13px] whitespace-nowrap text-secundario">
                  {quando.format(e.criadoEm)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </div>
  );
}
