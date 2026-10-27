/**
 * O vídeo da aula. O endereço é montado aqui a partir do id (nunca de um link
 * colado): só youtube-nocookie entra no iframe, e a CSP (frame-src) só libera ele.
 * O Referer de origem é obrigatório para o YouTube aceitar tocar fora do site deles.
 */
export function VideoYoutube({
  videoId,
  titulo,
  className = "",
}: {
  videoId: string;
  titulo: string;
  className?: string;
}) {
  return (
    <iframe
      src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&modestbranding=1&playsinline=1`}
      title={`Vídeo: ${titulo}`}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
      className={`aspect-video w-full rounded-lg border-0 bg-black ${className}`}
    />
  );
}
