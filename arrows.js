// Crisp inline SVG arrow artwork so mobile browsers never substitute emoji glyphs.
const PATHS = {
  ne: 'M3.5 12.5 12.5 3.5M6 3.5h6.5V10',
  se: 'M3.5 3.5l9 9M12.5 6v6.5H6',
  r: 'M2.5 8h11M9 3.5 13.5 8 9 12.5',
  l: 'M13.5 8h-11M7 3.5 2.5 8 7 12.5',
  u: 'M8 13.5v-11M3.5 7 8 2.5 12.5 7',
  d: 'M8 2.5v11M3.5 9 8 13.5 12.5 9',
  enter: 'M13 3.5v4a2 2 0 0 1-2 2H3M6.5 6 3 9.5 6.5 13',
};

export function arrowSVG(dir = 'ne', className = '') {
  const d = PATHS[dir] || PATHS.ne;
  const cls = `ui-arrow ui-arrow-${dir}${className ? ` ${className}` : ''}`;
  return `<svg class="${cls}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

export function createArrow(dir = 'ne', className = '') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', `ui-arrow ui-arrow-${dir}${className ? ` ${className}` : ''}`);
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.6');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', PATHS[dir] || PATHS.ne);
  svg.append(path);
  return svg;
}
