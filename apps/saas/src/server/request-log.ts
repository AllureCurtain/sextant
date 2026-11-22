import type { Context } from "hono";
import { matchedRoutes } from "hono/route";

export function requestLogEntry(context: Context, requestId: string, revision: string) {
  const route = matchedRoutes(context).find((match) => match.method === context.req.method);
  return { requestId, path: route?.path ?? "unmatched", status: context.res.status, revision };
}
