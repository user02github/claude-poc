const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const app = require('../index');
const { createServer } = require('../mcp/app-status');

// Verbindet einen MCP-Client im Speicher mit dem MCP-Server (ohne stdio/Prozess)
async function verbinde(appUrl) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createServer({ appUrl });
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return { client, server };
}

describe('MCP-Server claude-poc-app', () => {
  let http;
  let baseUrl;

  before(async () => {
    http = app.listen(0);
    await new Promise((resolve) => http.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${http.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => http.close(resolve));
  });

  test('bietet das Tool app_status an', async () => {
    const { client, server } = await verbinde(baseUrl);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name), ['app_status']);
    await client.close();
    await server.close();
  });

  test('app_status liefert den /health-Status der laufenden App', async () => {
    const { client, server } = await verbinde(baseUrl);
    const result = await client.callTool({ name: 'app_status', arguments: {} });
    assert.notEqual(result.isError, true);

    const status = JSON.parse(result.content[0].text);
    assert.equal(status.erreichbar, true);
    assert.equal(status.httpStatus, 200);
    assert.equal(status.antwort.status, 'ok');
    assert.equal(typeof status.antwort.uptime, 'number');
    await client.close();
    await server.close();
  });

  test('app_status meldet isError, wenn die App nicht erreichbar ist', async () => {
    // Port 1 ist praktisch nie belegt -> Verbindung wird abgelehnt
    const { client, server } = await verbinde('http://127.0.0.1:1');
    const result = await client.callTool({ name: 'app_status', arguments: {} });
    assert.equal(result.isError, true);

    const status = JSON.parse(result.content[0].text);
    assert.equal(status.erreichbar, false);
    assert.ok(status.fehler);
    await client.close();
    await server.close();
  });
});
