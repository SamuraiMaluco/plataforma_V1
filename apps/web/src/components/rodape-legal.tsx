import Link from "next/link";

/** Links de Termos, Privacidade e Cookies nas telas públicas. */
export function RodapeLegal({ sobreClaro = false }: { sobreClaro?: boolean }) {
  const cor = sobreClaro ? "text-secundario [&_a:hover]:text-tinta" : "text-white/70 [&_a:hover]:text-white";
  return (
    <footer className={`mx-auto w-full max-w-5xl px-5 py-4 text-[13px] ${cor}`}>
      <nav aria-label="Documentos" className="flex flex-wrap gap-x-5 gap-y-1">
        <Link href="/termos">Termos de uso</Link>
        <Link href="/privacidade">Privacidade</Link>
        <Link href="/cookies">Cookies</Link>
      </nav>
    </footer>
  );
}
