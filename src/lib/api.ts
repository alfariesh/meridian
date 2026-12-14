import type { FeedPage, NewSignal, Recap, Room, RoomSnapshot, Signal } from "../../shared/types.ts";

/** An error returned by the API, with a message that is safe to show. */
export class ApiFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: { ...(init?.body ? { "content-type": "application/json" } : {}), ...init?.headers },
    });
  } catch {
    throw new ApiFailure("You seem to be offline. Check your connection and try again.", 0, "offline");
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: handled below as a generic failure.
  }

  if (!response.ok) {
    const data = body as { error?: string; code?: string } | null;
    const message =
      data?.error ??
      (response.status === 429
        ? "Too many requests from this network. Wait a moment and try again."
        : "Something went wrong. Please try again.");
    throw new ApiFailure(
      message,
      response.status,
      data?.code ?? (response.status === 429 ? "rate_limited" : undefined),
    );
  }
  return body as T;
}

export interface CreatedRoom {
  room: Room;
  hostKey: string;
}

export interface RecapResult {
  recap: Recap;
  cached: boolean;
  notice: string | null;
}

export const api = {
  createRoom: (input: { org: string; year: number; divisions: string[] }) =>
    request<CreatedRoom>("/api/rooms", { method: "POST", body: JSON.stringify(input) }),

  createDemo: () => request<CreatedRoom>("/api/demo", { method: "POST" }),

  snapshot: (code: string) => request<RoomSnapshot>(`/api/rooms/${code}`),

  feed: (code: string, after: number, signal?: AbortSignal) =>
    request<FeedPage>(`/api/rooms/${code}/feed?after=${after}`, { signal }),

  sendSignal: (code: string, input: NewSignal) =>
    request<{ signal: Signal }>(`/api/rooms/${code}/signals`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  removeSignal: (code: string, seq: number, hostKey: string) =>
    request<{ ok: true }>(`/api/rooms/${code}/signals/${seq}`, {
      method: "DELETE",
      headers: { "x-host-key": hostKey },
    }),

  recap: (code: string) => request<RecapResult>(`/api/rooms/${code}/recap`, { method: "POST" }),
};
