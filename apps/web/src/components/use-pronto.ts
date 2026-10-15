"use client";

import { useEffect, useState } from "react";

/**
 * Fica true quando o JavaScript da página terminou de carregar.
 *
 * Os formulários de conta usam isso para manter o botão desativado até lá.
 * Sem isso, um clique rápido demais faz o navegador enviar o formulário do
 * jeito antigo, colocando e-mail e senha na URL (e no histórico e nos logs).
 */
export function usePronto() {
  const [pronto, setPronto] = useState(false);
  useEffect(() => setPronto(true), []);
  return pronto;
}
