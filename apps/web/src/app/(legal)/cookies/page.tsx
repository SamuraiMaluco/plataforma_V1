import type { Metadata } from "next";
import { DATA_TERMOS } from "@/lib/termos";

export const metadata: Metadata = { title: "Política de Cookies" };

export default function Cookies() {
  return (
    <>
      <h1>Política de Cookies</h1>
      <p className="text-secundario">Versão de {DATA_TERMOS}.</p>
      <p>
        Usamos apenas o que é estritamente necessário para você entrar e continuar na sua conta. Por isso não há banner
        de “aceitar cookies”: nada aqui é opcional, de anúncio ou de estatística.
      </p>

      <h2>Cookies</h2>
      <table>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Para quê</th>
            <th>Duração</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>__Host-sessao</td>
            <td>Mantém você conectado. Guarda só um código aleatório, sem nome, e-mail ou outro dado seu.</td>
            <td>Até fechar o navegador; com “manter conectado”, até 90 dias</td>
          </tr>
          <tr>
            <td>better-auth.dont_remember</td>
            <td>Lembra que você entrou sem “manter conectado”.</td>
            <td>Até fechar o navegador</td>
          </tr>
          <tr>
            <td>better-auth.state (e semelhantes)</td>
            <td>Protege o login com o Google contra fraude, durante o próprio login.</td>
            <td>Alguns minutos</td>
          </tr>
        </tbody>
      </table>

      <h2>Armazenamento no navegador</h2>
      <table>
        <thead>
          <tr>
            <th>Onde</th>
            <th>Para quê</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>localStorage: “editor expandido”</td>
            <td>Lembra se você prefere o editor de anotações em tela cheia. Não sai do seu navegador.</td>
          </tr>
        </tbody>
      </table>

      <h2>Vídeos</h2>
      <p>
        As aulas usam o player do YouTube no modo de privacidade reforçada (youtube-nocookie.com). Ao dar play, o
        YouTube pode guardar dados no seu navegador, conforme a política do Google.
      </p>

      <h2>Como apagar</h2>
      <p>
        Você pode apagar os cookies nas configurações do navegador a qualquer momento. Ao apagar o cookie de sessão,
        você sai da conta.
      </p>
    </>
  );
}
