// Nome do cookie da sessão. Em produção (https) usa o prefixo __Host-: o
// navegador só aceita o cookie se vier com Secure, Path=/ e sem Domain, o que
// impede um subdomínio de plantar ou sobrescrever a sessão.
export const COOKIE_SEGURO = (process.env.BETTER_AUTH_URL ?? "").startsWith("https://");
export const NOME_COOKIE_SESSAO = COOKIE_SEGURO ? "__Host-sessao" : "sessao";
