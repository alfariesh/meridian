import type { ApiError } from "../shared/types.ts";

const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

/** An error the client is meant to see. Anything else becomes a generic 500. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

export function fail(status: number, message: string, code?: string): never {
  throw new HttpError(status, message, code);
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    fail(400, "The request body must be valid JSON.", "bad_json");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    fail(400, "The request body must be a JSON object.", "bad_json");
  }
  return body as Record<string, unknown>;
}

/** Wraps a handler so thrown HttpErrors turn into clean JSON responses. */
export function handle(fn: (req: Request, params: Record<string, string | undefined>) => Promise<Response>) {
  return async (req: Request, context: { params?: Record<string, string | undefined> }) => {
    try {
      return await fn(req, context.params ?? {});
    } catch (err) {
      if (err instanceof HttpError) {
        const body: ApiError = { error: err.message, code: err.code };
        return json(body, err.status);
      }
      console.error("Unhandled error", err);
      const body: ApiError = {
        error: "Something went wrong on our side. Please try again.",
        code: "internal",
      };
      return json(body, 500);
    }
  };
}
