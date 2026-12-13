import { fileURLToPath } from 'node:url';
import { SERVER_PORT } from '@tag/shared';
import { createGameServer } from './app.ts';

// In development the port is fixed (Vite proxies to it, and tools may set PORT for the web page)
// and Vite serves the page. A deployed server uses the host's PORT and serves the built client.
const dev = process.argv.includes('--dev');
const port = dev ? SERVER_PORT : Number(process.env.PORT) || SERVER_PORT;
const staticDir = dev ? undefined : fileURLToPath(new URL('../../client/dist', import.meta.url));

const { httpServer, io, games } = createGameServer({ staticDir });
httpServer.listen(port, () => console.log(`TAG server listening on http://localhost:${port}`));

// Hosts stop a server with a signal: tell browsers at once, instead of leaving them to time out.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    games.stopAll();
    void io.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
