/**
 * `audio` es una ruta relativa a la raíz pública (p. ej. `content-audio/b1/<id>.opus`).
 * `?v=` lleva los 8 primeros caracteres del `scriptHash`: al regenerar una grabación cambia la URL,
 * así que la caché CacheFirst del service worker (que casa por ruta) no sirve la versión vieja.
 */
export function audioUrl(audio: string, scriptHash: string): string {
  return `${import.meta.env.BASE_URL}${audio.replace(/^\//, '')}?v=${scriptHash.slice(0, 8)}`;
}

/**
 * Plain GET of a recording (no Range, no HEAD). Through the service worker's CacheFirst route it
 * stores a full 200 response, so the file is available offline; returns whether it answered OK.
 */
export async function fetchAudio(url: string): Promise<boolean> {
  const response = await fetch(url);
  void response.body?.cancel().catch(() => undefined);
  return response.ok;
}
