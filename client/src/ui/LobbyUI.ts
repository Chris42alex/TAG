import {
  ABILITIES,
  isAbilityId,
  MAPS,
  MATCH_DURATIONS_SEC,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type AbilityId,
  type AvatarId,
  type RoomSettings,
  type RoomState,
} from '@tag/shared';
import { portrait } from '../art/avatars.ts';
import { avatarPicker, type AvatarPicker } from './AvatarPicker.ts';
import { h } from './dom.ts';
import { mapPreview } from './MapPreview.ts';

export interface LobbyActions {
  setReady(ready: boolean): void;
  updateSettings(changes: Partial<RoomSettings>): void;
  start(): void;
  selectAbility(ability: AbilityId): void;
  selectAvatar(avatar: AvatarId): void;
  leave(): void;
  notice(message: string): void;
}

type Option = [value: string, label: string];

/** Built once per visit, then updated in place so open menus and focus survive updates. */
export class LobbyUI {
  readonly element: HTMLElement;
  private state!: RoomState;
  private playerId = '';

  private readonly code = h('strong', { className: 'code' });
  private readonly count = h('h2');
  private readonly list = h('ul', { className: 'players' });
  private readonly ready = h('button', { className: 'primary' });
  private readonly start = h('button', { className: 'primary', disabled: true }, 'Start Match');
  private readonly hint = h('p', { className: 'hint' });
  private readonly preview = h('div');
  private previewed = '';
  private readonly avatars: AvatarPicker;
  private readonly ability = h(
    'select',
    {},
    ...Object.entries(ABILITIES).map(([value, { name }]) => h('option', { value }, name)),
  );
  private readonly abilityHelp = h('p', { className: 'hint' });
  private readonly abilityPicker = h(
    'div',
    { className: 'picker' },
    h('label', {}, 'Your ability', this.ability),
    this.abilityHelp,
  );
  private readonly controls: { set(settings: RoomSettings, locked: boolean): void }[] = [];

  constructor(private readonly actions: LobbyActions) {
    this.avatars = avatarPicker((avatar) => actions.selectAvatar(avatar));
    this.ready.onclick = () => actions.setReady(!this.me()?.ready);
    this.start.onclick = () => actions.start();
    this.ability.onchange = () => {
      if (isAbilityId(this.ability.value)) actions.selectAbility(this.ability.value);
    };
    const copy = h('button', { className: 'quiet', onclick: () => void this.copyCode() }, 'Copy code');

    const settings = h(
      'fieldset',
      {},
      h('legend', {}, 'Match settings'),
      this.select('Max players', 'maxPlayers', range(MIN_PLAYERS, MAX_PLAYERS).map((n) => [`${n}`, `${n}`]), Number),
      this.select('Duration', 'matchDurationSec', MATCH_DURATIONS_SEC.map((s) => [`${s}`, `${s / 60} min`]), Number),
      this.select('Map', 'map', [['random', 'Random'], ...MAPS.map((m): Option => [m.id, m.name])], String),
      this.preview,
      this.select('Mystery boxes', 'mysteryBoxes', ON_OFF, (v) => v === 'true'),
      this.select('Abilities', 'abilities', ON_OFF, (v) => v === 'true'),
      this.select('Box placement', 'boxPlacement', [['random', 'Random spots'], ['path', 'In your path (harder)']], String),
      this.select('Most boxes at once', 'maxActiveBoxes', range(1, 8).map((n) => [`${n}`, `${n}`]), Number),
    );

    this.element = h(
      'section',
      { className: 'panel wide' },
      h('header', { className: 'row' }, h('span', {}, 'Room code'), this.code, copy),
      h('div', { className: 'columns' }, h('div', {}, this.count, this.list), settings),
      this.avatars.element,
      this.abilityPicker,
      this.hint,
      this.ready,
      this.start,
      h('button', { className: 'quiet', onclick: actions.leave }, 'Leave Room'),
    );
  }

  update(state: RoomState, playerId: string): void {
    this.state = state;
    this.playerId = playerId;
    const isHost = state.hostId === playerId;

    this.code.textContent = state.code;
    this.count.textContent = `Players ${state.players.length}/${state.settings.maxPlayers}`;
    this.list.replaceChildren(
      ...state.players.map((p) => {
        const face = portrait(p.avatar, p.color, 72);
        face.className = 'face';
        const role = p.id === state.hostId ? 'Host' : p.ready ? 'Ready' : 'Not ready';
        const badge = p.connected ? role : 'Reconnecting…';
        return h(
          'li',
          {},
          face,
          h('span', { className: 'name' }, p.id === playerId ? `${p.nickname} (you)` : p.nickname),
          h('span', { className: 'badge' }, state.settings.abilities ? ABILITIES[p.ability].name : ''),
          h('span', { className: `badge ${badge === 'Host' || badge === 'Ready' ? 'on' : ''}` }, badge),
        );
      }),
    );
    for (const control of this.controls) control.set(state.settings, !isHost);

    const me = this.me();
    if (me) this.avatars.show(me.avatar, me.color);
    const mine = me?.ability;
    this.abilityPicker.hidden = !state.settings.abilities;
    if (mine) {
      this.ability.value = mine;
      this.abilityHelp.textContent = `${ABILITIES[mine].description} Ready again after ${ABILITIES[mine].cooldownSec}s.`;
    }
    const { map } = state.settings;
    if (map !== this.previewed) {
      this.previewed = map;
      this.preview.replaceChildren(
        map === 'random' ? h('p', { className: 'hint' }, 'A surprise arena is picked at the start.') : mapPreview(map),
      );
    }
    this.ready.hidden = isHost;
    this.ready.textContent = this.me()?.ready ? 'Cancel ready' : 'Ready';
    this.start.hidden = !isHost;
    const present = state.players.filter((p) => p.connected).length;
    this.start.disabled = present < MIN_PLAYERS;
    this.hint.textContent =
      present < MIN_PLAYERS
        ? 'Share the code. A match needs at least 2 players.'
        : isHost
          ? 'Start when everyone is in.'
          : 'Waiting for the host to start.';
  }

  private me() {
    return this.state.players.find((p) => p.id === this.playerId);
  }

  private select<K extends keyof RoomSettings>(
    label: string,
    key: K,
    options: Option[],
    parse: (value: string) => number | string | boolean,
  ): HTMLElement {
    const input = h('select', {}, ...options.map(([value, text]) => h('option', { value }, text)));
    input.onchange = () => this.actions.updateSettings({ [key]: parse(input.value) } as Partial<RoomSettings>);
    this.controls.push({
      set: (settings, locked) => {
        input.value = String(settings[key]);
        input.disabled = locked;
      },
    });
    return h('label', {}, label, input);
  }

  private async copyCode(): Promise<void> {
    try {
      // Unavailable on plain http from another device, hence the fallback message.
      await navigator.clipboard.writeText(this.state.code);
      this.actions.notice('Code copied');
    } catch {
      this.actions.notice(`Could not copy. The code is ${this.state.code}`);
    }
  }
}

const ON_OFF: Option[] = [['true', 'On'], ['false', 'Off']];
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
