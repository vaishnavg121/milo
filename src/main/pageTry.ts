/**
 * Uses a page the way a person would: clicks its buttons in every section, fills in its forms with ordinary
 * values, saves, and opens it again. It knows nothing about the project, so it reports only what is wrong in any:
 * errors, things that vanish or appear only after opening the page again, and dialogs one can see through.
 */
export type PageTry = { faults: string[]; notes: string[]; tried: number };

type Tools = {
  /** Runs code in the page. */
  run: <T>(code: string) => Promise<T>;
  /** Opens the page anew; `fresh` also forgets everything it stored. */
  open: (fresh: boolean) => Promise<void>;
  /** The errors of the page so far. */
  errors: () => string[];
  menu: string;
};

export const SAMPLE = 'Milo sample';
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Shared by the pieces below. Runs in the page. */
const HELP = `
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getClientRects().length > 0;
  const name = (e) => (e.innerText || e.getAttribute('aria-label') || e.title || '').trim().replace(/\\s+/g, ' ').slice(0, 60);
  const FIELDS = 'input:not([type=hidden]):not([type=file]):not([type=button]):not([type=submit]):not([type=reset]):not([type=image]),textarea,select';
  const fields = (root) => [...root.querySelectorAll(FIELDS)].filter((e) => shown(e) && !e.disabled && !e.readOnly);
  const text = () => document.body.innerText + '\\n' + [...document.querySelectorAll('input,textarea')].filter(shown).map((e) => e.value).join('\\n');
  // Many pages build their dialogs from plain elements: one that is fixed over most of the window is a dialog too.
  const covers = (e) => { const s = getComputedStyle(e); if (s.position !== 'fixed' || s.pointerEvents === 'none') return false; const r = e.getBoundingClientRect(); return r.width >= innerWidth * 0.8 && r.height >= innerHeight * 0.8 && e.innerText.trim() !== ''; };
  const layers = () => { const all = [...document.body.querySelectorAll('*')].filter((e) => (e.matches('dialog[open],[role=dialog],[role=alertdialog]') || covers(e)) && shown(e)); return all.filter((e) => !all.some((o) => o !== e && e.contains(o))); };
  const menu = () => new Set([...document.querySelectorAll('[role=tab], nav a, nav button, [role=navigation] a, [role=navigation] button')]);
  const buttons = () => { const m = menu(); return [...document.querySelectorAll('button,[role=button],input[type=submit],input[type=button]')].filter((e) => shown(e) && !e.disabled && e.getAttribute('aria-disabled') !== 'true' && !m.has(e)); };
`;
const LIST = `(() => { ${HELP}
  const out = [];
  for (const e of buttons()) {
    const n = name(e) || e.value || '';
    if (!n || /download|export|import|upload|print|copy|share|full ?screen/i.test(n) || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true' || (e.getAttribute('aria-current') || 'false') !== 'false') continue;
    if (!out.includes(n)) out.push(n);
  }
  return out;
})()`;
const STATE = `(() => { ${HELP}
  let stored = '';
  try { stored = JSON.stringify(localStorage); } catch {}
  const s = getComputedStyle(document.body), h = getComputedStyle(document.documentElement);
  return { all: document.documentElement.outerHTML + text() + stored + location.hash + scrollY + [...document.querySelectorAll('*')].indexOf(document.activeElement), text: text(), fields: fields(document).length, stored: stored.length > 2, layers: layers().length, heads: [...document.querySelectorAll('h1,h2')].filter(shown).map((e) => e.innerText).join('|'),
    look: [s.backgroundColor, s.backgroundImage, s.color, h.backgroundColor, h.backgroundImage].join('|') };
})()`;
type State = { all: string; text: string; fields: number; stored: boolean; layers: number; heads: string; look: string };
const CLICK = (label: string) => `(() => { ${HELP}
  const e = buttons().find((b) => (name(b) || b.value) === ${JSON.stringify(label)});
  if (!e) return null;
  const box = e.closest('form,dialog,[role=dialog]');
  if (box && fields(box).some((f) => !/^(checkbox|radio|range|color)$/.test(f.type)) && (e.type === 'submit' && e.closest('form') || /^(add|save|create)\\b/i.test(name(e)))) return 'form';
  e.click();
  return 'clicked';
})()`;
/** Fills the open form with ordinary values and saves it. */
const FILL = (label: string) => `(() => { ${HELP}
  const opener = buttons().find((b) => (name(b) || b.value) === ${JSON.stringify(label)});
  const box = layers().at(-1) || (opener && fields(opener.closest('form') || opener).length ? opener.closest('form') : null) || [...document.querySelectorAll('form')].filter((f) => shown(f) && fields(f).length).at(-1);
  if (!box) return null;
  const set = (e, v) => {
    const proto = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement : e instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(e, v);
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  };
  let named = false, hour = 10;
  const day = new Date(Date.now() + 7 * 864e5), two = (n) => String(n).padStart(2, '0'), date = day.getFullYear() + '-' + two(day.getMonth() + 1) + '-' + two(day.getDate());
  for (const e of fields(box)) {
    // A number, a time or a length in a plain text field: what stands there is a good value.
    const counts = /^(numeric|decimal|tel)$/.test(e.inputMode || '') || /^\\d/.test(e.value || '');
    if (counts && e.type !== 'date' && e.type !== 'time' && !(e instanceof HTMLSelectElement)) { if (!e.value) set(e, '10'); continue; }
    if (e instanceof HTMLSelectElement) { if (!e.value) { const o = [...e.options].find((o) => o.value && !o.disabled); if (o) set(e, o.value); } }
    else if (e.type === 'date') set(e, e.max && e.max < date ? e.max : e.min && e.min > date ? e.min : date);
    else if (e.type === 'time') set(e, two(hour++) + ':00');
    else if (e.type === 'datetime-local') set(e, date + 'T10:00');
    else if (e.type === 'month') set(e, date.slice(0, 7));
    else if (e.type === 'number') { if (!e.value) set(e, String(Math.max(Number(e.min || 1), Math.min(Number(e.max || 10), 10)))); }
    else if (e.type === 'email') set(e, 'sample@example.com');
    else if (e.type === 'url') set(e, 'https://example.com');
    else if (e.type === 'checkbox' || e.type === 'radio') { if (e.required && !e.checked) e.click(); }
    else if (e.type === 'text' || e.type === 'search' || e instanceof HTMLTextAreaElement) {
      const v = named ? ${JSON.stringify(SAMPLE)} + ' note' : ${JSON.stringify(SAMPLE)};
      if (!e.value || !named) { if (e.maxLength > 0 && e.maxLength < v.length) set(e, v.slice(0, e.maxLength)); else { set(e, v); named = true; } }
    }
  }
  const all = [...box.querySelectorAll('button,input[type=submit]')].filter((b) => shown(b) && !b.disabled);
  const save = all.find((b) => /^(save|add|create|done|ok|apply|update|submit|start|begin)\\b/i.test(name(b) || b.value)) || all.find((b) => b.type === 'submit' && b.closest('form'));
  if (!save) return null;
  const word = name(save) || save.value;
  save.click();
  return { word, named };
})()`;
/** The page's own question before it deletes something. */
const AGREE = `(() => { ${HELP}
  const box = layers().at(-1);
  if (!box || fields(box).some((f) => f.type !== 'checkbox')) return false;
  const yes = [...box.querySelectorAll('button')].find((b) => shown(b) && /\\b(delete|remove|clear|reset|yes|confirm|ok|start|begin|continue|switch|change|apply)\\b/i.test(name(b)) && !/^(cancel|keep|no)\\b/i.test(name(b)));
  yes?.click();
  return Boolean(yes);
})()`;
const CLEAR_LAYER = `(() => { ${HELP}
  const box = layers().at(-1);
  if (!box) return false;
  const solid = (e) => { const s = getComputedStyle(e), c = /rgba\\(.*, ([\\d.]+)\\)$/.exec(s.backgroundColor); return s.backgroundImage !== 'none' || (s.backdropFilter || 'none') !== 'none' || (c ? Number(c[1]) > 0.8 : s.backgroundColor !== 'transparent'); };
  const word = [...box.querySelectorAll('h1,h2,h3,h4,label,p,button')].filter((e) => shown(e) && !e.matches('button')).at(0) || box;
  for (let e = word; e && e !== document.body; e = e.parentElement) if ((box.contains(e) || /fixed|absolute/.test(getComputedStyle(e).position)) && solid(e)) return false;
  return true;
})()`;
/** Fields that the page itself marks as wrong: it refused the sample, so nothing is lost. */
const REFUSED = `(() => { ${HELP} return fields(document).some((e) => e.getAttribute('aria-invalid') === 'true' || e.matches(':user-invalid')); })()`;
/** Fades and slides come to their end first, as a person would wait for them. */
const SETTLE = `Promise.race([Promise.all(document.getAnimations().filter((a) => (a.effect?.getComputedTiming().endTime ?? Infinity) < 3000).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]).then(() => 1)`;
const CLOCK = /(?<!\d)\d{1,2}:\d{2}(?!\d)/;

const TAKES = /\b(delete|remove|clear|reset|empty)\b/i;
const MOST = 45;

export async function tryPage({ run, open, errors, menu }: Tools, sections: string[], until: number): Promise<PageTry> {
  const faults: string[] = [];
  const look = async () => {
    await run(SETTLE);
    return run<State>(STATE);
  };
  const dead: string[] = [];
  const notes: string[] = [];
  const seen = new Set<string>();
  let tried = 0;
  const left = () => Date.now() < until && tried < MOST;
  await open(true);
  const known = new Set(errors());
  for (const section of [null, ...sections]) {
    const at = section ? ` in “${section}”` : '';
    const go = async (fresh: boolean) => {
      await open(fresh);
      // A question to the user is answered with yes: this copy of the data is thrown away.
      await run('window.confirm = () => true; window.miloSaid = []; window.alert = (m) => { window.miloSaid.push(String(m)); }; window.prompt = () => null; 1');
      if (section) await run(`${menu}.get(${JSON.stringify(section)})?.click()`);
      await pause(300);
    };
    if (!left()) break;
    await go(true);
    // “Done: Essay” and “Done: Report” are one kind of button: two of a kind are enough.
    const kinds = new Map<string, number>();
    const names = (await run<string[]>(LIST)).filter((n) => {
      const kind = n.replace(/[\d:]+/g, '#').split(/\s+/).slice(0, 1).join(' ').toLowerCase();
      kinds.set(kind, (kinds.get(kind) || 0) + 1);
      return !seen.has(n) && kinds.get(kind)! <= 2;
    });
    for (const label of names.slice(0, 14)) {
      if (!left()) break;
      seen.add(label);
      tried++;
      await go(true);
      const failed = async (then = '') => {
        // A page that catches its own error and shows it in a message has failed all the same.
        for (const said of await run<string[]>('(window.miloSaid || []).splice(0)').catch(() => []))
          if (/\b(error|failed|undefined|not defined|not a function|cannot|could not|NaN|\[object)/i.test(said) && !faults.some((f) => f.includes(said.slice(0, 200)))) faults.push(`${then ? `After “${label}”${at}, a click on “${then}”` : `A click on “${label}”${at}`}: the page shows the message “${said.slice(0, 200)}”.`);
        for (const e of errors())
          if (!known.has(e)) {
            known.add(e);
            faults.push(`${then ? `After “${label}”${at}, a click on “${then}”` : `A click on “${label}”${at}`}: ${e}`);
          }
      };
      const before = await look();
      const did = await run<string | null>(CLICK(label));
      if (!did) continue;
      let after = before;
      if (did === 'clicked') {
        await pause(350);
        after = await look();
        if (after.all === before.all) {
          await pause(700);
          after = await look();
          if (after.all === before.all && !errors().some((e) => !known.has(e))) dead.push(`“${label}”${at}`);
        }
        await failed();
        if (after.layers > before.layers && !faults.some((f) => /has no background/.test(f)) && (await run<boolean>(CLEAR_LAYER))) faults.push(`The dialog of “${label}”${at} has no background, so its text lies on top of the page.`);
        // The page asks first: yes.
        if (after.layers > before.layers && (await run<boolean>(AGREE))) {
          await pause(500);
          await failed();
          after = await look();
        }
        const open_ = after.layers > before.layers;
        if (/\b(dark|light|theme|night)\b/i.test(label) && after.all !== before.all && !open_) {
          await pause(500);
          if ((await look()).look === before.look) faults.push(`“${label}”${at} changes nothing that one can see: the page keeps its colours.`);
        }
      }
      let filled: { word: string; named: boolean } | null = null;
      if (did === 'form' || after.fields > before.fields || (after.layers > before.layers && after.fields)) {
        filled = await run<{ word: string; named: boolean } | null>(FILL(label));
        if (!filled) continue;
        await pause(500);
        await failed();
      }
      if (/^(start|resume|play|begin)\b/i.test(label) || /^(start|begin)\b/i.test(filled?.word || '')) {
        const first = await look();
        // Only where a clock is shown, in the same section: such a button may also just lead there.
        if (first.layers <= before.layers && first.heads === before.heads && CLOCK.test(first.text)) {
          await pause(2200);
          await failed();
          if ((await look()).text === first.text) faults.push(`After “${label}”${at} nothing moves: the display stays the same for two seconds.`);
          for (const next of (await run<string[]>(LIST)).filter((n) => /^(pause|stop|resume|reset)\b/i.test(n))) {
            await run(CLICK(next));
            await pause(400);
            await failed(next);
          }
        }
        continue;
      }
      if (filled) {
        const saved = await look();
        if (!filled.named || (await run<boolean>(REFUSED))) continue;
        const now = saved.text.includes(SAMPLE);
        if (saved.layers > before.layers) {
          notes.push(`The form of “${label}”${at} stayed open after “${filled.word}”, with ordinary values in every field.`);
          continue;
        }
        await go(false);
        await failed();
        const later = (await look()).text.includes(SAMPLE);
        if (now && !later && before.stored) faults.push(`What was saved with “${label}”${at} is gone when the page is opened again.`);
        else if (!now && later) faults.push(`What was saved with “${label}”${at} shows only after the page is opened again.`);
        else if (!now) {
          // It may belong to another section. Nowhere, also after opening the page again, means that it was never kept.
          let found = false;
          for (const other of sections) {
            if (found || Date.now() > until) break;
            await run(`${menu}.get(${JSON.stringify(other)})?.click()`);
            await pause(300);
            found = (await look()).text.includes(SAMPLE);
          }
          if (found) notes.push(`After “${label}”${at} and “${filled.word}”, the new name was to be seen only in another section.`);
          else faults.push(`What was entered with “${label}”${at} and “${filled.word}” is nowhere to be seen, also when the page is opened again.`);
        }
      } else if (TAKES.test(label)) {
        if (after.text === before.text || after.layers > before.layers) continue;
        await go(false);
        await failed();
        if ((await look()).text === before.text) faults.push(`What “${label}”${at} took away is back when the page is opened again.`);
      }
    }
  }
  if (dead.length) notes.push(`Buttons that changed nothing: ${dead.slice(0, 10).join(', ')}.`);
  return { faults: [...new Set(faults)].slice(0, 12), notes: notes.slice(0, 8), tried };
}
