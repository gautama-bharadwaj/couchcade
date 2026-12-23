// The new look's phone mode for turn-based screens: 'turn' (flooded in your seat colour) when the
// screen asks this phone to do something, 'wait' (night blue) otherwise. Hidden-role games use it
// only on screens where everyone can see who is acting, so the colour never gives a role away.
export function phoneMode(screen) {
  const open = (screen.choose && !screen.choose.locked && screen.choose.options?.some((o) => !o.disabled))
    || screen.hand?.cards?.some((c) => c.playable !== false)
    || screen.input
    || (screen.grid && !screen.grid.locked)
    || (screen.wheel && !screen.wheel.locked)
    || (screen.sketch && !screen.sketch.locked)
    || screen.actions?.some((a) => !a.disabled && a.style !== 'secondary');
  return open ? 'turn' : 'wait';
}
