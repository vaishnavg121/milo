/**
 * Dollar signs in replies (v0.11.0). The Markdown maths plugin pairs any two `$` in a paragraph, so
 * "spend $30,000 … worth $718" became one long formula. Pandoc's rule tells them apart: a formula
 * opens before a non-space and closes after a non-space, with no digit right after the closing `$`.
 * A `$` that opens no formula is escaped; code and `$$` blocks are left alone.
 */
const LITERAL = /(^|\n)[ \t]*(```|~~~)[\s\S]*?(?:\n[ \t]*\2[^\n]*|$)|(`+)(?!`)[\s\S]*?[^`]\3(?!`)|\$\$[\s\S]*?(?:\$\$|$)|\\\$/g;
/** "$30,000 opening a…": an amount followed by words is money even when a later `$` would close it. */
const MONEY = /^\d[\d,.]*\s?(?:k|m|bn|million|billion)?[*_)\]]*[\s,.;:]+[a-z(]{2,}/i;

function protect(text: string) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] !== '$') {
      out += text[i++];
      continue;
    }
    const paragraph = text.slice(i + 1).split(/\n[ \t]*\n/, 1)[0];
    const close = /^\S/.test(paragraph) ? paragraph.search(/(?<=\S)\$(?!\d)/) : -1;
    if (close > 0 && !MONEY.test(paragraph.slice(0, close))) {
      out += text.slice(i, i + close + 2);
      i += close + 2;
    } else {
      out += '\\$';
      i++;
    }
  }
  return out;
}

export function protectDollars(markdown: string) {
  if (!markdown.includes('$')) return markdown;
  let out = '';
  let last = 0;
  for (const match of markdown.matchAll(LITERAL)) {
    out += protect(markdown.slice(last, match.index)) + match[0];
    last = match.index + match[0].length;
  }
  return out + protect(markdown.slice(last));
}
