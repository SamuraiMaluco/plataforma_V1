import type { Metadata } from "next";
import Link from "next/link";
import { Lacuna } from "@/components/lacuna";
import { NOME_APP } from "@/lib/marca";
import { DATA_TERMOS } from "@/lib/termos";

export const metadata: Metadata = { title: "Termos de uso" };

export default function Termos() {
  return (
    <>
      <h1>Termos de uso</h1>
      <p className="text-secundario">Versão de {DATA_TERMOS}.</p>

      <h2>1. Quem somos</h2>
      <p>
        {NOME_APP} é uma plataforma de estudos para concursos, mantida por <Lacuna>razão social</Lacuna>, CNPJ{" "}
        <Lacuna>CNPJ</Lacuna>, com endereço em <Lacuna>endereço</Lacuna>. Contato: <Lacuna>e-mail de contato</Lacuna>.
      </p>

      <h2>2. O que a plataforma oferece</h2>
      <p>
        Cursos com aulas em vídeo, materiais em PDF, simulados e questões comentadas, além de anotações e acompanhamento
        de desempenho. Cada curso informa no catálogo o preço e o prazo de acesso (vitalício ou por um número de meses).
      </p>

      <h2>3. Sua conta</h2>
      <ul>
        <li>A conta é pessoal e intransferível. Você responde pelo uso feito com ela.</li>
        <li>Mantenha sua senha em segredo. Em Minha conta você vê e encerra as sessões abertas.</li>
        <li>Informe um e-mail que seja seu: é por ele que confirmamos a conta e enviamos links de segurança.</li>
      </ul>

      <h2>4. Compra e acesso aos cursos</h2>
      <ul>
        <li>O acesso a um curso pago começa depois da confirmação do pagamento.</li>
        <li>
          Cursos com prazo ficam disponíveis até o fim do período contratado; cursos vitalícios, enquanto a plataforma
          existir.
        </li>
        <li>
          Direito de arrependimento, reembolso e cancelamento: <Lacuna>política de reembolso</Lacuna>.
        </li>
      </ul>

      <h2>5. Uso permitido</h2>
      <p>Não é permitido:</p>
      <ul>
        <li>compartilhar a conta ou revender o acesso;</li>
        <li>copiar, gravar ou redistribuir aulas, materiais e questões;</li>
        <li>usar robôs, raspagem ou automação para acessar o conteúdo;</li>
        <li>tentar burlar limites, controles de acesso ou a segurança da plataforma.</li>
      </ul>
      <p>O descumprimento pode levar à suspensão da conta.</p>

      <h2>6. Conteúdo</h2>
      <p>
        Aulas, materiais, comentários e a organização das questões pertencem a <Lacuna>razão social</Lacuna> ou aos
        respectivos autores. As anotações que você escreve são suas; guardamos apenas para mostrar a você.
      </p>

      <h2>7. Disponibilidade</h2>
      <p>
        Trabalhamos para manter a plataforma no ar, mas podem ocorrer interrupções para manutenção ou por falhas de
        terceiros (hospedagem, vídeo, e-mail).
      </p>

      <h2>8. Dados pessoais</h2>
      <p>
        Como tratamos seus dados está na <Link href="/privacidade">Política de Privacidade</Link>, e os cookies, na{" "}
        <Link href="/cookies">Política de Cookies</Link>.
      </p>

      <h2>9. Mudanças nestes termos</h2>
      <p>
        Se estes termos mudarem de forma relevante, avisaremos e pediremos sua confirmação na próxima vez que você
        entrar.
      </p>

      <h2>10. Foro</h2>
      <p>
        Fica eleito o foro de <Lacuna>cidade/UF</Lacuna>, sem prejuízo do foro do domicílio do consumidor.
      </p>
    </>
  );
}
