import type { Metadata } from "next";
import Link from "next/link";
import { Lacuna } from "@/components/lacuna";
import { NOME_APP } from "@/lib/marca";
import { DATA_TERMOS } from "@/lib/termos";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function Privacidade() {
  return (
    <>
      <h1>Política de Privacidade</h1>
      <p className="text-secundario">Versão de {DATA_TERMOS}.</p>

      <h2>Quem cuida dos seus dados</h2>
      <p>
        O controlador é <Lacuna>razão social</Lacuna>, CNPJ <Lacuna>CNPJ</Lacuna>. Encarregado (DPO) e pedidos sobre
        seus dados: <Lacuna>nome e e-mail do encarregado</Lacuna>.
      </p>

      <h2>O que coletamos, para quê e por quanto tempo</h2>
      <table>
        <thead>
          <tr>
            <th>Dado</th>
            <th>Para quê</th>
            <th>Base legal (LGPD)</th>
            <th>Por quanto tempo</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Nome e e-mail</td>
            <td>Criar e identificar sua conta, enviar confirmação e links de segurança</td>
            <td>Execução de contrato</td>
            <td>Enquanto a conta existir</td>
          </tr>
          <tr>
            <td>Senha</td>
            <td>Entrar na conta. Guardamos só um resumo criptográfico (hash); ninguém consegue ler a senha</td>
            <td>Execução de contrato</td>
            <td>Enquanto a conta existir</td>
          </tr>
          <tr>
            <td>Respostas, simulados, aulas assistidas e anotações</td>
            <td>Mostrar seu progresso e seu desempenho</td>
            <td>Execução de contrato</td>
            <td>Enquanto a conta existir</td>
          </tr>
          <tr>
            <td>Pedidos e cursos comprados</td>
            <td>Liberar o acesso e cumprir obrigações fiscais</td>
            <td>Execução de contrato e obrigação legal</td>
            <td>
              <Lacuna>prazo fiscal</Lacuna>
            </td>
          </tr>
          <tr>
            <td>Sessões abertas (tipo de navegador e sistema, datas)</td>
            <td>Manter você conectado e mostrar onde a conta está aberta</td>
            <td>Execução de contrato</td>
            <td>Até a sessão acabar (no máximo 90 dias)</td>
          </tr>
          <tr>
            <td>Registros de segurança (login, falhas, trocas de senha e e-mail)</td>
            <td>Proteger sua conta contra acesso indevido e abuso</td>
            <td>Legítimo interesse e segurança</td>
            <td>90 dias</td>
          </tr>
        </tbody>
      </table>
      <p>
        <strong>IP:</strong> usamos o endereço IP só no momento do acesso, para limitar tentativas repetidas. Ele não é
        guardado: guardamos um código derivado dele (HMAC) que não permite descobrir o IP, por até 1 hora nos contadores
        e 90 dias nos registros de segurança.
      </p>
      <p>Não vendemos dados, não usamos ferramentas de anúncio e não temos rastreadores de terceiros.</p>

      <h2>Com quem compartilhamos</h2>
      <ul>
        <li>Hospedagem do site e do banco de dados: Railway.</li>
        <li>Envio de e-mails: Resend (recebe seu e-mail e o conteúdo da mensagem).</li>
        <li>Vídeos das aulas: YouTube (recebe o acesso ao vídeo quando você dá play).</li>
        <li>
          Pagamentos: Mercado Pago (recebe seu e-mail e o valor do pedido; os dados do cartão ou do Pix você informa
          direto na página do Mercado Pago, e eles não passam por aqui).
        </li>
      </ul>

      <h2>Seus direitos</h2>
      <p>
        Você pode pedir acesso, correção, portabilidade ou exclusão dos seus dados, e revogar consentimentos, pelo
        e-mail <Lacuna>e-mail do encarregado</Lacuna>. Nome, e-mail e senha você mesmo altera em Minha conta. Também é
        possível reclamar à ANPD.
      </p>

      <h2>Segurança</h2>
      <p>
        Senhas em hash, links e sessões com códigos aleatórios guardados só em hash, limite de tentativas, conexão
        criptografada (HTTPS) e registros de segurança. Nenhum sistema é infalível: se algo acontecer, avisaremos quem
        for afetado.
      </p>

      <h2>Cookies</h2>
      <p>
        Usamos só cookies necessários para o login. Detalhes na <Link href="/cookies">Política de Cookies</Link>.
      </p>
      <p className="text-secundario">
        Dúvidas: {NOME_APP}, <Lacuna>e-mail de contato</Lacuna>.
      </p>
    </>
  );
}
