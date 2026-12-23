import { test as base, expect } from "@playwright/test";

// Base de todos os testes e2e. O servidor dos testes é o `next dev`, que desenha
// no canto inferior esquerdo um selo próprio de desenvolvimento ("Insight", erros).
// Ele fica por cima do "Minha conta" do menu e engolia o clique de vez em quando
// (dependia de o Next ter um aviso para mostrar). Em produção ele não existe;
// aqui ele é escondido antes de qualquer script da página rodar.
export const test = base.extend({
  context: async ({ context }, usar) => {
    await context.addInitScript(() => {
      const estilo = "nextjs-portal{display:none!important}";
      const por = () => {
        const s = document.createElement("style");
        s.textContent = estilo;
        document.documentElement.appendChild(s);
      };
      if (document.documentElement) por();
      else document.addEventListener("DOMContentLoaded", por);
    });
    await usar(context);
  },
});

export { expect };
