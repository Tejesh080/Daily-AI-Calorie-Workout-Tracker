// Beside the page: fetches the numbers of one person and unpacks them, so that nothing on the screen waits for it.
import { readBody, readSkin } from '../../../src/body.worker';

self.onmessage = async (e: MessageEvent<string>) => {
  try {
    const f = (await (await fetch(e.data)).json()) as { body: string; bones: string },
      raw = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
      s = readSkin(raw(f.bones), readBody(raw(f.body)));
    postMessage(s, { transfer: [s.points, s.bones, s.faces] });
  } catch {
    postMessage(null);
  }
};
