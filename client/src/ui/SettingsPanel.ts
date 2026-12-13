import { setSound, soundSettings, type SoundSettings } from '../audio/Sound.ts';
import { h } from './dom.ts';

export function soundControls(): HTMLElement {
  const toggle = (label: string, key: keyof SoundSettings) => {
    const box = h('input', { type: 'checkbox', checked: soundSettings[key] });
    box.onchange = () => setSound({ [key]: box.checked });
    return h('label', { className: 'toggle' }, box, label);
  };
  return h('div', {}, toggle('Sound effects', 'effects'), toggle('Music', 'music'));
}
