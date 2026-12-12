// Use paths so platform emoji fonts cannot change the arrow's appearance.
export function arrow(direction) {
  const rotation = { up: -90, down: 90, external: -45 }[direction];
  return `<svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path transform="rotate(${rotation} 10 10)" d="M2 10h16m-6-6 6 6-6 6"/></svg>`;
}
