import { WebPlugin } from '@capacitor/core';
import { bytesOf, type FilesPlugin } from './saveFiles';

/** In a browser: its own downloads. */
export class FilesStandIn extends WebPlugin implements FilesPlugin {
  private kept = new Map<string, { name: string; parts: Uint8Array<ArrayBuffer>[] }>();
  private link(id: string) {
    const { name, parts } = this.kept.get(id)!;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(parts));
    a.download = name;
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    return a;
  }
  async begin({ name }: { name: string }) {
    const id = crypto.randomUUID();
    this.kept.set(id, { name, parts: [] });
    return { id };
  }
  async add({ id, data }: { id: string; data: string }) {
    this.kept.get(id)!.parts.push(bytesOf(data));
  }
  async save({ id }: { id: string }) {
    this.link(id).click();
    return { saved: true };
  }
  async open() {
    return { opened: false };
  }
  async share({ id }: { id: string }) {
    this.link(id).click();
  }
}
