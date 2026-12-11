#!/usr/bin/env node
// Eigener MCP-Server (stdio) mit dem Tool "app_status":
// fragt GET /health der laufenden Express-App ab.
// Wichtig: stdout gehört dem MCP-Protokoll – Logausgaben nur über console.error.

const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');

const APP_URL = process.env.APP_URL || 'http://localhost:3000';
const TIMEOUT_MS = 3000;

async function holeStatus(baseUrl = APP_URL) {
  const url = new URL('/health', baseUrl).toString();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body = await res.json().catch(() => null);
    return { erreichbar: true, url, httpStatus: res.status, antwort: body };
  } catch (err) {
    const fehler =
      err.name === 'TimeoutError'
        ? `Timeout nach ${TIMEOUT_MS} ms`
        : err.cause?.code === 'ECONNREFUSED'
          ? 'Verbindung abgelehnt – läuft die App (npm start)?'
          : err.cause?.message || err.message;
    return { erreichbar: false, url, fehler };
  }
}

function createServer({ appUrl = APP_URL } = {}) {
  const server = new McpServer({ name: 'claude-poc-app', version: '1.0.0' });

  server.registerTool(
    'app_status',
    {
      title: 'Status der claude-poc-App',
      description:
        'Fragt GET /health der laufenden claude-poc-Express-App ab (Standard http://localhost:3000, ' +
        'änderbar über die Umgebungsvariable APP_URL) und liefert Erreichbarkeit, HTTP-Status, Uptime und Zeitstempel.',
      inputSchema: {},
    },
    async () => {
      const status = await holeStatus(appUrl);
      return {
        content: [{ type: 'text', text: JSON.stringify(status, null, 2) }],
        isError: !status.erreichbar,
      };
    }
  );

  return server;
}

async function main() {
  const server = createServer();
  await server.connect(new StdioServerTransport());
  console.error(`MCP-Server claude-poc-app läuft (stdio), App-URL: ${APP_URL}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('MCP-Server konnte nicht starten:', err);
    process.exit(1);
  });
}

module.exports = { createServer, holeStatus };
