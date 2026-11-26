import { describe, expect, it } from "vitest";
import { lerConfigEmail } from "./config-email";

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
