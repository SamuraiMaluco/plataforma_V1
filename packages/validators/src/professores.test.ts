import { describe, expect, it } from "vitest";
import { aceiteConviteSchema, conviteSchema, tipoDeImagem } from "./index";

describe("professores", () => {
  it("reconhece a imagem pelo começo do arquivo", () => {
    expect(tipoDeImagem(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(tipoDeImagem(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe("png");
    expect(tipoDeImagem(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("webp");
    // SVG (pode ter script), GIF, PDF e HTML ficam de fora.
    expect(tipoDeImagem(new TextEncoder().encode("<svg xmlns="))).toBeNull();
    expect(tipoDeImagem(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(tipoDeImagem(new TextEncoder().encode("%PDF-1.4"))).toBeNull();
    expect(tipoDeImagem(new Uint8Array([]))).toBeNull();
  });

  it("convite e cadastro pelo convite", () => {
    expect(conviteSchema.safeParse({ nome: "Ana Lima", email: "ANA@Exemplo.com " }).success).toBe(true);
    expect(conviteSchema.safeParse({ nome: "Ana", email: "não é e-mail" }).success).toBe(false);
    expect(aceiteConviteSchema.safeParse({ nome: "Ana Lima", senha: "fraca", aceiteTermos: "on" }).success).toBe(false);
    expect(aceiteConviteSchema.safeParse({ nome: "Ana Lima", senha: "segura123", aceiteTermos: "on" }).success).toBe(
      true,
    );
    expect(aceiteConviteSchema.safeParse({ nome: "Ana Lima", senha: "segura123" }).success).toBe(false);
  });
});
