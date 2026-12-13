import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { RECONNECT_GRACE_MS } from '@tag/shared';
import { GameManager } from './game/GameManager.ts';
import { RoomManager } from './rooms/RoomManager.ts';
import { staticFiles } from './static.ts';
import { Sessions } from './rooms/Sessions.ts';
import { registerSocketHandlers, type GameServer } from './socket/SocketHandlers.ts';

/** Builds the game server without listening, so tests can run it on a free port. */
export function createGameServer({
  countdownMs,
  durationSec,
  staticDir,
  graceMs = RECONNECT_GRACE_MS,
}: { countdownMs?: number; durationSec?: number; staticDir?: string; graceMs?: number } = {}) {
  const serveFile = staticDir ? staticFiles(staticDir) : undefined;
  const httpServer = createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (serveFile) return void serveFile(req, res);
    res.writeHead(404).end();
  });

  // No CORS setup: in development the Vite server proxies /socket.io, so the browser sees one origin.
  const io: GameServer = new Server(httpServer, {
    // Notice a dead connection within seconds, so others see it and the player can return.
    pingInterval: 5000,
    pingTimeout: 8000,
    maxHttpBufferSize: 10_000, // game messages are tiny; reject oversized ones
  });
  const rooms = new RoomManager();
  const games = new GameManager(io, countdownMs, durationSec);
  const services = { io, rooms, games, sessions: new Sessions<Parameters<typeof registerSocketHandlers>[1]>(), graceMs };
  io.on('connection', (socket) => registerSocketHandlers(services, socket));

  return { httpServer, io, rooms, games };
}
