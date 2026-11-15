"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { conferirPagamento } from "../../acoes";

const INTERVALO_MS = 4000;
const LIMITE_MS = 3 * 60 * 1000;

/**
 * Enquanto o pedido espera: confere uma vez o pagamento que veio na URL (o
 * servidor consulta o Mercado Pago) e depois recarrega o estado a cada 4 s,
 * por até 3 minutos (Pix pode demorar um pouco; boleto, dias).
 */
export function AcompanharPedido({ pedidoId, pagamentoId }: { pedidoId: string; pagamentoId?: string }) {
  const router = useRouter();
  const [esgotou, setEsgotou] = useState(false);
  const conferiu = useRef(false);

  useEffect(() => {
    if (pagamentoId && !conferiu.current) {
      conferiu.current = true;
      conferirPagamento(pedidoId, pagamentoId)
        .then(() => router.refresh())
        .catch(() => undefined);
    }
    const inicio = Date.now();
    const relogio = setInterval(() => {
      if (Date.now() - inicio > LIMITE_MS) {
        setEsgotou(true);
        clearInterval(relogio);
        return;
      }
      router.refresh();
    }, INTERVALO_MS);
    return () => clearInterval(relogio);
  }, [pedidoId, pagamentoId, router]);

  return (
    <div role="status" aria-live="polite">
      {esgotou ? (
        <p className="text-secundario">
          Ainda não recebemos a confirmação. Pix costuma levar poucos minutos; boleto, até 3 dias úteis. O curso aparece
          em Cursos assim que o pagamento for confirmado.
        </p>
      ) : (
        <p className="font-medium">
          Confirmando seu pagamento… <span className="font-normal text-secundario">Esta página atualiza sozinha.</span>
        </p>
      )}
    </div>
  );
}
