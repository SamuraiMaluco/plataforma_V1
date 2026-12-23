import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/source-serif-4/opsz.css";
import "./globals.css";
import type { Metadata } from "next";
import { DESCRICAO_APP, NOME_APP } from "@/lib/marca";

const urlBase = process.env.BETTER_AUTH_URL;

export const metadata: Metadata = {
  title: { default: NOME_APP, template: `%s · ${NOME_APP}` },
  description: DESCRICAO_APP,
  ...(urlBase ? { metadataBase: new URL(urlBase) } : {}),
  openGraph: { type: "website", locale: "pt_BR", siteName: NOME_APP, title: NOME_APP, description: DESCRICAO_APP },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: extensões do navegador (modo escuro, barras de rolagem)
    // mexem no style e na classe do <html> antes do React carregar. Vale só para os
    // atributos desta tag; os filhos continuam conferidos normalmente.
    <html lang="pt-BR" className="h-full" suppressHydrationWarning>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
