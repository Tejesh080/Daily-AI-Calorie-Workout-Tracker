// Technique videos. Inside the Android app the WebView's own address (https://localhost) is not one YouTube
// accepts as an embedder, so the app loads a small relay page from the website, which embeds the player.
const YT_ID = /^[A-Za-z0-9_-]{6,20}$/;

export const RELAY_ORIGIN: string = (import.meta.env?.VITE_RELAY_ORIGIN as string | undefined) ?? 'https://calsandreps.vercel.app';

/** The iframe address for a technique video, or '' when the id is not a valid YouTube id. */
export function videoSrc(id: string, native: boolean, relayOrigin = RELAY_ORIGIN): string {
  if (!YT_ID.test(id)) return '';
  if (native) return `${relayOrigin}/yt.html?v=${id}`;
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
}
