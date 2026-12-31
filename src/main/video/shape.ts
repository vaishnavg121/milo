export const FPS = 30;
export type Shape = 'tall' | 'wide';
export const SIZE: Record<Shape, { width: number; height: number }> = { tall: { width: 1080, height: 1920 }, wide: { width: 1920, height: 1080 } };
