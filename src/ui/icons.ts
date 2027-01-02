const paths = {
  lock: 'M6 10h12v11H6Z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  play: 'M7 4v16l13-8Z',
  close: 'M5 5l14 14M19 5 5 19',
  mail: 'M2 5h20v14H2ZM2 5l10 8L22 5M3 18l6-7m12 7-6-7',
  bridge: 'M2 6q10 10 20 0M2 3v18M22 3v18M2 17h20M7 10v7m5-6v6m5-7v7',
  coal: 'M3 17 2 11l6-6 10-1 4 7-3 7-7 3ZM2 11l9 1 7-8m-7 8 1 9',
  snowman: 'M8 3h8v4H8ZM6 7h12M8 7a5 5 0 1 0 8 0 M8 14a6 5 0 1 0 8 0M12 17v.1M7 16l-5-3m15 3 5-3',
  bauble: 'M9 6V3h6v3m-3 0a8 8 0 1 0 .1 0M5 11l4 4 3-4 3 4 4-4M7 18h10',
  laugh: 'M3 5v8a9 9 0 0 0 18 0V5M7 10l2-1m6 0 2 1m-9 4q4 8 8 0Z',
  icicle: 'M2 4h20l-4 11-2-9-5 16L8 6l-3 7Z',

  drift: 'M1 20h22 M2 20q3-8 8-8 4 0 6 4 4-1 6 4 M6 5v.1 M12 3v.1 M18 6v.1 M9 8v.1 M15 9v.1',
  star: 'M12 1 14.6 8.7 23 12 14.6 15.3 12 23 9.4 15.3 1 12 9.4 8.7Z M12 1V23 M1 12H23',
  lamp: 'M10 5V3a2 2 0 0 1 4 0v2 M4 9l5-4h6l5 4H4Zm2 0 1.5 10h9L18 9M6 22h12M12 11q-5 6 0 6 4-1 0-6Z',
  book: 'M12 6Q7 2 2 4v15q5-2 10 2 5-4 10-2V4q-5-2-10 2v15 M5 8l4 1 M5 12l4 1 M15 9l4-1 M15 13l4-1',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3Z M9 2v17 M15 5v17 M17 9l3 3m0-3-3 3',
  info: 'M12 8h.1 M10 12h2v5m-2 0h4 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  tune: 'M3 6h4m4 0h10 M3 12h11m4 0h3 M3 18h5m4 0h9 M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M12 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  next: 'M8 5l7 7-7 7',
  prev: 'M16 5l-7 7 7 7',
  more: 'M4 12h1m6.5 0h1m6.5 0h1',
  ice: 'M12 1v22 M8 4l4 4 4-4 M8 20l4-4 4 4 M2 6l20 12M3 10l5-1-2-5 M21 14l-5 1 2 5 M2 18 22 6M3 14l5 1-2 5 M21 10l-5-1 2-5',
  tree: 'M12 2 6 10h3l-5 6h4l-5 4h18l-5-4h4l-5-6h3Z M12 20v3',
  paw: 'M5 18q7-13 14 0c1 6-5 2-7 2s-8 4-7-2Z M6 10a2 2.7 0 1 1-4 0 2 2.7 0 1 1 4 0 M22 10a2 2.7 0 1 1-4 0 2 2.7 0 1 1 4 0 M11 6a2 3 0 1 1-4 0 2 3 0 1 1 4 0 M17 6a2 3 0 1 1-4 0 2 3 0 1 1 4 0',
  key: 'M13 11a5.5 5.5 0 1 0-3-3L2 16v5h5v-3h3v-3Z M17 6h.1',
  gift: 'M2 8h20v5H2Zm2 5v8h16v-8M12 8v13 M12 8C1 8 4-5 12 8 20-5 23 8 12 8Z',
  bolt: 'M14 1 4 14h7l-1 9 10-14h-7Z',
  wind: 'M2 8h11a3 3 0 1 0-3-3 M4 12h15a3 3 0 0 0 0-6 M1 16h12a3 3 0 1 1-3 3',
  moon: 'M19 18A10 10 0 0 1 9 2a10 10 0 1 0 10 16Z M18 3v7m-3-4h6',
  flag: 'M4 22V2m0 2c5-6 10 5 17 0l-3 6 3 5c-7 5-12-6-17 0',
};
export type Icon = keyof typeof paths;
const curseIcons: Record<number, Icon> = {
  1: 'drift',
  2: 'icicle',
  3: 'coal',
  4: 'flag',
  5: 'key',
  8: 'wind',
  9: 'moon',
  11: 'ice',
  12: 'snowman',
  14: 'laugh',
  15: 'tree',
  16: 'gift',
  17: 'bauble',
  18: 'paw',
};
export function curseIcon(day: number | undefined): SVGSVGElement {
  return icon(curseIcons[day ?? 0] ?? 'star');
}

export function icon(name: Icon): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<path d="${paths[name]}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  return svg;
}
