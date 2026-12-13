import { socket } from './SocketClient.ts';

/** Reports the server connection as a short label. Returns a function that stops reporting. */
export function watchConnection(report: (label: string) => void): () => void {
  let stopped = false;
  const ping = () => {
    if (!socket.connected) return;
    socket.emit('ping-check', Date.now(), ({ clientTime }) => {
      // A reply can arrive after the screen that wanted it is gone.
      if (!stopped) report(`Server: ${Date.now() - clientTime} ms`);
    });
  };
  const lost = () => report('Server unreachable, retrying…');

  socket.on('connect', ping);
  socket.on('disconnect', lost);
  socket.on('connect_error', lost);
  const timer = window.setInterval(ping, 2000);
  report('Connecting…');
  ping();

  return () => {
    stopped = true;
    window.clearInterval(timer);
    socket.off('connect', ping);
    socket.off('disconnect', lost);
    socket.off('connect_error', lost);
  };
}
