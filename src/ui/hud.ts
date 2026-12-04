import { CONFIG } from '../config';
import { GRAB_NAMES, SCORING } from '../game/score';
import type { Session, SessionEvent } from '../game/session';

const CSS = `
#hud { position: fixed; inset: 0; pointer-events: none; font-family: "Arial Black", "Helvetica Neue", Arial, sans-serif;
  color: #fff; text-shadow: 3px 3px 0 #11325a, -1px -1px 0 #11325a; letter-spacing: 1px; user-select: none; }
#hud .score { position: absolute; top: 18px; left: 24px; font-size: 34px; }
#hud .score small, #hud .time small { display: block; font-size: 13px; opacity: .85; }
#hud .time { position: absolute; top: 18px; right: 24px; font-size: 28px; text-align: right; }
#hud .speed { position: absolute; bottom: 18px; right: 24px; font-size: 46px; text-align: right; font-style: italic; }
#hud .speed small { font-size: 16px; }
#hud .air { position: absolute; top: 18%; width: 100%; text-align: center; font-size: 30px; color: #ffe14d; }
#hud .air .mult { color: #ff6ad5; }
#hud .popup { position: absolute; top: 30%; width: 100%; text-align: center; font-size: 40px; transition: opacity .4s, transform .4s; }
#hud .popup.bail { color: #ff5a4d; }
#hud .help { position: absolute; bottom: 18px; left: 24px; font: 13px/1.5 monospace; text-shadow: 1px 1px 0 #000;
  background: rgba(10,25,50,.45); padding: 8px 12px; border-radius: 4px; transition: opacity 1s; }
#hud .finish { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; flex-direction: column;
  background: rgba(10,25,50,.35); font-size: 64px; }
#hud .finish div { font-size: 28px; margin-top: 8px; }
#hud .debug { position: absolute; top: 90px; left: 24px; font: 12px/1.4 monospace; text-shadow: 1px 1px 0 #000; white-space: pre; }
`;

export class Hud {
  private el: HTMLElement;
  private score: HTMLElement;
  private time: HTMLElement;
  private speed: HTMLElement;
  private air: HTMLElement;
  private popup: HTMLElement;
  private help: HTMLElement;
  private finish: HTMLElement;
  private debug?: HTMLElement;
  private popupTimer = 0;
  private helpTimer = 10;
  private fps = 60;

  constructor(root: HTMLElement) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.el = root;
    const mk = (cls: string) => {
      const d = document.createElement('div');
      d.className = cls;
      root.appendChild(d);
      return d;
    };
    this.score = mk('score');
    this.time = mk('time');
    this.speed = mk('speed');
    this.air = mk('air');
    this.popup = mk('popup');
    this.help = mk('help');
    this.help.innerHTML = [
      'A / D &nbsp;carve (spin in air)', 'W &nbsp;&nbsp;&nbsp;&nbsp;tuck', 'S &nbsp;&nbsp;&nbsp;&nbsp;brake',
      'SPACE hold, release to jump', 'Q / E grab (x2 air points)', 'R &nbsp;&nbsp;&nbsp;&nbsp;restart',
      '<i>let go of grabs before you land!</i>',
    ].join('<br>');
    this.finish = mk('finish');
    if (CONFIG.debug) this.debug = mk('debug');
  }

  handle(e: SessionEvent) {
    if (e.type === 'landed') {
      if (e.result.points <= 0) return;
      const grabs = e.result.grabs.map((g) => (g ? GRAB_NAMES[g] : '')).filter(Boolean).join(' + ');
      this.show(`+${e.result.points}<br><small>${grabs ? grabs + ' · ' : ''}AIR ${e.result.airTime.toFixed(1)}s</small>`);
    } else if (e.type === 'bailed') {
      this.show(e.lost > 0 ? `BAIL! <small>-${e.lost}</small>` : 'BAIL!', true);
    } else if (e.type === 'pop') {
      this.show('<small>POP!</small>');
      this.popupTimer = 0.6;
    } else if (e.type === 'finish') {
      this.finish.style.display = 'flex';
    }
  }

  private show(html: string, bail = false) {
    this.popup.innerHTML = html;
    this.popup.classList.toggle('bail', bail);
    this.popup.style.opacity = '1';
    this.popup.style.transform = 'scale(1)';
    this.popupTimer = 1.6;
  }

  reset() {
    this.finish.style.display = 'none';
    this.popup.style.opacity = '0';
  }

  update(session: Session, frameDt: number) {
    const s = session.score, r = session.rider;
    this.score.innerHTML = `<small>SCORE</small>${s.total}`;
    this.time.innerHTML = `<small>TIME</small>${fmtTime(session.time)}`;
    this.speed.innerHTML = `${Math.round(r.speed * 3.6)}<small> km/h</small>`;

    if (s.inAir && s.airTime > SCORING.minAirTime) {
      const mult = r.grab ? ` <span class="mult">x${SCORING.grabMultiplier} ${GRAB_NAMES[r.grab]}</span>` : '';
      this.air.innerHTML = `AIR ${s.airTime.toFixed(1)}s &nbsp;+${Math.round(s.pending)}${mult}`;
    } else {
      this.air.innerHTML = '';
    }

    if (this.popupTimer > 0) {
      this.popupTimer -= frameDt;
      if (this.popupTimer <= 0) { this.popup.style.opacity = '0'; this.popup.style.transform = 'scale(0.9)'; }
    }
    if (this.helpTimer > 0) {
      this.helpTimer -= frameDt;
      if (this.helpTimer <= 0) this.help.style.opacity = '0';
    }

    if (session.finished) {
      this.finish.innerHTML = `FINISH!<div>SCORE ${s.total} &nbsp;·&nbsp; TIME ${fmtTime(session.time)}</div><div>press R to ride again</div>`;
    }

    if (this.debug) {
      this.fps = this.fps * 0.95 + (1 / Math.max(frameDt, 1e-3)) * 0.05;
      this.debug.textContent = [
        `fps    ${this.fps.toFixed(0)}`,
        `state  ${r.state}${r.autopilot ? ' (autopilot)' : ''}`,
        `speed  ${r.speed.toFixed(1)} m/s`,
        `yawRt  ${r.yawRate.toFixed(2)} rad/s`,
        `charge ${r.charge.toFixed(2)}`,
        `ground ${r.groundKind}`,
        `pos    ${r.pos.x.toFixed(1)}, ${r.pos.y.toFixed(1)}, ${r.pos.z.toFixed(1)}`,
      ].join('\n');
    }
    void this.el;
  }
}

function fmtTime(t: number) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
