import { App } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

/** What only the installed app has. In a browser, where Milo is developed and tested, plain stand-ins take its place. */
export const isApp = Capacitor.isNativePlatform();

/** This phone's key and the computer it belongs to: in Android's secure storage, encrypted with a key that cannot leave the phone. */
export const vault = {
  async get(key: string): Promise<string | null> {
    if (!isApp) return localStorage.getItem(key);
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    const value = await SecureStorage.get(key);
    return typeof value === 'string' ? value : null;
  },
  async set(key: string, value: string) {
    if (!isApp) return localStorage.setItem(key, value);
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    await SecureStorage.set(key, value);
  },
  async remove(key: string) {
    if (!isApp) return localStorage.removeItem(key);
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    await SecureStorage.remove(key);
  },
};

/** Whether this phone can ask for a fingerprint, a face or its PIN. */
export async function canLock() {
  if (!isApp) return false;
  const { BiometricAuth } = await import('@aparajita/capacitor-biometric-auth');
  const found = await BiometricAuth.checkBiometry();
  return found.isAvailable || found.deviceIsSecure;
}
/** Throws when it is not the owner, or they changed their mind. */
export async function itsYou(reason: string) {
  const { BiometricAuth } = await import('@aparajita/capacitor-biometric-auth');
  await BiometricAuth.authenticate({ reason, allowDeviceCredential: true, androidTitle: 'Milo', androidSubtitle: reason });
}

/** The user wants to be asked for their fingerprint, face or PIN. */
export const LOCK = 'milo.lock';
/** Before an approval, when the user wants that. */
export async function confirmOwner(reason: string) {
  if (localStorage.getItem(LOCK) === 'on') await itsYou(reason);
}

/** Calls back when the app comes to the front, the network changes, a `milo://` link arrives, or the back button is pressed. */
export function onPhoneEvents(events: { front(): void; link(url: string): void; back(): void }) {
  window.addEventListener('online', events.front);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && events.front());
  if (!isApp) return;
  void App.addListener('appUrlOpen', ({ url }) => events.link(url));
  void App.getLaunchUrl().then((launch) => launch?.url && events.link(launch.url));
  void App.addListener('backButton', () => events.back());
}
/** Clock and battery in the colour that can be read on Milo's background. */
export const barsFor = (light: boolean) => void (isApp && SystemBars.setStyle({ style: light ? SystemBarsStyle.Light : SystemBarsStyle.Dark }));
export const leaveApp = () => void (isApp && App.minimizeApp());

/** The name the computer lists: the phone's model, as its browser part tells it. */
export function phoneName() {
  const model = navigator.userAgent.match(/Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/)?.[1]?.trim();
  return model && model !== 'K' ? model : /iPhone/.test(navigator.userAgent) ? 'iPhone' : isApp ? 'Android phone' : 'Phone';
}
