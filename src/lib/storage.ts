/**
 * Small things remembered in this browser: the host key of rooms created here
 * and the division a participant last sent from. Storage can be unavailable
 * (private mode, blocked cookies), so every access is guarded.
 */

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Nothing to do: the app works without it.
  }
}

export const hostKeys = {
  get: (code: string) => read(`meridian:host:${code}`),
  set: (code: string, key: string) => write(`meridian:host:${code}`, key),
};

export interface Sender {
  division: string;
  author: string;
}

export const sender = {
  get(code: string): Sender | null {
    const raw = read(`meridian:sender:${code}`);
    if (!raw) return null;
    try {
      const value = JSON.parse(raw) as Partial<Sender>;
      return { division: String(value.division ?? ""), author: String(value.author ?? "") };
    } catch {
      return null;
    }
  },
  set: (code: string, value: Sender) => write(`meridian:sender:${code}`, JSON.stringify(value)),
};
