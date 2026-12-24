import type { ICONES } from "@app/validators";

// Ícones dos blocos (traço simples, 24×24). Desenhados aqui: nenhum ícone vem do painel.
type NomeIcone = (typeof ICONES)[number][0];

const TRACOS: Record<NomeIcone, string[]> = {
  livro: ["M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z", "M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"],
  video: ["M3 6h13v12H3z", "M16 10l5-3v10l-5-3"],
  questao: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M9.2 9.3a3 3 0 0 1 5.6 1.2c0 2-2.8 2.5-2.8 4", "M12 17.5h.01"],
  relogio: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 7v5l3 2"],
  grafico: ["M4 20V4", "M4 20h16", "M8 16v-4", "M12 16V8", "M16 16v-6"],
  alvo: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M12 12h.01"],
  certificado: ["M4 4h16v11H4z", "M8 8h8", "M8 11h5", "M14 15l-1.5 6 2.5-1.5 2.5 1.5L16 15"],
  professor: ["M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4 21a8 8 0 0 1 16 0"],
  celular: ["M7 2h10v20H7z", "M11 18h2"],
  escudo: ["M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z", "M9 12l2 2 4-4"],
  estrela: ["M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"],
  calendario: ["M4 5h16v16H4z", "M4 10h16", "M8 3v4", "M16 3v4"],
  pdf: ["M6 2h9l5 5v15H6z", "M14 2v6h6", "M9 14h6", "M9 17h4"],
  conversa: ["M4 5h16v11H9l-5 4z"],
  check: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M8 12l3 3 5-6"],
  foguete: ["M12 15l-3-3c1-4 4-8 10-9-1 6-5 9-9 10z", "M9 12l-4 1 2-4h4", "M12 15l-1 4 4-2v-4", "M6 18l-2 2"],
};

export function Icone({ nome, className = "size-6" }: { nome: string; className?: string }) {
  const tracos = TRACOS[nome as NomeIcone] ?? TRACOS.check;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {tracos.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
