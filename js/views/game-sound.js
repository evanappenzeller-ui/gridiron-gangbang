import * as data from '../core/data.js';
import * as ui from '../core/ui.js';
import * as sfx from '../core/dynasty-sfx.js';

export function soundSheet() {
  let off;
  const sh = ui.openSheet({
    title:'Sound', cls:'pk-sheet pk-sound-sheet', detents:['fit'],
    body:'<label class="pk-music-volume">Sound effects <output></output><input type="range" min="0" max="100" step="1" aria-label="Sound effects volume"></label>',
    onClose: () => off?.()
  });
  const slider = sh.body.querySelector('input'), output = sh.body.querySelector('output');
  const fx = sfx.state();
  slider.disabled = !fx.supported;
  slider.value = fx.enabled && fx.supported ? fx.volume : 0;
  output.value = slider.value + '%';
  slider.oninput = () => {
    const level = Number(slider.value);
    if (level > 0) sfx.setVolume(level);
    sfx.setEnabled(level > 0);
    output.value = level + '%';
  };
  off = data.subscribe(type => { if (type === 'me') sh.close(); });
}
