import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@tag/shared';

/** The single connection shared by the whole client. Connects to the page's own origin. */
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io();
