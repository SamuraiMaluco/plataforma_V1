"use client";

import { MAX_BYTES_IMAGEM, MAX_BYTES_VIDEO } from "@app/validators";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import {
  apagarMidia,
  atualizarMidia,
  listarMidias,
  type MidiaAdmin,
  substituirMidiaAcao,
} from "@/app/(app)/admin/site/acoes";
import { Aviso } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { Dialogo } from "./dialogo";

// Biblioteca de mídias: enviar, achar, reaproveitar, descrever (texto
// alternativo, legenda), organizar em pastas e apagar com segurança (mídia em
// uso não sai sem mostrar onde está e oferecer a troca).

type Filtro = { busca: string; tipo: "" | "IMAGEM" | "VIDEO"; pasta: string; uso: "" | "usadas" | "sem-uso" };

const tamanho = (b: number) =>
  b >= 1024 * 1024
    ? `${(b / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`
    : `${Math.ceil(b / 1024)} KB`;

/** Envia um arquivo com barra de progresso (XHR: o fetch não informa o envio). */
function enviar(
  arquivo: File,
  pasta: string,
  progresso: (p: number) => void,
): Promise<{ ok: boolean; mensagem: string; id?: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/site/midias?pasta=${encodeURIComponent(pasta)}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && progresso(e.loaded / e.total);
    xhr.onload = () => {
      try {
        resolve(JSON.parse(xhr.responseText));
      } catch {
        resolve({ ok: false, mensagem: xhr.status === 413 ? "Arquivo grande demais." : "Não foi possível enviar." });
      }
    };
    xhr.onerror = () => resolve({ ok: false, mensagem: "Sem conexão. Tente de novo." });
    if (arquivo.type.startsWith("video/")) {
      xhr.setRequestHeader("Content-Type", arquivo.type);
      xhr.setRequestHeader("X-Nome-Arquivo", encodeURIComponent(arquivo.name));
      xhr.send(arquivo);
    } else {
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      xhr.send(fd);
    }
  });
}

function conferirAntes(f: File): string | null {
  if (f.type.startsWith("video/")) {
    if (!["video/mp4", "video/webm"].includes(f.type)) return `${f.name}: use MP4 ou WebM.`;
    if (f.size > MAX_BYTES_VIDEO) return `${f.name}: o vídeo pode ter no máximo ${MAX_BYTES_VIDEO / 1024 / 1024} MB.`;
    return null;
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return `${f.name}: use JPG, PNG ou WebP.`;
  if (f.size > MAX_BYTES_IMAGEM) return `${f.name}: a imagem pode ter no máximo ${MAX_BYTES_IMAGEM / 1024 / 1024} MB.`;
  return null;
}

export function Biblioteca({
  aceita,
  aoEscolher,
}: {
  /** No seletor: só imagens ou só vídeos. */
  aceita?: "imagem" | "video";
  /** No seletor: escolher uma mídia (sem isso, é a página da biblioteca). */
  aoEscolher?: (m: MidiaAdmin) => void;
}) {
  const tipoFixo = aceita === "imagem" ? "IMAGEM" : aceita === "video" ? "VIDEO" : "";
  const [filtro, setFiltro] = useState<Filtro>({ busca: "", tipo: tipoFixo, pasta: "", uso: "" });
  const [dados, setDados] = useState<{ midias: MidiaAdmin[]; pastas: string[] } | null>(null);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [envios, setEnvios] = useState<{ nome: string; progresso: number }[]>([]);
  const [aviso, setAviso] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  const [pastaEnvio, setPastaEnvio] = useState("");
  const entrada = useRef<HTMLInputElement>(null);
  const idBase = useId();

  const carregar = useCallback(async (f: Filtro) => {
    try {
      setErroLista(null);
      setDados(await listarMidias(f));
    } catch (e) {
      setErroLista(mensagemDeErro(e));
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void carregar(filtro), filtro.busca ? 250 : 0);
    return () => window.clearTimeout(t);
  }, [filtro, carregar]);

  const enviarArquivos = async (lista: FileList | File[]) => {
    const arquivos = [...lista];
    const recusados = arquivos.map(conferirAntes).filter((x): x is string => !!x);
    const validos = arquivos.filter((f) => !conferirAntes(f));
    let ultimo: string | undefined;
    const certos: string[] = [];
    const falhas: string[] = [...recusados];
    for (const f of validos) {
      setEnvios((e) => [...e, { nome: f.name, progresso: 0 }]);
      const r = await enviar(f, pastaEnvio, (p) =>
        setEnvios((e) => e.map((x) => (x.nome === f.name ? { ...x, progresso: p } : x))),
      );
      setEnvios((e) => e.filter((x) => x.nome !== f.name));
      if (r.ok) {
        ultimo = r.id;
        certos.push(r.mensagem);
      } else falhas.push(r.mensagem);
    }
    // Qualquer falha aparece como erro (com o que deu certo junto, se houver).
    if (falhas.length) setAviso({ tipo: "erro", texto: [...falhas, ...certos].join(" ") });
    else if (certos.length) setAviso({ tipo: "sucesso", texto: certos.join(" ") });
    if (validos.length) {
      await carregar(filtro);
      if (ultimo) setSelecionada(ultimo);
    }
  };

  const atual = dados?.midias.find((m) => m.id === selecionada) ?? null;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {/* Envio (arrastar é atalho; o botão "Escolher arquivos" faz o mesmo pelo teclado) */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: área de soltar arquivos; o botão dentro dela é o caminho acessível. */}
      <div
        className="flex flex-col gap-3 rounded-2xl border-2 border-dashed border-borda-forte bg-cartao p-5 sm:flex-row sm:items-center sm:justify-between"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files.length) void enviarArquivos(e.dataTransfer.files);
        }}
      >
        <div className="min-w-0">
          <p className="font-semibold">
            Enviar {aceita === "video" ? "vídeos" : aceita === "imagem" ? "imagens" : "imagens ou vídeos"}
          </p>
          <p className="text-sm text-secundario">
            {aceita !== "video" ? "JPG, PNG ou WebP até 10 MB (otimizadas no envio, transparência mantida). " : ""}
            {aceita !== "imagem" ? "MP4 ou WebM até 80 MB." : ""} Arraste para cá ou escolha.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`${idBase}-pasta-envio`}>
            Pasta dos arquivos enviados
          </label>
          <input
            id={`${idBase}-pasta-envio`}
            list={`${idBase}-pastas`}
            value={pastaEnvio}
            onChange={(e) => setPastaEnvio(e.target.value)}
            placeholder="Pasta (opcional)"
            maxLength={40}
            className="min-h-11 w-40 rounded-xl border-[1.5px] border-borda-forte bg-white px-3 text-[15px]"
          />
          <button
            type="button"
            onClick={() => entrada.current?.click()}
            className="min-h-11 rounded-full bg-foco px-5 font-semibold text-white hover:bg-foco-escuro"
          >
            Escolher arquivos
          </button>
          <input
            ref={entrada}
            type="file"
            multiple
            hidden
            accept={
              aceita === "imagem"
                ? "image/jpeg,image/png,image/webp"
                : aceita === "video"
                  ? "video/mp4,video/webm"
                  : "image/jpeg,image/png,image/webp,video/mp4,video/webm"
            }
            onChange={(e) => {
              if (e.target.files?.length) void enviarArquivos(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      </div>
      {envios.map((e) => (
        <div key={e.nome} className="text-sm" role="status">
          Enviando {e.nome}… {Math.round(e.progresso * 100)}%
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-trilho">
            <div className="h-full bg-foco" style={{ width: `${e.progresso * 100}%` }} />
          </div>
        </div>
      ))}
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-[1_1_220px] flex-col gap-1.5 text-sm font-semibold">
          Buscar
          <input
            type="search"
            value={filtro.busca}
            onChange={(e) => setFiltro((f) => ({ ...f, busca: e.target.value }))}
            placeholder="Nome, texto alternativo ou legenda"
            className="min-h-11 rounded-xl border-[1.5px] border-borda-forte bg-white px-3 text-[15px] font-normal"
          />
        </label>
        {!tipoFixo ? (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Tipo
            <select
              value={filtro.tipo}
              onChange={(e) => setFiltro((f) => ({ ...f, tipo: e.target.value as Filtro["tipo"] }))}
              className="min-h-11 rounded-xl border-[1.5px] border-borda-forte bg-white px-3 text-[15px] font-normal"
            >
              <option value="">Todos</option>
              <option value="IMAGEM">Imagens</option>
              <option value="VIDEO">Vídeos</option>
            </select>
          </label>
        ) : null}
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Pasta
          <select
            value={filtro.pasta}
            onChange={(e) => setFiltro((f) => ({ ...f, pasta: e.target.value }))}
            className="min-h-11 rounded-xl border-[1.5px] border-borda-forte bg-white px-3 text-[15px] font-normal"
          >
            <option value="">Todas</option>
            {dados?.pastas.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Uso
          <select
            value={filtro.uso}
            onChange={(e) => setFiltro((f) => ({ ...f, uso: e.target.value as Filtro["uso"] }))}
            className="min-h-11 rounded-xl border-[1.5px] border-borda-forte bg-white px-3 text-[15px] font-normal"
          >
            <option value="">Todas</option>
            <option value="usadas">Em uso</option>
            <option value="sem-uso">Sem uso</option>
          </select>
        </label>
        <datalist id={`${idBase}-pastas`}>
          {dados?.pastas.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </div>

      {erroLista ? <Aviso tipo="erro">{erroLista}</Aviso> : null}
      {!dados ? (
        <p className="text-secundario" aria-busy="true">
          Carregando a biblioteca…
        </p>
      ) : dados.midias.length === 0 ? (
        <p className="rounded-2xl bg-cartao p-6 text-secundario">
          {filtro.busca || filtro.pasta || filtro.uso
            ? "Nada encontrado com estes filtros."
            : "A biblioteca está vazia. Envie a primeira imagem ou vídeo acima."}
        </p>
      ) : (
        <div className={`grid grid-cols-[minmax(0,1fr)] gap-5 ${atual ? "lg:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
          <ul className="grid grid-cols-2 gap-3 min-[560px]:grid-cols-3 xl:grid-cols-4" aria-label="Mídias">
            {dados.midias.map((m) => (
              <li key={m.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => setSelecionada(m.id === selecionada ? null : m.id)}
                  aria-pressed={m.id === selecionada}
                  className={`flex w-full flex-col overflow-hidden rounded-xl border-2 bg-cartao text-left transition ${
                    m.id === selecionada ? "border-foco" : "border-transparent hover:border-borda-forte"
                  }`}
                >
                  <Miniatura m={m} />
                  <span className="truncate px-2.5 pt-2 text-[14px] font-semibold">{m.nome}</span>
                  <span className="truncate px-2.5 pb-2 text-[12px] text-secundario">
                    {m.tipo === "VIDEO" ? "Vídeo" : m.largura ? `${m.largura}×${m.altura}` : "Imagem"} ·{" "}
                    {tamanho(m.bytes)}
                    {m.usos.length ? " · em uso" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {atual ? (
            <Detalhes
              key={atual.id}
              m={atual}
              todas={dados.midias}
              pastas={dados.pastas}
              aoEscolher={aoEscolher}
              aoMudar={async (msg) => {
                if (msg) setAviso(msg);
                await carregar(filtro);
              }}
              aoApagar={async (msg) => {
                setAviso(msg);
                setSelecionada(null);
                await carregar(filtro);
              }}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

export function Miniatura({
  m,
  className = "aspect-[4/3]",
}: {
  m:
    | MidiaAdmin
    | {
        tipo: string;
        url: string;
        alt: string;
        variantes: { largura: number; url: string }[];
        focoX: number;
        focoY: number;
      };
  className?: string;
}) {
  const pequena = m.variantes[0]?.url ?? m.url;
  return (
    <span
      className={`relative block w-full overflow-hidden bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:16px_16px] ${className}`}
    >
      {m.tipo === "VIDEO" ? (
        <span className="absolute inset-0 flex items-center justify-center bg-floresta text-sm font-semibold text-sobre-escuro">
          <span
            aria-hidden="true"
            className="mr-2 size-0 border-y-[7px] border-l-[12px] border-y-transparent border-l-dourado"
          />
          Vídeo
        </span>
      ) : (
        // biome-ignore lint/performance/noImgElement: miniatura da biblioteca (versão pequena já gerada).
        <img
          src={pequena}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
          style={{ objectPosition: `${m.focoX}% ${m.focoY}%` }}
        />
      )}
    </span>
  );
}

function Detalhes({
  m,
  todas,
  pastas,
  aoEscolher,
  aoMudar,
  aoApagar,
}: {
  m: MidiaAdmin;
  todas: MidiaAdmin[];
  pastas: string[];
  aoEscolher?: (m: MidiaAdmin) => void;
  aoMudar: (msg?: { tipo: "erro" | "sucesso"; texto: string }) => Promise<void>;
  aoApagar: (msg: { tipo: "erro" | "sucesso"; texto: string }) => Promise<void>;
}) {
  const [campos, setCampos] = useState({
    nome: m.nome,
    alt: m.alt,
    legenda: m.legenda,
    pasta: m.pasta,
    focoX: m.focoX,
    focoY: m.focoY,
  });
  const [erros, setErros] = useState<Record<string, string>>({});
  const [pendente, iniciar] = useTransition();
  const [confirmar, setConfirmar] = useState(false);
  const [trocar, setTrocar] = useState(false);
  const [troca, setTroca] = useState<string>("");
  const [bloqueio, setBloqueio] = useState<{ onde: string }[] | null>(null);
  const id = useId();
  const mudou =
    JSON.stringify(campos) !==
    JSON.stringify({ nome: m.nome, alt: m.alt, legenda: m.legenda, pasta: m.pasta, focoX: m.focoX, focoY: m.focoY });
  const bloqueiam = m.usos.filter((u) => u.bloqueia);

  const salvar = () =>
    iniciar(async () => {
      try {
        const r = await atualizarMidia(m.id, campos);
        if (!r.ok) {
          setErros(r.erros ?? {});
          await aoMudar({ tipo: "erro", texto: r.mensagem });
        } else {
          setErros({});
          await aoMudar({ tipo: "sucesso", texto: r.mensagem });
        }
      } catch (e) {
        await aoMudar({ tipo: "erro", texto: mensagemDeErro(e) });
      }
    });

  const apagar = () =>
    iniciar(async () => {
      try {
        const r = await apagarMidia(m.id);
        setConfirmar(false);
        if (!r.ok) {
          setBloqueio(r.usos ?? []);
          await aoMudar({ tipo: "erro", texto: r.mensagem });
        } else await aoApagar({ tipo: "sucesso", texto: r.mensagem });
      } catch (e) {
        await aoMudar({ tipo: "erro", texto: mensagemDeErro(e) });
      }
    });

  const substituir = () =>
    iniciar(async () => {
      try {
        const r = await substituirMidiaAcao(m.id, troca || null);
        setTrocar(false);
        setBloqueio(null);
        await aoMudar({ tipo: r.ok ? "sucesso" : "erro", texto: r.mensagem });
      } catch (e) {
        await aoMudar({ tipo: "erro", texto: mensagemDeErro(e) });
      }
    });

  const entrada = "min-h-11 rounded-xl border-[1.5px] bg-white px-3 text-[15px] font-normal";
  return (
    <aside
      aria-label={`Detalhes de ${m.nome}`}
      className="flex min-w-0 flex-col gap-4 self-start rounded-2xl border border-borda bg-cartao p-4 lg:sticky lg:top-4"
    >
      {m.tipo === "IMAGEM" ? (
        <div>
          <p className="mb-1.5 text-sm font-semibold">Enquadramento (toque no ponto mais importante)</p>
          <button
            type="button"
            className="relative block w-full cursor-crosshair overflow-hidden rounded-xl bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:16px_16px]"
            aria-label="Escolher o ponto de foco da imagem"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setCampos((c) => ({
                ...c,
                focoX: Math.round(((e.clientX - r.left) / r.width) * 100),
                focoY: Math.round(((e.clientY - r.top) / r.height) * 100),
              }));
            }}
          >
            {/* biome-ignore lint/performance/noImgElement: prévia da mídia. */}
            <img src={m.variantes.at(-1)?.url ?? m.url} alt="" className="block h-auto w-full" />
            <span
              aria-hidden="true"
              className="absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-foco/70 shadow"
              style={{ left: `${campos.focoX}%`, top: `${campos.focoY}%` }}
            />
          </button>
          <p className="mt-1 text-[12px] text-secundario">
            Quando a imagem é recortada (cartões, banners), este ponto fica sempre à vista. Foco: {campos.focoX}% ×{" "}
            {campos.focoY}%.
          </p>
        </div>
      ) : (
        // biome-ignore lint/a11y/useMediaCaption: prévia no painel.
        <video src={m.url} controls preload="metadata" className="w-full rounded-xl bg-black" />
      )}
      <p className="text-[13px] text-secundario">
        {m.tipo === "VIDEO" ? "Vídeo" : `${m.largura}×${m.altura} px`} · {tamanho(m.bytes)} · enviado em{" "}
        {new Date(m.criadaEm).toLocaleDateString("pt-BR")}
      </p>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Nome
        <input
          value={campos.nome}
          maxLength={120}
          onChange={(e) => setCampos((c) => ({ ...c, nome: e.target.value }))}
          className={`${entrada} ${erros.nome ? "border-erro" : "border-borda-forte"}`}
        />
        {erros.nome ? <span className="font-normal text-erro">{erros.nome}</span> : null}
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Texto alternativo {m.tipo === "IMAGEM" ? "(o que a imagem mostra)" : "(o que o vídeo mostra)"}
        <textarea
          value={campos.alt}
          maxLength={250}
          rows={2}
          onChange={(e) => setCampos((c) => ({ ...c, alt: e.target.value }))}
          className={`${entrada} py-2 ${erros.alt ? "border-erro" : "border-borda-forte"}`}
        />
        <span className="font-normal text-secundario">
          Lido por leitores de tela. Deixe vazio só se a imagem for decorativa.
        </span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Legenda (opcional)
        <input
          value={campos.legenda}
          maxLength={300}
          onChange={(e) => setCampos((c) => ({ ...c, legenda: e.target.value }))}
          className={`${entrada} border-borda-forte`}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Pasta
        <input
          value={campos.pasta}
          maxLength={40}
          list={`${id}-pastas`}
          onChange={(e) => setCampos((c) => ({ ...c, pasta: e.target.value }))}
          className={`${entrada} ${erros.pasta ? "border-erro" : "border-borda-forte"}`}
        />
        {erros.pasta ? <span className="font-normal text-erro">{erros.pasta}</span> : null}
        <datalist id={`${id}-pastas`}>
          {pastas.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </label>
      <div className="flex flex-wrap gap-2">
        {aoEscolher ? (
          <button
            type="button"
            onClick={() => aoEscolher(m)}
            className="min-h-11 rounded-full bg-foco px-5 font-semibold text-white hover:bg-foco-escuro"
          >
            Usar esta {m.tipo === "VIDEO" ? "mídia" : "imagem"}
          </button>
        ) : null}
        <button
          type="button"
          disabled={!mudou || pendente}
          onClick={salvar}
          className="min-h-11 rounded-full border-[1.5px] border-borda-forte bg-white px-5 font-semibold disabled:opacity-50"
        >
          {pendente ? "Salvando…" : "Salvar dados"}
        </button>
      </div>
      <div className="border-t border-borda pt-3">
        <p className="text-sm font-semibold">Onde está sendo usada</p>
        {m.usos.length ? (
          <ul className="mt-1 list-disc pl-5 text-sm text-apoio">
            {m.usos.map((u) => (
              <li key={u.onde}>{u.onde}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-secundario">Em nenhum lugar.</p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {m.usos.length ? (
            <button
              type="button"
              onClick={() => setTrocar(true)}
              className="min-h-10 rounded-full px-3 text-sm font-semibold text-foco hover:bg-foco-claro"
            >
              Trocar por outra…
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => (bloqueiam.length ? setBloqueio(bloqueiam) : setConfirmar(true))}
            className="min-h-10 rounded-full px-3 text-sm font-semibold text-erro hover:bg-erro-claro"
          >
            Apagar
          </button>
        </div>
      </div>

      <Dialogo aberto={confirmar} aoFechar={() => setConfirmar(false)} titulo={`Apagar “${m.nome}”?`}>
        <p>O arquivo sai da biblioteca e do armazenamento. Isto não pode ser desfeito.</p>
        {m.usos.length ? (
          <p className="mt-2 text-sm text-secundario">
            Ela ainda aparece em versões antigas (histórico); ao restaurar uma delas, o lugar ficará vazio.
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmar(false)}
            className="min-h-11 rounded-full px-5 font-semibold"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={apagar}
            disabled={pendente}
            className="min-h-11 rounded-full bg-erro px-5 font-semibold text-white"
          >
            {pendente ? "Apagando…" : "Apagar"}
          </button>
        </div>
      </Dialogo>

      <Dialogo aberto={bloqueio !== null} aoFechar={() => setBloqueio(null)} titulo="Esta mídia está em uso">
        <p>Para apagar, ela não pode estar no rascunho, na versão publicada nem em depoimentos. Hoje ela está em:</p>
        <ul className="mt-2 list-disc pl-5">
          {(bloqueio ?? []).map((u) => (
            <li key={u.onde}>{u.onde}</li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-secundario">
          Troque por outra mídia (nos rascunhos e depoimentos) e publique a página; depois ela pode ser apagada.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setBloqueio(null)} className="min-h-11 rounded-full px-5 font-semibold">
            Fechar
          </button>
          <button
            type="button"
            onClick={() => {
              setBloqueio(null);
              setTrocar(true);
            }}
            className="min-h-11 rounded-full bg-foco px-5 font-semibold text-white"
          >
            Trocar por outra…
          </button>
        </div>
      </Dialogo>

      <Dialogo aberto={trocar} aoFechar={() => setTrocar(false)} titulo={`Trocar “${m.nome}”`}>
        <p className="text-sm">
          Nos rascunhos e depoimentos, “{m.nome}” passa a ser a mídia escolhida abaixo (ou some, se você escolher
          “nenhuma”). A versão publicada só muda quando você publicar.
        </p>
        <label className="mt-4 flex flex-col gap-1.5 text-sm font-semibold">
          Trocar por
          <select value={troca} onChange={(e) => setTroca(e.target.value)} className={`${entrada} border-borda-forte`}>
            <option value="">Nenhuma (tirar dos lugares)</option>
            {todas
              .filter((o) => o.id !== m.id && o.tipo === m.tipo)
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                </option>
              ))}
          </select>
        </label>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setTrocar(false)} className="min-h-11 rounded-full px-5 font-semibold">
            Cancelar
          </button>
          <button
            type="button"
            onClick={substituir}
            disabled={pendente}
            className="min-h-11 rounded-full bg-foco px-5 font-semibold text-white"
          >
            {pendente ? "Trocando…" : "Trocar"}
          </button>
        </div>
      </Dialogo>
    </aside>
  );
}
