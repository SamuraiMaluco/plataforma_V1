import { afterEach, describe, expect, it, vi } from "vitest";
import { mensagemDeErro, tipoDeFalha } from "./index";

describe("mensagem de falha no navegador", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("pedido que não chegou é conexão", () => {
    expect(tipoDeFalha(new TypeError("Failed to fetch"))).toBe("conexao");
    expect(tipoDeFalha(new TypeError("NetworkError when attempting to fetch resource."))).toBe("conexao");
    expect(tipoDeFalha(new TypeError("Load failed"))).toBe("conexao");
    expect(tipoDeFalha(new DOMException("tempo", "TimeoutError"))).toBe("conexao");
    expect(mensagemDeErro(new TypeError("Failed to fetch"))).toBe(
      "Sem conexão com o servidor: confira sua internet. Tente de novo.",
    );
  });

  it("navegador offline é conexão, seja qual for o erro", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(tipoDeFalha(new Error("qualquer"))).toBe("conexao");
  });

  it("erro que o servidor devolveu não vira 'sem conexão' e mostra o código", () => {
    const doServidor = Object.assign(new Error("An error occurred in the Server Components render."), {
      digest: "3417285640",
    });
    expect(tipoDeFalha(doServidor)).toBe("servidor");
    expect(mensagemDeErro(doServidor, "Suas alterações continuam aqui.")).toBe(
      "Erro no servidor (código 3417285640). Suas alterações continuam aqui. Se continuar, avise o suporte.",
    );
    // TypeError que não é de rede (bug no código) também é erro, não conexão.
    expect(tipoDeFalha(new TypeError("x is not a function"))).toBe("servidor");
    // Código com caracteres estranhos não vai para a tela.
    expect(mensagemDeErro(Object.assign(new Error(), { digest: "<script>" }))).toBe(
      "Erro no servidor. Tente de novo. Se continuar, avise o suporte.",
    );
  });
});
