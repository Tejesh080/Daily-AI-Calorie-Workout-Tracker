/**
 * What a screen reader makes of a piece of the app's HTML, as one line: the words in their order, without what is hidden
 * from it (the rolling digits of a number, the drawings). A box says what is in it.
 */
export function spoken(html: string): string {
  let out = '',
    hidden = 0;
  const open: boolean[] = [];
  for (const [, tag, text] of html.matchAll(/(<[^>]+>)|([^<]+)/g)) {
    if (text != null) {
      if (!hidden) out += text;
      continue;
    }
    const name = /^<\/?([\w-]+)/.exec(tag)?.[1].toLowerCase() ?? '';
    if (tag.startsWith('</')) {
      if (open.pop()) hidden--;
      out += ' ';
      continue;
    }
    out += ' ';
    if (name === 'input' && !hidden) out += /\bvalue="([^"]*)"/.exec(tag)?.[1] || /\bplaceholder="([^"]*)"/.exec(tag)?.[1] || '';
    if (/^(input|img|br|hr|path|circle|rect)$/.test(name) || tag.endsWith('/>')) continue;
    const no = /aria-hidden="true"/.test(tag);
    open.push(no);
    if (no) hidden++;
  }
  return out.replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+([,.])/g, '$1').replace(/\s+/g, ' ').trim();
}

/** The element with this id, whole, with everything inside it; '' when there is none. */
export function element(html: string, id: string): string {
  const at = new RegExp(`<([\\w-]+)\\b[^>]*\\bid="${id}"[^>]*>`).exec(html);
  if (!at) return '';
  let deep = 0;
  for (const m of html.slice(at.index).matchAll(new RegExp(`<(/?)${at[1]}\\b[^>]*>`, 'g'))) {
    deep += m[1] ? -1 : 1;
    if (!deep) return html.slice(at.index, at.index + m.index! + m[0].length);
  }
  return '';
}
