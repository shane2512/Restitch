export const initialPose = { x: 6, y: -4, angle: 330 };

export function previewPose(room, draft, seat) {
  if (!draft) return room;
  return seat === 0 ? { ...room, x: draft.x, y: draft.y } : { ...room, angle: draft.angle };
}

export function aligned({ x, y, angle }) {
  return Math.abs(x) <= 1 && Math.abs(y) <= 1 && (angle <= 3 || angle >= 357);
}

export function step(pose, key) {
  const bound = value => Math.max(-24, Math.min(24, value));
  switch (key) {
    case 'left': return { ...pose, x: bound(pose.x - 1) };
    case 'right': return { ...pose, x: bound(pose.x + 1) };
    case 'up': return { ...pose, y: bound(pose.y - 1) };
    case 'down': return { ...pose, y: bound(pose.y + 1) };
    case 'ccw': return { ...pose, angle: (pose.angle + 355) % 360 };
    case 'cw': return { ...pose, angle: (pose.angle + 5) % 360 };
    default: return pose;
  }
}

export const board = `<figure class="print"><div class="board" tabindex="0" role="img" aria-label="Artwork split along the center seam">
  <div class="fixed"></div><div class="guide-piece"></div><div class="seam"></div><div class="fragment"></div>
</div><figcaption>Tideline</figcaption></figure>`;

export const moveButtons = '<button data-step="left">Left</button><button data-step="right">Right</button><button data-step="up">Up</button><button data-step="down">Down</button>';
export const rotateButtons = '<button data-step="ccw">Rotate left</button><button data-step="cw">Rotate right</button>';

export function paint(pose, root = document) {
  root.querySelector('.fragment').style.transform =
    `translate(${pose.x * 1.35}%, ${pose.y * 1.35}%) rotate(${pose.angle}deg)`;
  root.querySelector('[data-pose]').textContent =
    `Position ${pose.x}, ${pose.y}. Angle ${pose.angle}°. ${aligned(pose) ? 'Aligned' : 'Adjust the seam'}.`;
}

export function bindKeys(run, keys) {
  const mapping = { ArrowLeft: keys[0], ArrowRight: keys[1], ArrowUp: keys[2], ArrowDown: keys[3], '[': 'ccw', ']': 'cw' };
  const handler = event => {
    const action = mapping[event.key];
    if (!action || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, textarea, select, [contenteditable]')) return;
    event.preventDefault();
    run(action);
  };
  document.addEventListener('keydown', handler);
  return () => document.removeEventListener('keydown', handler);
}
