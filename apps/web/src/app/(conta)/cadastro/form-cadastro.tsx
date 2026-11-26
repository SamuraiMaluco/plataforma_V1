"use client";

import { cadastroSchema, errosPorCampo, formatarPreco, SENHA_MIN } from "@app/validators";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { AvisoEmailIndisponivel } from "@/components/aviso-email";
import { Aviso, Botao, Campo, Seletor } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { authClient, mensagemDeErro } from "@/lib/auth-client";
import { mensagemDeErro as mensagemDeFalha } from "@/lib/erro-cliente";

type CursoOpcao = { id: string; nome: string; precoCentavos: number };

/** Lê ?curso= (veio do catálogo). Separado para a página poder ser estática. */
function useCursoDaUrl(cursos: CursoOpcao[]) {
  const id = useSearchParams().get("curso") ?? "";
  return cursos.some((c) => c.id === id) ? id : "";
}

export function FormCadastro({
  cursos,
  cursoInicial,
  emailLigado,
}: {
  cursos: CursoOpcao[];
  cursoInicial?: string;
  /** Envio de e-mails ligado (EMAIL_ENABLED). Desligado: avisa antes e depois, sem fingir envio. */
  emailLigado: boolean;
}) {
  return cursoInicial === undefined ? (
    <ComUrl cursos={cursos} emailLigado={emailLigado} />
  ) : (
    <Formulario cursos={cursos} cursoInicial={cursoInicial} emailLigado={emailLigado} />
  );
}

function ComUrl({ cursos, emailLigado }: { cursos: CursoOpcao[]; emailLigado: boolean }) {
  return <Formulario cursos={cursos} cursoInicial={useCursoDaUrl(cursos)} emailLigado={emailLigado} />;
}

function Formulario({
  cursos,
  cursoInicial,
  emailLigado,
}: {
  cursos: CursoOpcao[];
  cursoInicial: string;
  emailLigado: boolean;
}) {
  const pronto = usePronto();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [emailEnviado, setEmailEnviado] = useState<string | null>(null);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroGeral(null);
    const dados = Object.fromEntries(new FormData(evento.currentTarget));
    const validacao = cadastroSchema.safeParse(dados);
    if (!validacao.success) {
      setErros(errosPorCampo(validacao.error));
      return;
    }
    setErros({});
    setEnviando(true);
    // Curso escolhido: depois de confirmar o e-mail, ele já cai no pedido desse curso.
    const curso = typeof dados.curso === "string" && cursos.some((c) => c.id === dados.curso) ? dados.curso : "";
    try {
      const { error } = await authClient.signUp.email({
        name: validacao.data.nome,
        email: validacao.data.email,
        password: validacao.data.senha,
        // Conferido de novo no servidor, que grava a versão dos termos e a data.
        // (Campo extra do corpo: o tipo do cliente não conhece, por isso o cast.)
        ...({ aceiteTermos: true } as object),
        // Para onde o link de confirmação leva, já com a sessão aberta (sempre caminho interno).
        callbackURL: curso ? `/cursos/catalogo?quero=${encodeURIComponent(curso)}` : "/cursos/catalogo",
      });
      if (error) {
        setErroGeral(mensagemDeErro(error));
        return;
      }
      setEmailEnviado(validacao.data.email);
    } catch (falha) {
      setErroGeral(mensagemDeFalha(falha));
    } finally {
      setEnviando(false);
    }
  }

  if (emailEnviado && !emailLigado) {
    // Conta criada, mas o link de confirmação NÃO saiu: dizemos isso com todas as letras.
    return (
      <div role="status">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Conta criada, falta confirmar</h1>
        <p className="mt-3 text-secundario">
          Sua conta com <strong className="font-semibold text-tinta">{emailEnviado}</strong> foi criada, mas o link de
          confirmação não foi enviado: o envio de e-mails está temporariamente indisponível.
        </p>
        <p className="mt-3 text-sm text-secundario">
          Por segurança, a conta só entra depois de confirmada. Fale com a equipe da plataforma para confirmar seu
          acesso.
        </p>
      </div>
    );
  }

  if (emailEnviado) {
    return (
      <div role="status">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Confira seu e-mail</h1>
        <p className="mt-3 text-secundario">
          Enviamos um link de confirmação para <strong className="font-semibold text-tinta">{emailEnviado}</strong>.
          Abra o link para ativar sua conta e entrar.
        </p>
        <p className="mt-3 text-sm text-secundario">
          Não chegou? Olhe a caixa de spam ou tente entrar para receber outro link.
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Criar conta</h1>
      <p className="mt-1 text-secundario">Escolha seu curso; o pagamento vem depois de confirmar o e-mail.</p>
      <form onSubmit={enviar} method="post" noValidate className="mt-7 flex flex-col gap-5">
        {emailLigado ? null : (
          <AvisoEmailIndisponivel>
            Você pode criar a conta, mas o link de confirmação não será enviado agora; a equipe confirma seu acesso.
          </AvisoEmailIndisponivel>
        )}
        {erroGeral ? <Aviso tipo="erro">{erroGeral}</Aviso> : null}
        <Campo id="nome" name="nome" rotulo="Nome" autoComplete="name" erro={erros.nome} />
        <Campo id="email" name="email" type="email" rotulo="E-mail" autoComplete="email" erro={erros.email} />
        <Campo
          id="senha"
          name="senha"
          type="password"
          rotulo="Senha"
          autoComplete="new-password"
          erro={erros.senha}
          dica={`Pelo menos ${SENHA_MIN} caracteres, com letras e números.`}
        />
        {cursos.length > 0 ? (
          <Seletor
            // Recria quando o curso da URL chega (a primeira renderização não lê a URL).
            key={cursoInicial}
            id="curso"
            name="curso"
            rotulo="Curso que você quer"
            defaultValue={cursoInicial}
            dica="Dá para adicionar outros cursos depois."
          >
            <option value="">Escolho depois</option>
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome} ({formatarPreco(c.precoCentavos)})
              </option>
            ))}
          </Seletor>
        ) : null}
        <div>
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              name="aceiteTermos"
              aria-describedby={erros.aceiteTermos ? "erro-aceite" : undefined}
              aria-invalid={erros.aceiteTermos ? true : undefined}
              className="mt-0.5 size-4 accent-foco"
            />
            <span>
              Li e aceito os{" "}
              <Link href="/termos" target="_blank" className="font-medium text-foco underline underline-offset-2">
                Termos de uso
              </Link>
            </span>
          </label>
          {erros.aceiteTermos ? (
            <p id="erro-aceite" className="mt-1.5 text-sm text-erro">
              {erros.aceiteTermos}
            </p>
          ) : null}
          <p className="mt-2 text-sm text-secundario">
            Como tratamos seus dados:{" "}
            <Link href="/privacidade" target="_blank" className="text-foco underline underline-offset-2">
              Política de Privacidade
            </Link>
            .
          </p>
        </div>
        <Botao type="submit" disabled={!pronto || enviando}>
          {enviando ? "Criando conta…" : "Criar conta"}
        </Botao>
      </form>
    </>
  );
}
