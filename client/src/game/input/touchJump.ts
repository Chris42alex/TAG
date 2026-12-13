/** The on-screen jump button. A quick tap is remembered until the game has read it. */
let held = false;
let tapped = false;

export function jumpButton(): HTMLButtonElement {
  held = tapped = false;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'jump';
  button.textContent = 'Jump';
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    held = tapped = true;
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    button.addEventListener(type, () => (held = false));
  }
  return button;
}

export const touchJumping = () => held || tapped;
/** Call once a simulation step has used the input. */
export const touchJumpUsed = () => (tapped = false);
