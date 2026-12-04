import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { createArsipHubApp, parseCookieHeader, type RoleId } from './serverApp.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AuthedWebSocket extends WebSocket {
  roleId?: RoleId;
}

async function startServer() {
  const { app, archiveStore, verifySessionToken, setBroadcaster } = createArsipHubApp();

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  setBroadcaster((payload: Record<string, unknown>, filterFn?: (roleId: RoleId) => boolean) => {
    const serialized = JSON.stringify(payload);
    for (const rawClient of wss.clients) {
      const client = rawClient as AuthedWebSocket;
      if (client.readyState !== WebSocket.OPEN) continue;
      if (filterFn && (!client.roleId || !filterFn(client.roleId))) continue;
      client.send(serialized);
    }
  });

  wss.on('connection', (rawWs, req) => {
    const ws = rawWs as AuthedWebSocket;
    try {
      const parsedUrl = new URL(req.url || '/', 'http://localhost');
      const queryToken = parsedUrl.searchParams.get('token') || '';
      const cookieToken = parseCookieHeader(req.headers.cookie).arsiphub_session || '';
      const token = queryToken || cookieToken;
      const session = token ? verifySessionToken(token) : null;
      if (!session) {
        ws.close(4001, 'Unauthorized');
        return;
      }

      ws.roleId = session.roleId;
      ws.send(
        JSON.stringify({
          type: 'connected',
          roleId: session.roleId,
          totalRecords: archiveStore.records.length,
        })
      );
    } catch {
      ws.close(4001, 'Unauthorized');
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`ArsipHub server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ArsipHub server:', err);
  process.exit(1);
});
