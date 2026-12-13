# Deploying TAG

One Node process serves both the game page and the realtime server, so there is nothing to
configure between a frontend and a backend.

## What the host must support

- Node.js 22.12 or newer
- A long-running process (not serverless functions)
- WebSockets
- **Exactly one instance.** Rooms live in memory, so a second instance would not see them,
  and a restart or redeploy ends every match.

## Commands

| Step | Command |
|---|---|
| Build | `npm ci --include=dev && npm run build` |
| Start | `npm start` |
| Health check path | `/health` |

The server listens on the `PORT` environment variable (3001 if unset). Serve it over HTTPS;
"Copy code" needs it, and the game connects to whatever address the page came from.

## Try the production build locally

    npm run build
    npm start

Then open http://localhost:3001.

## Check after deploying

1. Open the address on a computer and on a phone using mobile data.
2. Create a room on one, join from the other, and play a full match.
3. In the browser's network tools, confirm `socket.io` is using a WebSocket.
