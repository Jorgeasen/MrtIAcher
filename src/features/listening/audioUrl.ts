/** `audio` es una ruta relativa a la raíz pública (p. ej. `content-audio/b1/<id>.opus`). */
export function audioUrl(audio: string): string {
  return `${import.meta.env.BASE_URL}${audio.replace(/^\//, '')}`;
}
