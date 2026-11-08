import { describe, expect, it } from "vitest";
import { cadastroSchema, entrarSchema, errosPorCampo, redefinirSenhaSchema } from "./index";

describe("cadastroSchema", () => {
  const valido = { nome: "Thiago", email: "thiago@exemplo.com", senha: "segura123", aceiteTermos: "on" };

  it("aceita um cadastro válido", () => {
    expect(cadastroSchema.safeParse(valido).success).toBe(true);
  });

  it("normaliza o e-mail: tira espaços e põe em minúsculas", () => {
    const r = cadastroSchema.parse({ ...valido, email: "  Thiago@Exemplo.COM " });
    expect(r.email).toBe("thiago@exemplo.com");
  });

  it("recusa senha curta, sem número ou sem letra", () => {
    for (const senha of ["abc12", "somenteletras", "12345678"]) {
      const r = cadastroSchema.safeParse({ ...valido, senha });
      expect(r.success, senha).toBe(false);
    }
  });

  it("recusa e-mail inválido com mensagem em português", () => {
    const r = cadastroSchema.safeParse({ ...valido, email: "nao-e-email" });
    expect(r.success).toBe(false);
    if (!r.success) expect(errosPorCampo(r.error).email).toBe("E-mail inválido.");
  });

  it("exige o aceite dos Termos", () => {
    const { aceiteTermos: _, ...sem } = valido;
    const r = cadastroSchema.safeParse(sem);
    expect(r.success).toBe(false);
    if (!r.success) expect(errosPorCampo(r.error).aceiteTermos).toBe("Para criar a conta, aceite os Termos de uso.");
  });

  it("recusa e-mail longo demais", () => {
    expect(cadastroSchema.safeParse({ ...valido, email: `${"a".repeat(250)}@b.com` }).success).toBe(false);
  });

  it("recusa nome vazio mesmo só com espaços", () => {
    expect(cadastroSchema.safeParse({ ...valido, nome: "   " }).success).toBe(false);
  });
});

describe("entrarSchema", () => {
  it("não aplica regra de senha forte no login", () => {
    expect(entrarSchema.safeParse({ email: "a@b.com", senha: "x" }).success).toBe(true);
  });
});

describe("redefinirSenhaSchema", () => {
  it("exige confirmação igual à senha", () => {
    const r = redefinirSenhaSchema.safeParse({ senha: "segura123", confirmacao: "segura124" });
    expect(r.success).toBe(false);
    if (!r.success) expect(errosPorCampo(r.error).confirmacao).toBe("As senhas não são iguais.");
  });
});
