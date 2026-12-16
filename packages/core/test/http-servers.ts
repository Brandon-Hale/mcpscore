import { createServer, type IncomingMessage, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { ListToolsRequestSchema, type Tool } from "@modelcontextprotocol/sdk/types.js";

const TOOLS: Tool[] = [
  {
    name: "echo",
    description: "Returns the text it is given, unchanged, for testing connectivity.",
    inputSchema: { type: "object", properties: { text: { type: "string", description: "Text to echo" } } },
    annotations: { readOnlyHint: true },
  },
];

function mcpServer(): Server {
  const server = new Server({ name: "http-fixture", version: "1.0.0" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
  return server;
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export interface RunningServer {
  baseUrl: string;
  close(): Promise<void>;
}

function listen(http: HttpServer): Promise<RunningServer> {
  return new Promise((resolve) =>
    http.listen(0, "127.0.0.1", () => {
      const { port } = http.address() as AddressInfo;
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => { http.closeAllConnections(); http.close(() => done()); }),
      });
    }),
  );
}

/** Streamable HTTP server at /mcp only; every other path is 404. */
export function startStreamableServer(): Promise<RunningServer> {
  return listen(
    createServer(async (req, res) => {
      if (new URL(req.url ?? "/", "http://x").pathname !== "/mcp") return void res.writeHead(404).end();
      const server = mcpServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => void server.close());
      await server.connect(transport);
      await transport.handleRequest(req, res, req.method === "POST" ? await readJson(req) : undefined);
    }),
  );
}

/** Legacy SSE server at /sse (with messages posted to /messages); every other path is 404. */
export function startSseServer(): Promise<RunningServer> {
  const sessions = new Map<string, SSEServerTransport>();
  return listen(
    createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://x");
      if (req.method === "GET" && url.pathname === "/sse") {
        const transport = new SSEServerTransport("/messages", res);
        sessions.set(transport.sessionId, transport);
        res.on("close", () => sessions.delete(transport.sessionId));
        await mcpServer().connect(transport);
        return;
      }
      const session = sessions.get(url.searchParams.get("sessionId") ?? "");
      if (req.method === "POST" && url.pathname === "/messages" && session) {
        await session.handlePostMessage(req, res);
        return;
      }
      res.writeHead(404).end();
    }),
  );
}
