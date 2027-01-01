export const FPS = 30;
export type Shape = 'tall' | 'wide';
/** Where the captions stand, from and to, in pixels from the top. Upright, the apps put their buttons over about the last 420. */
export const CAPTIONS: Record<Shape, [number, number]> = { tall: [1340, 1470], wide: [910, 1030] };
export const SIZE: Record<Shape, { width: number; height: number }> = { tall: { width: 1080, height: 1920 }, wide: { width: 1920, height: 1080 } };
