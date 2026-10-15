import type { z } from "zod";

/** Devolve o primeiro erro de cada campo, no formato que os formulários usam. */
export function errosPorCampo(erro: z.ZodError): Record<string, string> {
  const resultado: Record<string, string> = {};
  for (const problema of erro.issues) {
    // Caminhos aninhados viram "alternativas.2.texto".
    const campo = problema.path.length ? problema.path.join(".") : "formulario";
    if (!(campo in resultado)) resultado[campo] = problema.message;
  }
  return resultado;
}

/** "Língua Portuguesa" -> "lingua-portuguesa". Usado para nomes únicos e URLs. */
export function slugificar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
