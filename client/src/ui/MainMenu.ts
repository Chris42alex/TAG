import { NICKNAME_MAX_LENGTH, PLAYER_COLORS, ROOM_CODE_LENGTH } from '@tag/shared';
import { avatarPicker, savedAvatar } from './AvatarPicker.ts';
import { h } from './dom.ts';
import { soundControls } from './SettingsPanel.ts';

const NICKNAME_KEY = 'tag.nickname';

export interface MenuActions {
  create(nickname: string): void;
  join(code: string, nickname: string): void;
  practice?: () => void;
  notice(message: string): void;
}

export function mainMenu(actions: MenuActions): HTMLElement {
  const nickname = h('input', {
    id: 'nickname',
    maxLength: NICKNAME_MAX_LENGTH,
    placeholder: 'Your nickname',
    autocomplete: 'off',
    value: localStorage.getItem(NICKNAME_KEY) ?? '',
  });
  const code = h('input', {
    id: 'room-code',
    maxLength: ROOM_CODE_LENGTH,
    placeholder: 'Room code',
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: false,
  });

  const withName = (use: (name: string) => void) => {
    const name = nickname.value.trim();
    if (!name) {
      nickname.focus();
      return actions.notice('Enter a nickname first');
    }
    localStorage.setItem(NICKNAME_KEY, name);
    use(name);
  };

  const join = h(
    'form',
    { className: 'row' },
    code,
    h('button', { type: 'submit' }, 'Join Room'),
  );
  join.addEventListener('submit', (event) => {
    event.preventDefault();
    withName((name) => {
      if (code.value.trim().length !== ROOM_CODE_LENGTH) return actions.notice(`Room codes are ${ROOM_CODE_LENGTH} characters`);
      actions.join(code.value.trim().toUpperCase(), name);
    });
  });

  const picker = avatarPicker((id) => picker.show(id, PLAYER_COLORS[0]!));
  picker.show(savedAvatar(), PLAYER_COLORS[0]!);

  const rules = [
    'One player starts as IT, marked with an arrow.',
    'IT tags others by getting close. The tagged player becomes IT.',
    'Run with A and D or the arrows. Jump with Space, W or Up.',
    'Ledges are solid. The sides are open: run off one edge to come out of the other.',
    'On a phone: left thumb to run, the Jump button to jump.',
    'Your ability: Shift or E, or its button.',
    'The highest score when time runs out wins.',
  ];

  return h(
    'section',
    { className: 'panel' },
    h('h1', {}, 'TAG'),
    h('p', { className: 'tagline' }, 'Jump, dodge, and do not be IT.'),
    nickname,
    picker.element,
    h('button', { className: 'primary', onclick: () => withName(actions.create) }, 'Create Room'),
    join,
    h('details', {}, h('summary', {}, 'Settings'), soundControls()),
    h('details', {}, h('summary', {}, 'How to Play'), h('ul', {}, ...rules.map((rule) => h('li', {}, rule)))),
    ...(actions.practice ? [h('button', { className: 'quiet', onclick: actions.practice }, 'Practice arena (dev only)')] : []),
  );
}
