"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";

/**
 * Janela de confirmação/escolha com o <dialog> nativo: prende o foco, fecha no
 * Esc e devolve o foco a quem abriu (acessível sem biblioteca extra).
 */
export function Dialogo({
  aberto,
  aoFechar,
  titulo,
  children,
  largo = false,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  children: ReactNode;
  largo?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={aoFechar}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-cartao p-0 text-tinta shadow-flutuante backdrop:bg-floresta/50 ${
        largo ? "max-w-5xl" : "max-w-lg"
      }`}
    >
      {aberto ? (
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={id} className="font-serif text-[22px] font-semibold leading-tight">
              {titulo}
            </h2>
            <button
              type="button"
              onClick={aoFechar}
              aria-label="Fechar janela"
              className="-mt-1 -mr-1 flex size-10 shrink-0 items-center justify-center rounded-full text-[22px] hover:bg-hover"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
