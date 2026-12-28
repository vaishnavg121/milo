/**
 * Makes a text ready for the speech model. The model leaves out every word that is not in its list without a word about
 * it, and that list has neither numbers nor many forms such as “opens”. So numbers become words here, forms are made from
 * the words that the list has, and what stays unknown is spelled or guessed, and named.
 */
export type Sounds = { get(word: string): string | undefined };
export type Ready = { text: string; /** Sounds for words that the list does not have, and for a few that it says stiffly. */ extra: Map<string, string>; /** Words whose sound is only a guess. */ guessed: string[] };

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
export function numberWords(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
  for (const [size, name] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1000, 'thousand'], [100, 'hundred']] as const)
    if (n >= size) return `${numberWords(Math.floor(n / size))} ${name}${n % size ? ` ${numberWords(n % size)}` : ''}`;
  return String(n);
}
const digits = (s: string) => [...s].filter((c) => /\d/.test(c)).map((c) => ONES[Number(c)]).join(' ');
function amount(raw: string): string {
  const [whole, part] = raw.replaceAll(',', '').split('.');
  // Longer ones are phone numbers and the like.
  const said = (whole.length > 1 && whole.startsWith('0')) || whole.length > 12 ? digits(whole) : numberWords(Number(whole || 0));
  return part ? `${said} point ${digits(part)}` : said;
}
function year(n: number) {
  if (n >= 2000 && n < 2010) return numberWords(n);
  const [a, b] = [Math.floor(n / 100), n % 100];
  return `${numberWords(a)} ${b === 0 ? 'hundred' : b < 10 ? `oh ${ONES[b]}` : numberWords(b)}`;
}
const ORDER: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const ordinal = (n: number) => numberWords(n).replace(/\w+$/, (w) => ORDER[w] || (w.endsWith('y') ? `${w.slice(0, -1)}ieth` : `${w}th`));
const MONEY: Record<string, [string, string, string]> = { $: ['dollar', 'dollars', 'cent'], '€': ['euro', 'euros', 'cent'], '£': ['pound', 'pounds', 'penny'], '₹': ['rupee', 'rupees', 'paisa'] };
const SMALL: Record<string, string> = { cent: 'cents', penny: 'pence', paisa: 'paise' };
const N = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?`;

export function sayNumbers(text: string): string {
  return text
    // A telephone number: figure by figure.
    .replace(/\+?\d(?:[ -]?\d){8,}(?![\d.,]\d)/g, (n) => (/^\d+$/.test(n) && n.length < 11 && !n.startsWith('0') ? n : `${n.startsWith('+') ? 'plus ' : ''}${digits(n)}`))
    .replace(new RegExp(`([$€£₹])\\s?(${N})(?:\\s?(k|thousand|million|billion|trillion)\\b)?`, 'gi'), (_m, sign: string, n: string, size?: string) => {
      const [one, many, small] = MONEY[sign];
      if (size) return `${amount(n)} ${/^k$/i.test(size) ? 'thousand' : size.toLowerCase()} ${many}`;
      const [whole, part] = n.replaceAll(',', '').split('.');
      const cents = part ? Number(part.padEnd(2, '0').slice(0, 2)) : 0;
      return `${amount(whole)} ${whole === '1' ? one : many}${cents ? ` and ${numberWords(cents)} ${cents === 1 ? small : SMALL[small]}` : ''}`;
    })
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)(?:\s?([ap])\.?m\b\.?)?/gi, (_m, h: string, m: string, half?: string) => `${numberWords(Number(h))}${m === '00' ? (half ? '' : " o'clock") : ` ${Number(m) < 10 ? 'oh ' : ''}${numberWords(Number(m))}`}${half ? ` ${half.toUpperCase()}M` : ''}`)
    .replace(/\b(\d{1,2})\s?([ap])\.?m\b\.?/gi, (_m, h: string, half: string) => `${numberWords(Number(h))} ${half.toUpperCase()}M`)
    .replace(/\b(\d{1,6})(?:st|nd|rd|th)\b/gi, (_m, n: string) => ordinal(Number(n)))
    .replace(new RegExp(`(${N})\\s?%`, 'g'), (_m, n: string) => `${amount(n)} percent`)
    .replace(/(?<![\d.,])(1[1-9]\d\d|20\d\d)s?(?![\d]|[.,]\d)/g, (m) => (m.endsWith('s') ? year(Number(m.slice(0, 4))).replace(/\w+$/, (w) => (w.endsWith('y') ? `${w.slice(0, -1)}ies` : `${w}s`)) : year(Number(m))))
    .replace(/(^|[\s(])-(?=\d)/g, '$1minus ')
    .replace(new RegExp(`(\\+?)(${N})`, 'g'), (_m, plus: string, n: string) => ` ${plus ? 'plus ' : ''}${plus && n.length > 7 ? digits(n) : amount(n)} `);
}

const VOWEL = /[AIOQWYaeiouɑɐɒæɔəɚɛɜɪʊʌᵊᵻ]/;
const parts = (sounds: string) => sounds.split(' ').filter(Boolean);
const last = (sounds: string) => parts(sounds).at(-1) || '';
const startsOpen = (sounds: string) => VOWEL.test(parts(sounds).find((s) => !/[ˈˌ]/.test(s)) || '');
const plural = (s: string, british: boolean) => s + (/[ptkfθ]/.test(last(s)) ? ' s' : /[szʃʒʧʤ]/.test(last(s)) ? ` ${british ? 'ɪ' : 'ᵻ'} z` : ' z');
const past = (s: string, british: boolean) => s + (/[td]/.test(last(s)) ? ` ${british ? 'ɪ' : 'ᵻ'} d` : /[pkfθʃsʧ]/.test(last(s)) ? ' t' : ' d');

/** Letters to sounds, the longest first. Only for words that nothing else explains. */
const LETTERS: [string, string][] = Object.entries({
  tion: 'ʃ ə n', sion: 'ʒ ə n', ough: 'O', igh: 'I', tch: 'ʧ', sch: 'ʃ', eau: 'O', ee: 'i', ea: 'i', oo: 'u', ou: 'W', ow: 'O', oa: 'O', oi: 'Y', oy: 'Y', ai: 'A', ay: 'A', ei: 'A', ey: 'i', ie: 'i', au: 'ɔ', aw: 'ɔ', ue: 'u', ew: 'u',
  ar: 'ɑ ɹ', er: 'ə ɹ', ir: 'ɜ ɹ', or: 'ɔ ɹ', ur: 'ɜ ɹ', sh: 'ʃ', ch: 'ʧ', th: 'θ', dh: 'd', bh: 'b', gh: 'ɡ', kh: 'k', ph: 'f', wh: 'w', ck: 'k', ng: 'ŋ', qu: 'k w', kn: 'n', wr: 'ɹ',
  a: 'æ', b: 'b', c: 'k', d: 'd', e: 'ɛ', f: 'f', g: 'ɡ', h: 'h', i: 'ɪ', j: 'ʤ', k: 'k', l: 'l', m: 'm', n: 'n', o: 'ɑ', p: 'p', q: 'k', r: 'ɹ', s: 's', t: 't', u: 'ʌ', v: 'v', w: 'w', x: 'k s', y: 'i', z: 'z',
}).sort((a, b) => b[0].length - a[0].length);
export function guess(word: string): string {
  const out: string[] = [];
  let stressed = false;
  for (let at = 0; at < word.length; ) {
    const rest = word.slice(at);
    // A silent e at the end, a doubled letter, and c and g before e, i and y.
    if (rest === 'e' && at > 2) break;
    const [letters, plain] = LETTERS.find(([l]) => rest.startsWith(l)) || [rest[0], ''];
    let sound = /^c[eiy]/.test(rest) ? 's' : /^g[eiy]/.test(rest) && at ? 'ʤ' : rest === 'a' ? 'ə' : rest === 'o' ? 'O' : plain;
    if (letters.length === 1 && /^[aiou][^aeiouy]e$/.test(rest)) sound = { a: 'A', i: 'I', o: 'O', u: 'u' }[letters as 'a' | 'i' | 'o' | 'u'];
    if (sound && VOWEL.test(sound) && !stressed) {
      stressed = true;
      out.push('ˈ');
    }
    if (sound) out.push(sound);
    at += letters.length;
    if (letters.length === 1 && word[at] === letters && !/[aeiou]/.test(letters)) at++;
  }
  return out.join(' ');
}

const PREFIX: Record<string, string> = { un: 'ʌ n', re: 'ɹ i', non: 'n ɑ n', pre: 'p ɹ i', over: 'O v ə ɹ', out: 'W t', super: 's u p ə ɹ', multi: 'm ʌ l t i', micro: 'm I k ɹ O', anti: 'æ n t i', dis: 'd ɪ s', mis: 'm ɪ s', auto: 'ɔ t O', sub: 's ʌ b' };
/** The sounds of a form or a compound of known words. */
export function derive(word: string, known: Sounds, british: boolean, deep = 0): string | undefined {
  const there = known.get(word);
  if (there || deep > 2 || word.length < 4) return there;
  const from = (...stems: (string | false)[]) => {
    for (const s of stems) {
      const sounds = s && s.length > 1 && (known.get(s) || (s.length > 4 ? derive(s, known, british, deep + 1) : undefined));
      if (sounds) return sounds;
    }
    return undefined;
  };
  /** run, running; make, making; open, opening. */
  const stem = (cut: number) => {
    const base = word.slice(0, -cut);
    return from(base, base.at(-1) === base.at(-2) && base.slice(0, -1), `${base}e`, base.endsWith('i') && `${base.slice(0, -1)}y`);
  };
  const add = (sounds: string | undefined, make: (s: string) => string) => (sounds ? make(sounds) : undefined);
  const form =
    (word.endsWith("'s") && add(from(word.slice(0, -2)), (s) => plural(s, british))) ||
    (word.endsWith("s'") && from(word.slice(0, -1))) ||
    (word.endsWith('ies') && add(from(`${word.slice(0, -3)}y`), (s) => plural(s, british))) ||
    (/[^s]s$/.test(word) && add(from(word.slice(0, -1), word.endsWith('es') && word.slice(0, -2)), (s) => plural(s, british))) ||
    (word.endsWith('ed') && add(stem(2), (s) => past(s, british))) ||
    (word.endsWith('ing') && add(stem(3), (s) => `${s} ɪ ŋ`)) ||
    (word.endsWith('er') && add(stem(2), (s) => `${s} ə${british ? '' : ' ɹ'}`)) ||
    (word.endsWith('est') && add(stem(3), (s) => `${s} ᵻ s t`)) ||
    (word.endsWith('ly') && add(from(word.slice(0, -2), `${word.slice(0, -2)}le`), (s) => `${s.replace(/ ᵊ l$| l$/, '')} l i`)) ||
    (word.endsWith('ness') && add(stem(4), (s) => `${s} n ə s`)) ||
    (word.endsWith('less') && add(from(word.slice(0, -4)), (s) => `${s} l ə s`)) ||
    (word.endsWith('able') && add(stem(4), (s) => `${s} ə b ᵊ l`));
  if (form) return form;
  for (const [p, sounds] of Object.entries(PREFIX)) if (word.startsWith(p) && word.length > p.length + 2) {
    const rest = from(word.slice(p.length));
    if (rest) return `${sounds} ${rest}`;
  }
  for (let at = word.length - 3; at >= 3; at--) {
    const [a, b] = [known.get(word.slice(0, at)), known.get(word.slice(at)) || (deep ? undefined : derive(word.slice(at), known, british, 2))];
    if (a && b) return `${a} ${b.replaceAll('ˈ', 'ˌ')}`;
  }
  return undefined;
}

/** The text as the model reads it best, with the sounds it lacks. */
export function ready(raw: string, known: Sounds, british = false): Ready {
  const extra = new Map([['a', 'ɐ'], ['the', 'ð ə'], ['zzthe', 'ð i'], ['zza', known.get('a')?.includes('ˈ') ? known.get('a')! : 'ˈ A']]);
  const guessed = new Set<string>();
  const loud = !/[a-z]/.test(raw);
  const text = sayNumbers(
    raw.normalize('NFKD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/[‘’‛ʼ`]/g, "'")
      .replace(/\bhttps?:\/\/|\bwww\./gi, '').replace(/(\w)\.(?=(com|org|net|io|dev|in|ai|app|co|js|html|css)\b)/gi, '$1 dot ')
      .replace(/&/g, ' and ').replace(/@/g, ' at ').replace(/#(?=\d)/g, ' number '),
  )
    .replace(/%/g, ' percent ').replace(/\+/g, ' plus ').replace(/=/g, ' equals ').replace(/…/g, '. ')
    .replace(/\s*[–—]\s*|\s+-+\s+|\s*[()[\]{}]\s*/g, ', ').replace(/[ \t]*\r?\n\s*/g, '. ').replace(/[^A-Za-z',.!?;: ]/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1').replace(/^[,.;:\s]+/, '').replace(/([,;:])[,.;:\s]*(?=[.!?])/g, '').replace(/([,.!?;:])(?:\s*[,.;:])+/g, '$1').replace(/\s+/g, ' ').trim();

  const say = (key: string, sounds: string) => (known.get(key) === sounds || extra.set(key, sounds), key);
  const letter = (l: string) => (l === 'a' ? 'zza' : l);
  const soundsOf = (key: string) => extra.get(key) ?? known.get(key) ?? '';
  const word = (w: string, starts = false): string[] => {
    const low = w.toLowerCase();
    // “Plan A” is the letter.
    if (w === 'A' && !loud) return [starts ? 'a' : 'zza'];
    const spelled = /^([A-Z]{2,5})('?s)?$/.exec(w);
    if (spelled && !loud && low !== 'ok' && (spelled[1].length < 4 || (!known.get(low) && !known.get(spelled[1].toLowerCase())))) {
      const letters = [...spelled[1].toLowerCase()].map(letter);
      if (spelled[2]) letters.push(say(`zz${letters.at(-1)}s`, plural(soundsOf(letters.pop()!), british)));
      return letters;
    }
    if (known.get(low)) return [low];
    const humps = w.match(/[A-Z]?[a-z']+|[A-Z]+(?![a-z])/g) || [];
    if (humps.length > 1 && humps.join('') === w) return humps.flatMap((h) => word(h));
    const made = derive(low, known, british);
    if (made) return [say(low, made)];
    const plain = low.replaceAll("'", '');
    if (!plain) return [];
    if (!/[aeiouy]/.test(plain)) return [...plain].map(letter);
    guessed.add(w);
    return [say(plain, guess(plain))];
  };
  const out = text.split(/([A-Za-z']+)/).map((t, i, all) => (/[A-Za-z]/.test(t) ? word(t.replace(/^'+|'+$/g, (q, at) => (at && /s'$/i.test(t) ? q : '')), i < 2 || /[.!?:]/.test(all[i - 1])) : t));
  // “The” sounds different before a vowel.
  const flat = out.flat();
  const next = (i: number) => flat.slice(i + 1).find((t) => /[a-z]/.test(t));
  const said = flat.map((t, i) => (t === 'the' && next(i) && startsOpen(soundsOf(next(i)!)) ? 'zzthe' : t));
  let joined = '';
  for (const t of said) joined += /[a-z]/.test(t) && /[a-z']$/.test(joined) ? ` ${t}` : t;
  return { text: joined.replace(/(?<![a-z])'|'(?![a-z])/g, '').replace(/\s+/g, ' ').trim(), extra, guessed: [...guessed] };
}
