export const zoomSteps = [0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.75, 2] as const;

/** Wheel distance for one step: a mouse wheel notch reports about 100. */
const STEP = 100;
/** The shortest time between two steps, so a fast spin or a pinch stays under control. */
const PAUSE_MS = 140;

/**
 * Turns Ctrl+wheel and touchpad pinches into single zoom steps. A touchpad sends many small
 * events; they add up to one step instead of one step each.
 */
export function wheelZoom() {
  let sum = 0;
  let last = 0;
  let stepped = -PAUSE_MS;
  return (deltaY: number, at: number): 'in' | 'out' | null => {
    if (at - last > 300 || Math.sign(deltaY) !== Math.sign(sum)) sum = 0;
    last = at;
    sum += deltaY;
    if (Math.abs(sum) < STEP) return null;
    if (at - stepped < PAUSE_MS) return null;
    const action = sum < 0 ? 'in' : 'out';
    sum = 0;
    stepped = at;
    return action;
  };
}
