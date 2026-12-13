import { ABILITIES, type AbilityId } from '@tag/shared';
import { h } from './dom.ts';

/** Bottom-right button showing your ability and its cooldown. Shift or E does the same on a keyboard. */
export function abilityButton(
  ability: AbilityId,
  cooldown: () => number,
  use: () => void,
): { element: HTMLElement; stop(): void } {
  const name = h('span', {}, ABILITIES[ability].name);
  const state = h('small', {});
  const element = h('button', { className: 'ability', type: 'button' }, name, state);
  // pointerdown reacts at once, and preventDefault stops the button taking keyboard focus.
  element.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    use();
  });
  const refresh = () => {
    const seconds = cooldown();
    element.classList.toggle('cooling', seconds > 0);
    state.textContent = seconds > 0 ? `${seconds}s` : 'Ready';
  };
  refresh();
  const timer = window.setInterval(refresh, 150);
  return { element, stop: () => window.clearInterval(timer) };
}
