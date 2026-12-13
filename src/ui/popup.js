// Little arcade captions that pop up over the world ("NICE SHOT!" when the frog shoots a fly),
// in a chunky pixel font, outside the game's own look on purpose.

const stage = () => document.getElementById('stage') ?? document.body;

/**
 * Pop a caption up at a point on the screen (CSS px within the stage), with a smaller line under
 * it: it springs up, rises a little and fades.
 */
export function popCaption(x, y, text, sub = '') {
  const root = stage();
  const el = document.createElement('div');
  el.className = 'pop-caption';
  el.innerHTML = `<div class="pop-main"></div>${sub ? '<div class="pop-sub"></div>' : ''}`;
  el.querySelector('.pop-main').textContent = text;
  if (sub) el.querySelector('.pop-sub').textContent = sub;
  // kept on the screen, clear of its edges
  const w = root.clientWidth;
  const h = root.clientHeight;
  el.style.left = `${Math.max(90, Math.min(w - 90, x))}px`;
  el.style.top = `${Math.max(60, Math.min(h - 120, y - 30))}px`;
  root.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
  setTimeout(() => el.remove(), 3000); // (in case the animation never ran)
}
