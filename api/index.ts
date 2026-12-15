import type { IncomingMessage, ServerResponse } from "node:http";
import { createApp } from "../server.ts";

type ExpressApp = Awaited<ReturnType<typeof createApp>>;

let appPromise: Promise<ExpressApp> | null = null;

function getApp(): Promise<ExpressApp> {
  if (!appPromise) {
    appPromise = createApp().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
) {
  try {
    const app = await getApp();
    app(req as never, res as never);
  } catch (err) {
    if (process.env.NODE_ENV !== "production") console.warn(err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
    }
    if (!res.writableEnded) {
      res.end(JSON.stringify({ error: "Server gagal memulai." }));
    }
  }
}
