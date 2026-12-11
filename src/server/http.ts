/**
 * Tiny HTTP server for the viewer: static files + JSON API + server-sent events for live reload.
 * Runs inside the MCP process. If the port is taken (another agent already started one),
 * we just skip it: both processes share the same canvas folder, so the running viewer still updates.
 */
import { createServer, type ServerResponse } from "node:http";
import { watch } from "node:fs";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { canvasDir, getCanvas, listCanvases, saveCanvas } from "../core/store.js";

export const PORT = Number(process.env.STUDY_CANVAS_PORT ?? 4747);
export const viewerUrl = (id?: string) => `http://localhost:${PORT}/${id ? `#${encodeURIComponent(id)}` : ""}`;

const viewerDist = join(dirname(fileURLToPath(import.meta.url)), "../../viewer/dist");
const types: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json",
};

const json = (res: ServerResponse, code: number, body: unknown) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

export function startHttp() {
  const clients = new Set<ServerResponse>();
  mkdirSync(canvasDir(), { recursive: true });
  let timer: NodeJS.Timeout | undefined;
  watch(canvasDir(), (_evt, file) => {
    if (!file?.endsWith(".json")) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const c of clients) c.write(`data: ${JSON.stringify({ file })}\n\n`);
    }, 80);
  });

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const p = url.pathname;
    try {
      if (p === "/api/events") {
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
        res.write(": hi\n\n");
        clients.add(res);
        req.on("close", () => clients.delete(res));
        return;
      }
      if (p === "/api/canvases") return json(res, 200, await listCanvases());
      const m = p.match(/^\/api\/canvases\/([^/]+)(\/positions)?$/);
      if (m) {
        const c = await getCanvas(decodeURIComponent(m[1]));
        if (!c) return json(res, 404, { error: "not found" });
        if (req.method === "PUT" && m[2]) {
          let body = "";
          for await (const chunk of req) body += chunk;
          const { positions = {}, direction } = JSON.parse(body) as {
            positions?: Record<string, { x: number; y: number } | null>;
            direction?: "h" | "v";
          };
          if (direction === "h" || direction === "v") c.direction = direction;
          for (const n of c.nodes) {
            if (n.id in positions) {
              const pos = positions[n.id];
              if (pos) n.position = pos; else delete n.position;
            }
          }
          await saveCanvas(c);
          return json(res, 200, { ok: true });
        }
        return json(res, 200, c);
      }
      // static viewer
      const rel = normalize(p === "/" ? "/index.html" : p).replace(/^(\.\.[/\\])+/, "");
      try {
        const body = await readFile(join(viewerDist, rel));
        res.writeHead(200, { "content-type": types[extname(rel)] ?? "application/octet-stream" });
        res.end(body);
      } catch {
        try {
          res.writeHead(200, { "content-type": "text/html" });
          res.end(await readFile(join(viewerDist, "index.html")));
        } catch {
          res.end("<p>Viewer not built yet. Run <code>npm run build</code>.</p>");
        }
      }
    } catch (e) {
      json(res, 500, { error: (e as Error).message });
    }
  });

  server.on("error", (e: NodeJS.ErrnoException) => {
    if (e.code === "EADDRINUSE") console.error(`[study-canvas] port ${PORT} busy, assuming another instance serves the viewer`);
    else console.error("[study-canvas] http error", e);
  });
  server.listen(PORT, "127.0.0.1", () => console.error(`[study-canvas] viewer at ${viewerUrl()}`));
  return server;
}
