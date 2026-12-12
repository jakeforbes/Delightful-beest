// One-finger gesture recognition: tap, drag (with flick on release), rub and roll.
// See "Gestures" in docs/design.md.
//
// Objects under the finger say which gestures they accept by having handlers:
//   onTap(e)                                         a quick tap: a poke
//   onDragStart(e) / onDragMove(e) / onDragEnd(e)    e.flick, e.velocity on end
//   holdToPick (true, or a function returning it)    drag only after press-and-hold: picking up.
//   canPickUp() (optional)                           …and false: the hold doesn't lift it (onHoldAt hears it).
//                                                    Moving sooner strokes it instead (onRollMove).
//   onRollMove(e) / onRollEnd(e)                     one-way strokes, finger lifted between
//                                                    (e.speed: how fast the finger's moving, px/s)
//   onRubReversal(e)                                 each change of direction once a stroke is a rub
// Scene-wide hooks: onPickUp(entity) hears every pick-up (a hold, or a carryable thing drawn off
// at once: isCarried(entity) says which), for the "tup"; onTapAt(ndc, hit) can claim a tap; onHoldAt(ndc, hit) can claim a press and
// hold on something that isn't picked up (or on nothing), and onHoldEnd() hears when it lifts.
// The mouse behaves exactly like one finger. With several fingers, the newest one is the
// finger: a second finger coming down ends the first one's gesture (as if lifted, with no tap),
// so a lost lift (a system gesture, an app switch) can never leave input stuck.

import { tuning } from '../tuning.js';

export class Gestures {
  /**
   * @param {HTMLElement} el      element receiving pointer events
   * @param {(ndc:{x:number,y:number}) => ({entity, point}|null)} pick
   */
  constructor(el, pick) {
    this.el = el;
    this.pick = pick;
    this.active = null;
    this.enabled = true;
    this.listeners = new Set(); // called with (name, detail) for the debug log
    this.onAnyDown = null;
    this.points = new Map(); // every finger down: id → { x, y }
    this.pinch = null; // two fingers pinching: { ids, last } (onPinchStart / onPinch / onPinchEnd)

    el.addEventListener('pointerdown', (ev) => this.down(ev));
    el.addEventListener('pointermove', (ev) => this.move(ev));
    el.addEventListener('pointerup', (ev) => this.up(ev));
    el.addEventListener('pointercancel', (ev) => this.cancel(ev));
    // capture lost mid-gesture (the browser took the touch): treat it as cancelled
    // (not a pinch's fingers: the first lets go of its capture as the pinch begins)
    el.addEventListener('lostpointercapture', (ev) => !this.pinch && this.cancel(ev));
    // leaving the page with a finger down: let go of whatever it held
    document.addEventListener('visibilitychange', () => document.hidden && this.letGoAll());
    window.addEventListener('blur', () => this.letGoAll());
    el.addEventListener('contextmenu', (ev) => ev.preventDefault());
    // the mouse wheel does on PC what a pinch does on the phone
    el.addEventListener(
      'wheel',
      (ev) => {
        if (!this.enabled || this.active || !this.onPinchStart?.()) return;
        ev.preventDefault();
        this.onPinch?.(Math.exp(-Math.max(-200, Math.min(200, ev.deltaY)) * 0.002));
        this.onPinchEnd?.();
      },
      { passive: false },
    );
  }

  /** Every finger forgotten (the page left): whatever was held let go, a pinch ended. */
  letGoAll() {
    this.abandon();
    this.endPinch(undefined);
    this.points.clear();
  }

  /** The distance between the two pinching fingers (CSS px). */
  pinchGap() {
    const [a, b] = this.pinch.ids.map((id) => this.points.get(id));
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  }

  /** A finger's lifted (or lost): the pinch it was in is over. Is it one of the pinch's? */
  endPinch(id) {
    this.points.delete(id);
    if (!this.pinch) return false;
    if (id !== undefined && !this.pinch.ids.includes(id)) return true; // (a third finger: nothing)
    this.pinch = null;
    this.onPinchEnd?.();
    this.emit('pinch end');
    return true;
  }

  emit(name, detail = '') {
    for (const fn of this.listeners) fn(name, detail);
  }

  ndc(ev) {
    const r = this.el.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) / r.width) * 2 - 1,
      y: -((ev.clientY - r.top) / r.height) * 2 + 1,
    };
  }

  event(ev, extra = {}) {
    const a = this.active;
    const now = performance.now();
    return {
      ndc: this.ndc(ev),
      prevNdc: a.lastNdc,
      dtMs: Math.max(1, now - a.lastT),
      x: ev.clientX,
      y: ev.clientY,
      dx: ev.clientX - a.lastX,
      dy: ev.clientY - a.lastY,
      totalDx: ev.clientX - a.startX,
      totalDy: ev.clientY - a.startY,
      point: a.hit?.point,
      normal: a.hit?.normal, // world-space normal of the surface first touched
      cssHeight: this.el.getBoundingClientRect().height,
      speed: Math.hypot(...Object.values(this.velocity(a))), // CSS px/s over the last ~100 ms
      ...extra,
    };
  }

  down(ev) {
    this.onAnyDown?.(ev);
    if (!this.enabled) return;
    this.points.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (this.pinch) return; // (a third finger, while two pinch)
    // a second finger down, not while dragging or rubbing something: a pinch, where the view allows
    const a0 = this.active;
    if (this.points.size === 2 && (!a0 || !a0.mode || a0.mode === 'pan') && this.onPinchStart?.()) {
      ev.preventDefault();
      if (a0) this.abandon(); // (the first finger's touch is no tap now)
      try {
        this.el.setPointerCapture?.(ev.pointerId);
      } catch {
        // gone already
      }
      this.pinch = { ids: [...this.points.keys()] };
      this.pinch.last = this.pinchGap();
      this.emit('pinch');
      return;
    }
    if (this.active) this.abandon(); // a new finger takes over from the old one
    ev.preventDefault();
    try {
      this.el.setPointerCapture?.(ev.pointerId);
    } catch {
      // the pointer is already gone (or never really existed): go on without capture
    }
    const hit = this.pick(this.ndc(ev));
    this.onPress?.(hit);
    const a = (this.active = {
      id: ev.pointerId,
      hit,
      entity: hit?.entity ?? null,
      startX: ev.clientX,
      startY: ev.clientY,
      lastX: ev.clientX,
      lastY: ev.clientY,
      lastNdc: this.ndc(ev),
      lastT: performance.now(),
      startT: performance.now(),
      mode: null, // 'drag' | 'stroke' | 'none'
      samples: [{ x: ev.clientX, y: ev.clientY, t: performance.now() }],
      seg: { x: 0, y: 0 },
      lastSegDir: null,
      reversals: 0,
    });
    // Holding still long enough on something that can be picked up picks it up.
    a.holdTimer = setTimeout(() => this.hold(a), tuning.input.holdMs);
  }

  holdToPick(e) {
    return typeof e?.holdToPick === 'function' ? e.holdToPick() : !!e?.holdToPick;
  }

  hold(a) {
    if (this.active !== a || a.mode) return;
    const e = a.entity;
    // (canPickUp: a thing that takes a hold, not a drag, but can't be lifted just now: the beest up close)
    if (!e?.onDragStart || !this.holdToPick(e) || (e.canPickUp && !e.canPickUp())) {
      // a hold on a surface: the scene may want it (a bleeding finger pooling blood)
      if (this.onHoldAt?.(a.lastNdc, a.hit)) {
        a.mode = 'hold';
        this.emit('hold', e?.name ?? 'ground');
      }
      return;
    }
    a.mode = 'drag';
    e.onDragStart(this.event({ clientX: a.lastX, clientY: a.lastY }));
    this.onPickUp?.(e);
    this.emit('pick up', e.name);
  }

  move(ev) {
    if (this.points.has(ev.pointerId)) this.points.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (this.pinch) {
      if (!this.pinch.ids.includes(ev.pointerId)) return;
      const gap = this.pinchGap();
      this.onPinch?.(gap / this.pinch.last);
      this.pinch.last = gap;
      return;
    }
    const a = this.active;
    if (!a || ev.pointerId !== a.id) return;
    const now = performance.now();
    a.samples.push({ x: ev.clientX, y: ev.clientY, t: now });
    while (a.samples.length > 2 && now - a.samples[0].t > 100) a.samples.shift();

    const dist = Math.hypot(ev.clientX - a.startX, ev.clientY - a.startY);
    // held still on something that takes strokes (a hand resting on the beest up close), then
    // moved: the hold's over, and it's a stroke from here
    if (a.mode === 'hold' && (a.entity?.onRollMove || a.entity?.onRubReversal) && Math.hypot(ev.clientX - a.lastX, ev.clientY - a.lastY) + (a.holdMoved ?? 0) > tuning.input.slopPx) {
      this.onHoldEnd?.();
      a.mode = 'stroke';
    } else if (a.mode === 'hold') a.holdMoved = (a.holdMoved ?? 0) + Math.hypot(ev.clientX - a.lastX, ev.clientY - a.lastY);
    if (!a.mode && dist > tuning.input.slopPx) {
      const e = a.entity;
      if (e?.onDragStart && !this.holdToPick(e)) {
        a.mode = 'drag';
        e.onDragStart(this.event(ev));
        if (this.isCarried?.(e)) this.onPickUp?.(e); // (a thing drawn off at once: a firm poop, a thing out of the bag)
        this.emit('drag', e.name);
      } else if (e?.onRollMove || e?.onRubReversal) {
        a.mode = 'stroke';
      } else if (this.onPanStart?.(a.lastNdc)) {
        // a drag on the bare ground (or anything that takes no drag): moving the view
        a.mode = 'pan';
        this.emit('pan');
      } else {
        a.mode = 'none';
      }
    }

    if (a.mode === 'drag') {
      a.entity.onDragMove?.(this.event(ev));
    } else if (a.mode === 'stroke') {
      this.stroke(ev, a);
    } else if (a.mode === 'pan') {
      this.onPan?.(a.lastNdc, this.ndc(ev));
    }

    a.lastX = ev.clientX;
    a.lastY = ev.clientY;
    a.lastNdc = this.ndc(ev);
    a.lastT = now;
  }

  stroke(ev, a) {
    const t = tuning.input;
    const dx = ev.clientX - a.lastX;
    const dy = ev.clientY - a.lastY;
    a.seg.x += dx;
    a.seg.y += dy;
    const len = Math.hypot(a.seg.x, a.seg.y);
    if (len >= t.segmentPx) {
      const dir = { x: a.seg.x / len, y: a.seg.y / len };
      if (a.lastSegDir && dir.x * a.lastSegDir.x + dir.y * a.lastSegDir.y < t.reversalDot) {
        a.reversals++;
        if (a.reversals >= t.rubReversals) {
          if (a.reversals === t.rubReversals) this.emit('rub', a.entity.name);
          // Counting starts from the first change of direction once it's a rub.
          const count = a.reversals === t.rubReversals ? t.rubReversals : 1;
          for (let i = 0; i < count; i++) a.entity.onRubReversal?.(this.event(ev, { reversals: a.reversals }));
        }
      }
      a.lastSegDir = dir;
      a.seg.x = a.seg.y = 0;
    }
    // Until it becomes a rub, a stroke rolls.
    if (a.reversals < t.rubReversals) {
      a.entity.onRollMove?.(this.event(ev));
    }
  }

  up(ev) {
    if (this.endPinch(ev.pointerId)) return;
    const a = this.active;
    if (!a || ev.pointerId !== a.id) return;
    clearTimeout(a.holdTimer);
    const dur = performance.now() - a.startT;

    if (!a.mode && dur <= tuning.input.tapMaxMs) {
      // A whole-scene tap handler can claim the tap first (e.g. a bleeding finger near the beest).
      if (this.onTapAt?.(this.ndc(ev), a.hit)) {
        this.emit('tap', 'claimed');
      } else if (a.entity?.onTap) {
        a.entity.onTap(this.event(ev));
        this.emit('tap', a.entity.name);
      } else {
        this.emit('tap', 'nothing');
      }
    } else if (a.mode === 'drag') {
      const v = this.velocity(a);
      const speed = Math.hypot(v.x, v.y);
      const flick = speed >= tuning.input.flickPxPerSec;
      a.entity.onDragEnd?.(this.event(ev, { velocity: v, flick }));
      if (flick) this.emit('flick', `${a.entity.name} ${Math.round(speed)}px/s`);
    } else if (a.mode === 'hold') {
      this.onHoldEnd?.();
      this.emit('hold end');
    } else if (a.mode === 'pan') {
      this.onPanEnd?.();
    } else if (a.mode === 'stroke') {
      if (a.reversals < tuning.input.rubReversals) {
        a.entity.onRollEnd?.(this.event(ev));
        this.emit('roll', a.entity.name);
      } else {
        a.entity.onRubEnd?.(this.event(ev, { reversals: a.reversals }));
        this.emit('rub end', `${a.entity.name} ×${a.reversals}`);
      }
    }
    this.active = null;
  }

  cancel(ev) {
    if (this.endPinch(ev.pointerId)) return;
    const a = this.active;
    if (!a || ev.pointerId !== a.id) return;
    this.abandon();
  }

  /** End the current gesture without a tap: whatever was dragged or held is let go where it is. */
  abandon() {
    const a = this.active;
    if (!a) return;
    clearTimeout(a.holdTimer);
    const at = { clientX: a.lastX, clientY: a.lastY };
    if (a.mode === 'drag') a.entity.onDragEnd?.(this.event(at, { velocity: { x: 0, y: 0 }, flick: false }));
    else if (a.mode === 'hold') this.onHoldEnd?.();
    else if (a.mode === 'pan') this.onPanEnd?.();
    else if (a.mode === 'stroke') {
      if (a.reversals < tuning.input.rubReversals) a.entity.onRollEnd?.(this.event(at));
      else a.entity.onRubEnd?.(this.event(at, { reversals: a.reversals }));
    }
    this.active = null;
    try {
      if (this.el.hasPointerCapture?.(a.id)) this.el.releasePointerCapture(a.id);
    } catch {
      // the pointer is already gone
    }
    this.emit('let go', a.entity?.name ?? '');
  }

  /** Release velocity in CSS px per second, from the last ~100 ms. */
  velocity(a) {
    const s = a.samples;
    if (s.length < 2) return { x: 0, y: 0 };
    const first = s[0];
    const last = s[s.length - 1];
    const dt = Math.max(1, last.t - first.t) / 1000;
    return { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt };
  }
}
