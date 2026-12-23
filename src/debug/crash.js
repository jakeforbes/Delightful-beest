// Crash and freeze reports.
//
// Anything that goes wrong while the game runs is caught and written up: an error thrown in the
// frame loop (which used to stop the game dead: the next frame was never asked for), an error
// anywhere else on the page, a promise rejected with no one to hear it, and a stall (a frame that
// came seconds late while the page was in view: the game hung), and the browser dropping the game's
// drawing (WebGL context lost: on a phone, usually memory). Each report holds what's needed to
// find the cause: the error and its stack, the build, the stage and its meters, the game clock and
// debug speed, the device, the recent touches and goings-on, and the recent frame times.
//
// The game keeps going after an error where it can. The first time each kind of error turns up, a
// small notice comes up at the top: "Share report" (the phone's share sheet, or a copy to the
// clipboard) and "Report on GitHub" (a new issue, filled in). The last few reports are kept in the
// browser (localStorage), so a crash on a friend's phone can still be sent afterwards: the debug
// panel's "crash reports" button lists them. If errors come every frame, the game is truly stuck:
// the notice says so and offers to reload.

const KEY = 'beest.crashReports';
const KEEP = 5; // reports kept in the browser
const EVENTS = 60; // recent goings-on kept for a report
const FRAMES = 90; // recent frame times kept
const STALL_MS = 3000; // a frame this late, the page in view: a stall
const STUCK_PER_SEC = 20; // this many errors in a second: it's stuck
const REPO_ISSUES = 'https://github.com/jakeforbes/Delightful-beest/issues/new';
const ISSUE_MAX = 6000; // characters of report that go in the issue's address

/* global __BUILD__ */
const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev';

export class CrashReporter {
  constructor() {
    this.game = null;
    this.events = [];
    this.frames = [];
    this.seen = new Set(); // kinds of error already reported this session
    this.recent = []; // times of recent errors (stuck?)
    this.lastFrameAt = performance.now();
    this.hiddenSince = document.visibilityState === 'hidden' ? performance.now() : null;
    this.notice = null;
    window.addEventListener('error', (e) => this.report(e.error ?? new Error(e.message), 'window error'));
    window.addEventListener('unhandledrejection', (e) => this.report(e.reason instanceof Error ? e.reason : new Error(String(e.reason)), 'unhandled rejection'));
    document.addEventListener('visibilitychange', () => {
      // (a phone locked or the tab hidden: frames stop, and that's no stall)
      this.hiddenSince = document.visibilityState === 'hidden' ? performance.now() : null;
      this.lastFrameAt = performance.now();
    });
    // console warnings and errors go in the log too
    for (const level of ['warn', 'error']) {
      const orig = console[level].bind(console);
      console[level] = (...args) => {
        this.note(`console.${level}`, args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ').slice(0, 200));
        orig(...args);
      };
    }
  }

  /** The running game (for the stage, meters and clock in a report). */
  attach(game) {
    this.game = game;
  }

  /** Something that happened, for the record: a gesture, a stage change… */
  note(what, detail = '') {
    this.events.push(`${(performance.now() / 1000).toFixed(2)}s ${what}${detail ? `: ${detail}` : ''}`);
    if (this.events.length > EVENTS) this.events.shift();
  }

  /** Every frame: its time, and whether it came seconds late (a stall). */
  frame(now) {
    const gap = now - this.lastFrameAt;
    this.lastFrameAt = now;
    this.frames.push(Math.round(gap));
    if (this.frames.length > FRAMES) this.frames.shift();
    if (gap > STALL_MS && this.hiddenSince == null && document.visibilityState === 'visible') {
      const err = new Error(`Stall: a frame came ${(gap / 1000).toFixed(1)} s late`);
      err.stack = '(no stack: the page hung; see the recent goings-on for what was happening)';
      this.report(err, 'stall');
    }
  }

  /** Run one step of the frame loop, catching what it throws. */
  guard(where, fn) {
    try {
      fn();
    } catch (err) {
      this.report(err, where);
    }
  }

  /** Write up an error: kept, logged, and (the first time it's seen) offered to be sent. */
  report(err, where) {
    const now = performance.now();
    this.recent = this.recent.filter((t) => now - t < 1000);
    this.recent.push(now);
    const stuck = this.recent.length >= STUCK_PER_SEC;
    const kind = `${where}|${err?.message}|${String(err?.stack ?? '').split('\n')[1] ?? ''}`;
    if (this.seen.has(kind) && !stuck) return; // (once each kind, this session)
    if (stuck && this.stuck) return;
    this.seen.add(kind);
    if (stuck) this.stuck = true;
    const report = this.build(err, where, stuck);
    // (the first error of the run, kept: when it's stuck, that's the one that started it)
    if (where !== 'stall') this.first ??= { where, message: report.message, stack: report.stack, gameTime: report.gameTime };
    if (stuck && this.first && this.first.message !== report.message) report.first = this.first;
    this.keep(report);
    this.note('REPORTED', `${where}: ${err?.message}`);
    window.__crashes = [...(window.__crashes ?? []), report]; // (for the automated tests)
    this.show(report);
  }

  build(err, where, stuck) {
    const g = this.game;
    let meters = {};
    try {
      meters = g?.stage?.meters?.(g) ?? {};
    } catch (e) {
      meters = { '(meters failed)': String(e?.message) };
    }
    return {
      when: new Date().toISOString(),
      where,
      stuck,
      message: String(err?.message ?? err),
      stack: String(err?.stack ?? '').split('\n').slice(0, 14).join('\n'),
      build: BUILD,
      url: location.href,
      device: `${navigator.userAgent} · ${innerWidth}x${innerHeight} @${devicePixelRatio}`,
      stage: g?.stageName ?? '-',
      gameTime: +(g?.gameTime ?? 0).toFixed(1),
      speed: g?.speed ?? 1,
      meters: Object.fromEntries(Object.entries(meters).map(([k, v]) => [k, String(v).slice(0, 80)])),
      recent: [...this.events],
      frameMs: [...this.frames].slice(-30),
    };
  }

  keep(report) {
    try {
      const all = [report, ...this.stored()].slice(0, KEEP);
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch {
      // (no storage here: private browsing, or full; the notice still offers it)
    }
  }

  /** The reports kept in the browser, newest first. */
  stored() {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? '[]');
    } catch {
      return [];
    }
  }

  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // (nothing to clear)
    }
  }

  /** A report as plain text, to share or paste. */
  text(r) {
    const lines = [
      `A Delightful Beest: ${r.stuck ? 'STUCK (errors every frame)' : r.where === 'stall' ? 'stall' : 'error'}`,
      `${r.message}`,
      '',
      `where: ${r.where}`,
      `when: ${r.when}`,
      `build: ${r.build}`,
      `stage: ${r.stage} · game time ${r.gameTime}s · speed ${r.speed}`,
      `url: ${r.url}`,
      `device: ${r.device}`,
      ...(r.first ? ['', `first error (game time ${r.first.gameTime}s, ${r.first.where}): ${r.first.message}`, ...r.first.stack.split('\n').slice(1, 9)] : []),
      '',
      'stack:',
      r.stack,
      '',
      'meters:',
      ...Object.entries(r.meters).map(([k, v]) => `  ${k}: ${v}`),
      '',
      'recent:',
      ...r.recent.map((e) => `  ${e}`),
      '',
      `frame ms: ${r.frameMs.join(' ')}`,
    ];
    return lines.join('\n');
  }

  /** Share it: the phone's share sheet, or (failing that) a copy to the clipboard. */
  async share(r) {
    const text = this.text(r);
    try {
      if (navigator.share) return await navigator.share({ title: 'Beest crash report', text });
    } catch {
      // (the share sheet closed: fall back to a copy)
    }
    try {
      await navigator.clipboard.writeText(text);
      this.flash('Report copied');
    } catch {
      this.flash('Could not copy: see the console');
      console.log(text);
    }
  }

  /** A new GitHub issue, filled in (the report trimmed to what an address can carry). */
  issue(r) {
    const title = `Crash: ${r.message}`.slice(0, 120);
    let body = '```\n' + this.text(r) + '\n```';
    if (body.length > ISSUE_MAX) body = body.slice(0, ISSUE_MAX - 20) + '\n…(trimmed)\n```';
    window.open(`${REPO_ISSUES}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=crash`, '_blank');
  }

  // ---------------------------------------------------------------- the notice

  show(r) {
    this.notice?.remove();
    const el = document.createElement('div');
    el.className = 'crash-notice';
    const head = r.stuck ? 'The game has got stuck.' : r.where === 'stall' ? 'The game froze for a moment.' : 'Something went wrong.';
    el.innerHTML = `<div class="crash-head">${head}</div><div class="crash-msg"></div><div class="crash-row"></div>`;
    el.querySelector('.crash-msg').textContent = r.message.slice(0, 140);
    const row = el.querySelector('.crash-row');
    const button = (label, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
      });
      row.appendChild(b);
    };
    button('Share report', () => this.share(r));
    button('Report on GitHub', () => this.issue(r));
    if (r.stuck) button('Reload', () => location.reload());
    button('Close', () => el.remove());
    // (touches on it are its own, not the game's)
    for (const ev of ['pointerdown', 'pointermove', 'pointerup']) el.addEventListener(ev, (e) => e.stopPropagation());
    document.body.appendChild(el);
    this.notice = el;
  }

  flash(text) {
    const head = this.notice?.querySelector('.crash-head');
    if (head) head.textContent = text;
  }
}

export const crash = new CrashReporter();
