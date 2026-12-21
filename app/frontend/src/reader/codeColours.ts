// VS Code "Dark+"-style colours for Python code. 16-10-26 (user): "syntax highlight like vscode,
// the function have this color, attr have that color… so you can highlight the comments better".
// Built on the Lezer Python parser (the CodeMirror project's parser): it tells a function call
// from a variable from an attribute, which a regex highlighter cannot.
// Same file lives in lab/frontend/src/codeColours.ts (two separate apps, two builds) — keep both equal.
// 21-12-26 THEME: colours are `rgb(var(--x-tok-*, <Dark+ triple>))` — the study app's themes.cjs defines the
// variables per theme; Lab (no such variables) falls back to the Dark+ triple, i.e. its old look.
import { parser } from '@lezer/python';
import { highlightTree, tagHighlighter, tags as t } from '@lezer/highlight';

const highlighter = tagHighlighter([
  { tag: [t.controlKeyword, t.moduleKeyword], class: 'tok-ctl' },
  { tag: [t.keyword, t.definitionKeyword, t.operatorKeyword, t.bool, t.null, t.self], class: 'tok-kw' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName)), t.meta], class: 'tok-fn' },
  { tag: [t.className, t.definition(t.className)], class: 'tok-cls' },
  { tag: [t.variableName, t.propertyName, t.local(t.variableName)], class: 'tok-var' },
  { tag: [t.string, t.special(t.string)], class: 'tok-str' },
  { tag: t.number, class: 'tok-num' },
  { tag: t.lineComment, class: 'tok-cmt' },
]);

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Highlighted HTML of `code` (text is escaped; only <span class="tok-…"> is added). */
export function highlightPython(code: string): string {
  let out = '';
  let at = 0;
  let removeRun = false; // inside the comment lines a "# >>> REMOVE" marker introduces
  highlightTree(parser.parse(code), highlighter, (from, to, classes) => {
    if (from > at) {
      const gap = code.slice(at, from);
      if (gap.includes('\n\n')) removeRun = false;
      out += escapeHtml(gap);
    }
    const text = code.slice(from, to);
    let cls = classes;
    if (classes === 'tok-cmt') {
      // the build-along's own "# >>> ADD / CHANGE / REMOVE" instruction lines stand out from ordinary
      // comments, each in its own colour; the commented-out lines under a REMOVE are red too
      const kind = /^# >>> (ADD|CHANGE|REMOVE)\b/.exec(text)?.[1];
      if (kind) {
        cls = `tok-cmt tok-marker tok-marker-${kind.toLowerCase()}`;
        removeRun = kind === 'REMOVE';
      } else if (removeRun) cls = 'tok-cmt tok-rm';
    } else removeRun = false;
    out += `<span class="${cls}">${escapeHtml(text)}</span>`;
    at = to;
  });
  return out + escapeHtml(code.slice(at));
}

export const CODE_COLOURS_CSS = `
.tok-ctl{color:rgb(var(--x-tok-ctl,197 134 192))}.tok-kw{color:rgb(var(--x-tok-kw,86 156 214))}.tok-fn{color:rgb(var(--x-tok-fn,220 220 170))}.tok-cls{color:rgb(var(--x-tok-cls,78 201 176))}
.tok-var{color:rgb(var(--x-tok-var,156 220 254))}.tok-str{color:rgb(var(--x-tok-str,206 145 120))}.tok-num{color:rgb(var(--x-tok-num,181 206 168))}.tok-cmt{color:rgb(var(--x-tok-cmt,106 153 85))}
.tok-marker{color:rgb(var(--x-tok-marker,240 180 41));font-weight:600}.tok-marker-add{color:rgb(var(--x-tok-add,59 232 176))}.tok-marker-change{color:rgb(var(--x-tok-marker,240 180 41))}
.tok-marker-remove{color:rgb(var(--x-tok-remove,255 85 85))}.tok-rm{color:rgb(var(--x-tok-remove,255 85 85))}
`;
