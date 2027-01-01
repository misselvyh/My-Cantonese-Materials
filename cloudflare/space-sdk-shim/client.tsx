/* Local replacement for the private `@hatch/space-sdk/client` entry,
 * used ONLY by the Cloudflare Workers + D1 deployment (see
 * cloudflare/README-DEPLOY.md). Implements exactly what the client
 * imports: createActionClient (typed RPC over POST /api/actions),
 * spaceQueryClient, SafeAreaTopScrim, ApiRequest/ApiResponse.
 */
import { QueryClient } from "@tanstack/react-query";
import type { z } from "zod";

export const spaceQueryClient = new QueryClient();

export function SafeAreaTopScrim({
  backgroundColor,
}: {
  backgroundColor?: string;
}) {
  return (
    <div
      aria-hidden="true"
      style={{
        height: "env(safe-area-inset-top, 0px)",
        background: backgroundColor,
      }}
    />
  );
}

type AnyAction = { request: z.ZodType; response: z.ZodType };

export type ApiRequest<T, K extends keyof T> = T[K] extends AnyAction
  ? z.input<T[K]["request"]>
  : never;
export type ApiResponse<T, K extends keyof T> = T[K] extends AnyAction
  ? z.output<T[K]["response"]>
  : never;

export type ActionClient<T> = {
  [K in keyof T]: (args: ApiRequest<T, K>) => Promise<ApiResponse<T, K>>;
};

/** Typed RPC client: every property call POSTs {action, args} to the
 * Worker's /api/actions endpoint and resolves with the action's
 * return value. Server errors surface as Error(message), the same
 * shape the app already handles. */
export function createActionClient<T>(): ActionClient<T> {
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop !== "string") return undefined;
        return async (args: unknown) => {
          const res = await fetch("/api/actions", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: prop, args: args ?? {} }),
          });
          let payload: { result?: unknown; error?: string } = {};
          try {
            payload = (await res.json()) as typeof payload;
          } catch {
            // Non-JSON response: fall through to the status error.
          }
          if (!res.ok) {
            throw new Error(
              payload.error || `Request failed (HTTP ${res.status}).`,
            );
          }
          return payload.result;
        };
      },
    },
  ) as ActionClient<T>;
}
