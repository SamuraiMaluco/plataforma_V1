import { describe, expect, it } from "vitest";
import { lerConfigEmail, resumoDaConfiguracao } from "./config-email";

const credenciais = { RESEND_API_KEY: "re_x", EMAIL_FROM: "Plataforma <a@b.c>" };

describe("lerConfigEmail", () => {
  it("EMAIL_ENABLED=false desliga e dispensa as credenciais", () => {
    expect(lerConfigEmail({ EMAIL_ENABLED: "false" })).toEqual({ habilitado: false, problemas: [] });
    expect(lerConfigEmail({ EMAIL_ENABLED: " FALSE " }).habilitado).toBe(false);
  });

  it("EMAIL_ENABLED=true exige RESEND_API_KEY e EMAIL_FROM", () => {
    expect(lerConfigEmail({ EMAIL_ENABLED: "true" })).toEqual({
      habilitado: true,
      problemas: ["RESEND_API_KEY", "EMAIL_FROM"],
    });
    expect(lerConfigEmail({ EMAIL_ENABLED: "true", ...credenciais })).toEqual({ habilitado: true, problemas: [] });
  });

  it("sem EMAIL_ENABLED vale como ligado (cobra as credenciais, não desliga por esquecimento)", () => {
    expect(lerConfigEmail({})).toEqual({
      habilitado: true,
      problemas: ["RESEND_API_KEY", "EMAIL_FROM", "ou EMAIL_ENABLED=false para subir sem envio de e-mails"],
    });
    expect(lerConfigEmail({ EMAIL_ENABLED: "" }).habilitado).toBe(true);
  });

  it("valor desconhecido não desliga nada e vira problema", () => {
    const r = lerConfigEmail({ EMAIL_ENABLED: "nao", ...credenciais });
    expect(r.habilitado).toBe(true);
    expect(r.problemas).toEqual(['EMAIL_ENABLED precisa ser "true" ou "false"']);
  });
});

describe("aspas coladas pelo painel", () => {
  it("\"false\" e 'false' valem como false", () => {
    expect(lerConfigEmail({ EMAIL_ENABLED: '"false"' }).habilitado).toBe(false);
    expect(lerConfigEmail({ EMAIL_ENABLED: "'false'" }).habilitado).toBe(false);
    expect(lerConfigEmail({ EMAIL_ENABLED: "\"false'" }).habilitado).toBe(true);
  });
});

describe("resumoDaConfiguracao", () => {
  it("mostra commit e presença, nunca valores", () => {
    const r = resumoDaConfiguracao({
      RAILWAY_GIT_COMMIT_SHA: "44dbe4e1234567",
      EMAIL_ENABLED: "false",
      BETTER_AUTH_SECRET: "segredo-que-nao-pode-aparecer",
      DATABASE_URL: "postgresql://u:senha@h/db",
    });
    expect(r).toEqual({
      configuracao: "subida",
      commit: "44dbe4e",
      EMAIL_ENABLED: "false",
      DATABASE_URL: "definida",
      BETTER_AUTH_URL: "ausente",
      BETTER_AUTH_SECRET: "definida",
      SECURITY_HASH_SECRET: "ausente",
      RESEND_API_KEY: "ausente",
      EMAIL_FROM: "ausente",
    });
    expect(JSON.stringify(r)).not.toMatch(/senha|segredo-que/);
  });

  it("sem commit e sem EMAIL_ENABLED", () => {
    const r = resumoDaConfiguracao({});
    expect(r.commit).toBe("desconhecido");
    expect(r.EMAIL_ENABLED).toBe("ausente (vale true)");
    expect(resumoDaConfiguracao({ EMAIL_ENABLED: "nao" }).EMAIL_ENABLED).toBe("inválido");
  });
});
