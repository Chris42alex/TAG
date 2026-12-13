import { AVATARS, DEFAULT_AVATAR, isAvatarId, PLAYER_COLORS, type AvatarId } from '@tag/shared';
import { portrait } from '../art/avatars.ts';
import { h } from './dom.ts';

const KEY = 'tag.avatar';

/** The character this browser last picked. */
export function savedAvatar(): AvatarId {
  const saved = localStorage.getItem(KEY);
  return isAvatarId(saved) ? saved : DEFAULT_AVATAR;
}

export interface AvatarPicker {
  element: HTMLElement;
  /** Shows which one is chosen, drawn in your colour. */
  show(chosen: AvatarId, color: number): void;
}

export function avatarPicker(choose: (avatar: AvatarId) => void): AvatarPicker {
  const options = (Object.keys(AVATARS) as AvatarId[]).map((id) => {
    const picture = h('span', {});
    const button = h('button', { type: 'button', className: 'avatar' }, picture, h('small', {}, AVATARS[id].name));
    button.onclick = () => {
      localStorage.setItem(KEY, id);
      choose(id);
    };
    return { id, button, picture };
  });
  let drawnColor: number | undefined;
  const show = (chosen: AvatarId, color: number) => {
    for (const { id, button, picture } of options) {
      button.setAttribute('aria-pressed', String(id === chosen));
      if (color !== drawnColor) picture.replaceChildren(portrait(id, color, 112));
    }
    drawnColor = color;
  };
  show(savedAvatar(), PLAYER_COLORS[0]!);
  return {
    element: h('div', { className: 'avatars', role: 'group', ariaLabel: 'Your character' }, ...options.map((o) => o.button)),
    show,
  };
}
