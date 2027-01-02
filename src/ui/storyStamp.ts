import type { StringKey } from '../i18n';

// A different miniature landscape for each chapter. Decorative, including when locked.
const landscapes: Partial<Record<StringKey, readonly [string, string]>> = {
  'story.prologue': [
    '#39516a',
    `<path fill="#ffda84" d="m33 3 2 9 10 3-10 2-2 10-3-10-10-2 10-3Z"/>
    <path d="M4 35 15 24l10 10v10H4Z"/><path fill="#c1563d" d="M2 35 15 22l13 13h-4l-9-8-9 8Z"/><path fill="#e19b44" d="M12 33h6v6h-6Z"/>`,
  ],
  'memory.forest.title': [
    '#386058',
    `<circle cx="39" cy="13" r="7" fill="#ffdc8c"/>
    <path d="m0 36 7-14-4 2L10 8l7 16-4-2 7 14 9-18-5 3 6-14 8 16-5-3 9 18 7-13-3 1 5-11 5 13-3-1 6 13H0Z"/>`,
  ],
  'memory.lakes.title': [
    '#50738a',
    `<path d="M0 27 16 11l10 10 6-5 9 10 9-9 8 10v6H0Z"/>
    <path fill="#aac9cb" d="M1 30h56L23 43H0Z"/><path stroke="white" d="m25 31-5 4 17 2-8 3M5 33h11"/>`,
  ],
  'memory.bridges.title': [
    '#965342',
    `<circle cx="17" cy="14" r="8" fill="#ffcf80"/>
    <path d="M0 24h14v16H0ZM43 24h15v16H43Z"/><path fill="none" stroke="#fff3d4" stroke-width="2" d="M3 29h52M10 15v20m38-20v20M9 17q20 16 40 0M23 24v4m11-4v4"/>`,
  ],
  'memory.cave.title': [
    '#473e5a',
    `<path d="M0 37 15 15l4 4L31 5l19 24 6-4 5 14Z"/><path fill="#9390a4" d="M9 39 30 14l-2 8 9-2 9 19Z"/><path fill="#413752" d="M24 39q6-23 13 0Z"/><circle cx="31" cy="34" r="2" fill="#ffcf78"/>`,
  ],
};

export function storyStamp(key: StringKey): SVGSVGElement {
  const [sky, scene] = landscapes[key] ?? ['#516872', ''];
  const stamp = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  stamp.setAttribute('viewBox', '0 0 56 44');
  stamp.setAttribute('aria-hidden', 'true');
  stamp.classList.add('story-stamp');
  stamp.innerHTML = `<rect width="56" height="44" fill="${sky}"/>
    <g fill="#fff1cd"><path d="M0 38q18-6 28-1t28-2v9H0Z"/>
    <path stroke="#fff1cd" stroke-width="2" stroke-linecap="round" d="M5 8h0m15 1h0m-6 9h0m32-11h0m4 10h0M26 23h0"/>${scene}</g>`;
  return stamp;
}
