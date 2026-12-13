import type Phaser from 'phaser';
import { play, unlockSound } from '../audio/Sound.ts';
import type { PlayerResult, RoomState } from '@tag/shared';
import { PracticeSession, type ArenaSession } from '../game/ArenaSession.ts';
import { jumpButton } from '../game/input/touchJump.ts';
import { GameClient } from '../networking/GameClient.ts';
import { RoomClient } from '../networking/RoomClient.ts';
import { abilityButton } from './AbilityButton.ts';
import { h } from './dom.ts';
import { LobbyUI } from './LobbyUI.ts';
import { mainMenu } from './MainMenu.ts';
import { soundControls } from './SettingsPanel.ts';
import { ResultsUI } from './ResultsUI.ts';

const loadGame = () => import('../game/createGame.ts');

/** Switches between the menu, the lobby and the game canvas. */
export function startApp(screen: HTMLElement, toast: HTMLElement): void {
  const banner = h('div', { className: 'banner', role: 'status', hidden: true }, 'Connection lost. Reconnecting…');
  document.body.append(banner);
  let lobby: LobbyUI | null = null;
  /** Set while the arena is on screen; `match` is absent in practice. */
  let arena: { game?: Phaser.Game; hud: HTMLElement; match?: GameClient; cleanup: (() => void)[] } | null = null;
  let results: ResultsUI | null = null;
  let latest: { state: RoomState; playerId: string } | null = null;
  let toastTimer = 0;

  const notice = (message: string) => {
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toast.hidden = true), 3500);
  };

  const showMenu = () => {
    banner.hidden = true;
    closeArena();
    lobby = null;
    results = null;
    latest = null;
    screen.replaceChildren(
      mainMenu({
        create: (name) => rooms.create(name),
        join: (code, name) => rooms.join(code, name),
        practice: import.meta.env.DEV ? () => openArena(new PracticeSession(), [['Back to menu', showMenu]]) : undefined,
        notice,
      }),
    );
  };

  const showLobby = () => {
    if (!latest) return;
    void loadGame(); // fetch the arena code while people are still gathering
    results = null;
    if (!lobby) {
      lobby = new LobbyUI({
        setReady: (ready) => rooms.setReady(ready),
        updateSettings: (changes) => rooms.updateSettings(changes),
        start: () => rooms.startGame(),
        selectAbility: (ability) => rooms.selectAbility(ability),
        selectAvatar: (avatar) => rooms.selectAvatar(avatar),
        leave: () => rooms.leave(),
        notice,
      });
      screen.replaceChildren(lobby.element);
    }
    lobby.update(latest.state, latest.playerId);
  };

  const rooms = new RoomClient({
    room(state, playerId) {
      latest = { state, playerId };
      if (arena) return;
      if (results) return results.update(state.hostId === playerId, state.players.filter((p) => p.connected).length);
      showLobby();
    },
    matchStarting(start, playerId) {
      results = null;
      openArena(new GameClient(start, playerId), [['Leave', () => rooms.leave()]]);
    },
    matchEnded(end, playerId) {
      closeArena();
      if (end.reason !== 'time') {
        showLobby();
        return notice('Match cancelled: not enough players');
      }
      lobby = null;
      play('end');
      showResults(end.results, playerId);
    },
    left(message) {
      showMenu();
      if (message) notice(message);
    },
    notice,
    joined: () => play('join'),
    reconnecting: () => (banner.hidden = false),
    resumed({ room, playerId, match, results: final }) {
      banner.hidden = true;
      latest = { state: room, playerId };
      lobby = null;
      if (match) {
        results = null;
        return openArena(new GameClient(match, playerId), [['Leave', () => rooms.leave()]]);
      }
      closeArena();
      if (final) showResults(final, playerId);
      else showLobby();
    },
  });

  function showResults(final: PlayerResult[], playerId: string): void {
    lobby = null;
    results = new ResultsUI(final, playerId, {
      playAgain: () => rooms.rematch(),
      toLobby: showLobby,
      leave: () => rooms.leave(),
    });
    // A room-updated may follow and refresh the host controls.
    results.update(latest?.state.hostId === playerId, latest?.state.players.filter((p) => p.connected).length ?? 0);
    screen.replaceChildren(results.element);
  }

  function openArena(session: ArenaSession, buttons: [string, () => void][]): void {
    closeArena();
    const settings = h(
      'div',
      { className: 'overlay', hidden: true },
      soundControls(),
      h('p', {}, 'The match keeps going while this is open. Press Escape to close.'),
    );
    const toggleSettings = () => (settings.hidden = !settings.hidden);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') toggleSettings();
    };
    window.addEventListener('keydown', onKey);

    const hud = h(
      'div',
      { className: 'hud' },
      ...buttons.map(([label, action]) => h('button', { onclick: action }, label)),
      h('button', { onclick: toggleSettings }, 'Settings'),
      settings,
    );
    const opened: NonNullable<typeof arena> = {
      hud,
      match: session instanceof GameClient ? session : undefined,
      cleanup: [() => window.removeEventListener('keydown', onKey)],
    };
    arena = opened;
    hud.append(jumpButton());
    if (session.ability) {
      const button = abilityButton(session.ability, () => session.abilityCooldown(), () => session.useAbility());
      hud.append(button.element);
      opened.cleanup.push(button.stop);
    }
    document.body.classList.add('playing');
    document.body.append(hud);
    lobby = null;
    screen.replaceChildren();
    void loadGame().then(({ createGame }) => {
      if (arena !== opened) return; // left before it finished loading
      opened.game = createGame(session);
      if (import.meta.env.DEV) Object.assign(window, { tagGame: opened.game });
    });
  }

  function closeArena(): void {
    if (!arena) return;
    for (const stop of arena.cleanup) stop();
    arena.match?.destroy();
    arena.game?.destroy(true);
    arena.hud.remove();
    arena = null;
    document.body.classList.remove('playing');
  }

  unlockSound();
  showMenu();
}
