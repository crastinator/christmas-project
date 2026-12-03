import { t } from '../i18n';
import type { KeyAction } from '../input/keyboard';
import { clampToRadius, stickAxes } from '../input/stick';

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
  private readonly pressed: KeyAction[] = [];
  private pointer: number | null = null;
  private origin = { x: 0, y: 0 };
  private drag = { x: 0, y: 0 };
  private enabled: boolean;
  private playing = false;

  constructor(parent: HTMLElement) {
    this.enabled = window.matchMedia('(pointer: coarse)').matches;
    this.base.append(this.knob);
    const buttons = el('div', 'touch-buttons');
    buttons.append(
      this.rotateButton('rotateLeft', '⟲', t('touch.rotateLeft')),
      this.rotateButton('rotateRight', '⟳', t('touch.rotateRight')),
    );
    this.root.append(this.base, buttons);
    parent.append(this.root);

    // A touch anywhere switches the controls on (e.g. a laptop with a touch screen).
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !this.enabled) {
        this.enabled = true;
        this.sync();
      }
    });
    this.root.addEventListener('pointerdown', (e) => {
      if (this.pointer !== null) return;
      e.preventDefault();
      this.pointer = e.pointerId;
      this.root.setPointerCapture(e.pointerId);
      this.origin = { x: e.clientX, y: e.clientY };
      this.drag = { x: 0, y: 0 };
      this.root.classList.add('dragging');
      this.draw();
    });
    this.root.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointer) return;
      this.drag = { x: e.clientX - this.origin.x, y: e.clientY - this.origin.y };
      this.draw();
    });
    const release = (e: PointerEvent): void => {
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

  axes(): { x: number; y: number } {
    if (this.pointer === null) return { x: 0, y: 0 };
    return stickAxes(this.drag.x, this.drag.y, RADIUS);
  }

  /** Edge-triggered actions since the last call. */
  drain(): KeyAction[] {
    return this.pressed.splice(0);
  }

  private rotateButton(action: KeyAction, glyph: string, label: string): HTMLButtonElement {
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

function el(tag: string, className: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}
