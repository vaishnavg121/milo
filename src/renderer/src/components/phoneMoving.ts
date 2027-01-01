import { useSyncExternalStore } from 'react';

/** Whether the phone's start page moves. Each phone keeps that for itself, so the computer's switch leaves it alone. */
const KEY = 'milo.moving';
const CHANGED = 'milo:moving';
const read = () => localStorage.getItem(KEY) !== 'off';
const listen = (told: () => void) => {
  window.addEventListener(CHANGED, told);
  return () => window.removeEventListener(CHANGED, told);
};
export const usePhoneMoving = () => useSyncExternalStore(listen, read);
export function setPhoneMoving(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
  window.dispatchEvent(new Event(CHANGED));
}
