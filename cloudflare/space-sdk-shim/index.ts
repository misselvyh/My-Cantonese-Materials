/* Local replacement for the private `@hatch/space-sdk` server entry,
 * used ONLY by the Cloudflare Workers + D1 deployment (see
 * cloudflare/README-DEPLOY.md). It implements exactly the surface
 * server/src/actions.ts imports — defineAction, z, ActionsModule,
 * Ctx — so the application code is byte-identical between the Muse
 * space and the Cloudflare deployment. The real runtime behaviour
 * (D1 database, blob storage, AI inference, viewer) is provided by
 * cloudflare/worker/index.ts, which builds the Ctx for each request.
 */
import { z } from "zod";
import type { DrizzleD1Database } from "drizzle-orm/d1";

export { z };

export interface Viewer {
  source: string;
  userId?: string;
  museId?: string;
  isOwner?: boolean;
  onBehalfOf?: { museId?: string } | null;
}

export interface Ctx {
  /** No verified Muse viewer on Cloudflare: always null. Guests keep
   * device-local progress; signed-in accounts (authToken) get their
   * server progress and admin rights exactly as in Muse. */
  viewer: Viewer | null;
  /** Drizzle database handle (D1 on Cloudflare). The generic mirrors
   * the Muse SDK call shape `ctx.db<typeof schema>()`. */
  db<T extends Record<string, unknown> = Record<string, never>>(): DrizzleD1Database<T>;
  blobs: {
    put(
      key: string,
      data: ArrayBuffer | Uint8Array,
      opts?: { contentType?: string },
    ): Promise<void>;
    getUrl(key: string): Promise<string>;
  };
  inference: {
    complete<T>(
      prompt: string,
      opts: {
        schema: z.ZodType<T>;
        system?: string;
        timeout_secs?: number;
      },
    ): Promise<T>;
  };
}

export interface ActionDef<
  ReqSchema extends z.ZodType = z.ZodType,
  ResSchema extends z.ZodType = z.ZodType,
> {
  description?: string;
  request: ReqSchema;
  response: ResSchema;
  handler: (
    ctx: Ctx,
    args: z.infer<ReqSchema>,
  ) => Promise<z.infer<ResSchema>> | z.infer<ResSchema>;
}

export type ActionsModule = Record<string, ActionDef>;

/** Identity function: keeps the request/response schemas and the
 * handler together so the Worker can validate and dispatch. */
export function defineAction<
  ReqSchema extends z.ZodType,
  ResSchema extends z.ZodType,
>(def: ActionDef<ReqSchema, ResSchema>): ActionDef<ReqSchema, ResSchema> {
  return def;
}
