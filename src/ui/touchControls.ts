import { t } from '../i18n';
import type { Action } from '../input/actions';
import { pinchZoomDelta } from '../input/pinch';
import { clampToRadius, stickAxes } from '../input/stick';
import { el } from './dom';

/** Stick radius in CSS pixels. */
const RADIUS = 56;

/**
 * On-screen controls for touch screens: a floating stick (touch anywhere and drag) and camera
 * rotation buttons. Exposes the same shape as KeyboardInput, so the game loop treats them alike.
 */
export class TouchControls {
  private readonly root = el('div', 'touch-controls');
  private readonly base = el('div', 'touch-stick');
  private readonly knob = el('div', 'touch-knob');
  private readonly pressed: Action[] = [];
  private pointer: number | null = null;
  private origin = { x: 0, y: 0 };
  private drag = { x: 0, y: 0 };
  /** Two fingers down: a pinch zooms the camera and the stick rests. */
  private readonly pinch = new Map<number, { x: number; y: number }>();
  private pinchSpread = 0;
  private zoom = 0;
  private enabled: boolean;
  private playing = false;
  private readonly action = document.createElement('button');

  constructor(parent: HTMLElement) {
    this.enabled = window.matchMedia('(pointer: coarse)').matches;
    this.base.append(this.knob);
    const buttons = el('div', 'touch-buttons');
    buttons.append(
      this.rotateButton('rotateCamLeft', '⟲', t('touch.rotateLeft')),
      this.rotateButton('rotateCamRight', '⟳', t('touch.rotateRight')),
    );
    this.action.type = 'button';
    this.action.className = 'touch-action';
    this.action.disabled = true;
    this.action.textContent = t('act.none');
    this.action.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!this.action.disabled) this.pressed.push('interact');
    });
    this.action.addEventListener('click', (e) => {
      if (e.detail === 0 && !this.action.disabled) this.pressed.push('interact');
    });
    this.root.append(this.base, buttons, this.action);
    parent.append(this.root);

    // A touch anywhere switches the controls on (e.g. a laptop with a touch screen).
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !this.enabled) {
        this.enabled = true;
        this.sync();
      }
    });
    this.root.addEventListener('pointerdown', (e) => {
      if (this.pointer !== null || this.pinch.size > 0) {
        this.startPinch(e);
        return;
      }
      e.preventDefault();
      this.pointer = e.pointerId;
      this.root.setPointerCapture(e.pointerId);
      this.origin = { x: e.clientX, y: e.clientY };
      this.drag = { x: 0, y: 0 };
      this.root.classList.add('dragging');
      this.draw();
    });
    this.root.addEventListener('pointermove', (e) => {
      if (this.pinch.has(e.pointerId)) {
        this.pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const spread = this.spread();
        this.zoom += pinchZoomDelta(this.pinchSpread, spread);
        this.pinchSpread = spread;
        return;
      }
      if (e.pointerId !== this.pointer) return;
      this.drag = { x: e.clientX - this.origin.x, y: e.clientY - this.origin.y };
      this.draw();
    });
    const release = (e: PointerEvent): void => {
      if (this.pinch.has(e.pointerId)) {
        // Lifting either finger ends the pinch; a new touch starts the stick again.
        this.pinch.clear();
        this.pinchSpread = 0;
        return;
      }
      if (e.pointerId === this.pointer) this.reset();
    };
    this.root.addEventListener('pointerup', release);
    this.root.addEventListener('pointercancel', release);
    window.addEventListener('blur', () => {
      this.reset();
    });
    this.sync();
  }

  /** Shown only while playing and only once a touch screen is known. */
  setPlaying(playing: boolean): void {
    this.playing = playing;
    if (!playing) this.reset();
    this.sync();
  }

  /** The verb of what the elf can use now, or null: the action button shows it. */
  setAction(label: string | null): void {
    const text = label ?? t('act.none');
    if (this.action.textContent !== text) this.action.textContent = text;
    this.action.disabled = label === null;
  }

  axes(): { x: number; y: number } {
    if (this.pointer === null) return { x: 0, y: 0 };
    return stickAxes(this.drag.x, this.drag.y, RADIUS);
  }

  /** Edge-triggered actions since the last call. */
  drain(): Action[] {
    return this.pressed.splice(0);
  }

  /** Pinch zoom since the last call: > 0 zooms out (fingers closing). */
  drainZoom(): number {
    const z = this.zoom;
    this.zoom = 0;
    return z;
  }

  /** A second finger: the stick lets go and the two fingers pinch. */
  private startPinch(e: PointerEvent): void {
    if (this.pinch.size >= 2) return;
    e.preventDefault();
    this.root.setPointerCapture(e.pointerId);
    if (this.pointer !== null) {
      // The stick finger becomes the pinch's first finger, where it is now.
      this.pinch.set(this.pointer, {
        x: this.origin.x + this.drag.x,
        y: this.origin.y + this.drag.y,
      });
      this.reset();
    }
    this.pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.pinchSpread = this.spread();
  }

  private spread(): number {
    const [a, b] = [...this.pinch.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private rotateButton(action: Action, glyph: string, label: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'touch-rotate';
    b.textContent = glyph;
    b.setAttribute('aria-label', label);
    b.addEventListener('pointerdown', (e) => {
      // Do not start a stick drag under the button; react on press, not on the later click.
      e.stopPropagation();
      e.preventDefault();
      this.pressed.push(action);
    });
    b.addEventListener('click', (e) => {
      if (e.detail === 0) this.pressed.push(action);
    });
    return b;
  }

  private reset(): void {
    this.pointer = null;
    if (!this.playing) {
      this.pinch.clear();
      this.pinchSpread = 0;
      this.zoom = 0;
    }
    this.drag = { x: 0, y: 0 };
    this.root.classList.remove('dragging');
    this.base.style.removeProperty('left');
    this.base.style.removeProperty('top');
    this.knob.style.transform = '';
  }

  private draw(): void {
    this.base.style.left = `${this.origin.x}px`;
    this.base.style.top = `${this.origin.y}px`;
    const k = clampToRadius(this.drag.x, this.drag.y, RADIUS);
    this.knob.style.transform = `translate(${k.x}px, ${k.y}px)`;
  }

  private sync(): void {
    this.root.hidden = !(this.enabled && this.playing);
  }
}
