import type { PlayerResult } from '@tag/shared';
import { portrait } from '../art/avatars.ts';
import { h } from './dom.ts';

export interface ResultsActions {
  playAgain(): void;
  toLobby(): void;
  leave(): void;
}

export class ResultsUI {
  readonly element: HTMLElement;
  private readonly again: HTMLButtonElement;
  private readonly hint = h('p', { className: 'hint' });

  constructor(results: readonly PlayerResult[], selfId: string, actions: ResultsActions) {
    const winners = results.filter((r) => r.rank === 1);
    const headline =
      winners.length === 1 ? `${winners[0]!.nickname} wins!` : `Tie: ${winners.map((w) => w.nickname).join(' and ')}`;

    const rows = results.map((r) => {
      const face = portrait(r.avatar, r.color, 72);
      face.className = 'face';
      const name = h('span', { className: 'who' }, face, r.id === selfId ? `${r.nickname} (you)` : r.nickname);
      const cells = [`${r.rank}`, name, `${r.score}`, `${r.tags}`, `${r.boxes}`, `${r.survivedSec}s`];
      return h('tr', {}, ...cells.map((cell) => h('td', {}, cell)));
    });
    const head = h('tr', {}, ...['#', 'Player', 'Score', 'Tags', 'Boxes', 'Not IT'].map((t) => h('th', {}, t)));

    this.again = h('button', { className: 'primary', onclick: actions.playAgain }, 'Play Again');
    this.element = h(
      'section',
      { className: 'panel wide results' },
      h('h2', { className: 'winner' }, headline),
      h('table', {}, head, ...rows),
      this.hint,
      this.again,
      h('button', { onclick: actions.toLobby }, 'Return to Lobby'),
      h('button', { className: 'quiet', onclick: actions.leave }, 'Leave Room'),
    );
  }

  /** The host can change while the results are showing. */
  update(isHost: boolean, playerCount: number): void {
    this.again.hidden = !isHost;
    this.again.disabled = playerCount < 2;
    this.hint.textContent = !isHost
      ? 'The host can start another match.'
      : playerCount < 2
        ? 'Waiting for more players.'
        : '';
  }
}
