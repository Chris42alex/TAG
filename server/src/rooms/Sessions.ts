import { randomUUID } from 'node:crypto';

/**
 * Lets a player who lost their connection prove who they were. Player ids are visible to
 * everyone in a room, so returning requires a secret token that only that player was sent.
 */
export class Sessions<Connection> {
  private readonly players = new Map<string, string>();
  private readonly tokens = new Map<string, string>();
  private readonly connections = new Map<string, Connection>();
  private readonly timers = new Map<string, NodeJS.Timeout>();

  issue(playerId: string, connection: Connection): string {
    this.revoke(playerId);
    const token = randomUUID();
    this.players.set(token, playerId);
    this.tokens.set(playerId, token);
    this.connections.set(playerId, connection);
    return token;
  }

  lookup(token: unknown): string | undefined {
    return typeof token === 'string' ? this.players.get(token) : undefined;
  }

  connectionOf(playerId: string): Connection | undefined {
    return this.connections.get(playerId);
  }

  attach(playerId: string, connection: Connection): void {
    clearTimeout(this.timers.get(playerId));
    this.timers.delete(playerId);
    this.connections.set(playerId, connection);
  }

  /** The connection is gone: run `expire` unless the player returns in time. */
  hold(playerId: string, graceMs: number, expire: () => void): void {
    this.connections.delete(playerId);
    clearTimeout(this.timers.get(playerId));
    this.timers.set(playerId, setTimeout(expire, graceMs).unref());
  }

  revoke(playerId: string): void {
    clearTimeout(this.timers.get(playerId));
    this.timers.delete(playerId);
    this.connections.delete(playerId);
    const token = this.tokens.get(playerId);
    if (token) this.players.delete(token);
    this.tokens.delete(playerId);
  }
}
