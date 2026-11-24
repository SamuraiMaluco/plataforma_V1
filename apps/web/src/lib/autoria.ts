// Autoria mostrada ao aluno: nome e foto (se houver) de quem criou.

export type Autor = { id: string; nome: string; foto: string | null };

/** Endereço da foto; o pedaço da chave na URL muda quando a foto muda (cache). */
export const urlFoto = (usuarioId: string, fotoChave: string | null) =>
  fotoChave ? `/fotos/${encodeURIComponent(usuarioId)}?v=${fotoChave.slice(0, 8)}` : null;

export const autorDe = (u: { id: string; name: string; fotoChave: string | null } | null | undefined): Autor | null =>
  u ? { id: u.id, nome: u.name, foto: urlFoto(u.id, u.fotoChave) } : null;

/** Campos para o select do Prisma. */
export const SELECT_AUTOR = { select: { id: true, name: true, fotoChave: true } } as const;
