import { WebPlugin } from '@capacitor/core';
import type { UpdatePlugin } from './update';

/** In a browser there is nothing to install. Tests say which build this is supposed to be. */
export class UpdateStandIn extends WebPlugin implements UpdatePlugin {
  async me() {
    return { build: Number(localStorage.getItem('milo.build')) || 0, key: 'a'.repeat(64) };
  }
  async download({ bytes }: { bytes: number }) {
    for (const part of [0.3, 0.7, 1]) {
      this.notifyListeners('progress', { done: Math.round(bytes * part) });
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  async install() {
    // Android asks for the permission the first time.
    const allowed = localStorage.getItem('milo.may') === 'yes';
    localStorage.setItem('milo.may', 'yes');
    return { allowed };
  }
}
