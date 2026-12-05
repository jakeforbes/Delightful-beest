// HTML overlays drawn over the canvas: the title, the King's Field-style text
// box and the death screen. While an overlay is active it takes all touches.

export class Overlay {
  constructor(el) {
    this.el = el;
    this.onTap = null;
    el.addEventListener('pointerdown', (ev) => {
      if (!this.el.classList.contains('active')) return;
      ev.preventDefault();
      this.onTap?.(ev);
    });
  }

  /** Show HTML; taps anywhere on it call onTap. */
  show(html, onTap) {
    this.el.innerHTML = html;
    this.el.classList.add('active');
    this.onTap = onTap;
  }

  /** Show HTML that doesn't block touches on the game. */
  showPassive(html) {
    this.el.innerHTML = html;
    this.el.classList.remove('active');
    this.onTap = null;
  }

  clear() {
    this.el.innerHTML = '';
    this.el.classList.remove('active');
    this.onTap = null;
  }

  q(sel) {
    return this.el.querySelector(sel);
  }
}

/** Lines of text that appear one at a time in a text box. */
export class TextBox {
  /**
   * @param {Overlay} overlay
   * @param {string[]} lines
   * @param {{ hold:number, skippable:boolean, onDone:()=>void }} opts
   */
  constructor(overlay, lines, { hold, skippable = false, onDone }) {
    this.overlay = overlay;
    this.lines = lines;
    this.hold = hold;
    this.onDone = onDone;
    this.index = -1;
    this.timer = 0;
    this.done = false;
    const html = `
      <div class="ov-textbox">
        ${lines.map((l) => `<div class="line">${escapeHtml(l)}</div>`).join('')}
        <div class="more">▾</div>
      </div>
      ${skippable ? '<div class="ov-skip">skip ›</div>' : ''}`;
    overlay.show(html, (ev) => {
      if (ev.target.closest?.('.ov-skip')) return this.finish();
      this.next();
    });
    this.lineEls = [...overlay.el.querySelectorAll('.line')];
    this.next();
  }

  next() {
    if (this.done) return;
    this.index++;
    this.timer = 0;
    if (this.index >= this.lines.length) return this.finish();
    this.lineEls[this.index].classList.add('shown');
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.overlay.clear();
    this.onDone?.();
  }

  /** dt in game time, so the debug speed hurries it along. */
  update(dt) {
    if (this.done) return;
    this.timer += dt;
    if (this.timer >= this.hold) this.next();
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
