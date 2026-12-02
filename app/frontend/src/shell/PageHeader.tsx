// 02-12-26 redesign: ONE page header for every non-reader page — red caps eyebrow, light 4xl title, one muted line, and
// (optionally) the page's main action on the right. It is NOT a card: the cards below it carry the content. Classes come from
// shell/ui.ts (the home page's own #welcome-title scale), so every page opens the same way.
import type { ReactNode } from 'react';
import { BODY_MUTED, EYEBROW, PAGE_TITLE } from './ui';

export function PageHeader(props: {
  eyebrow: string;
  title: string;
  /** DOM id of the <h1> (kept where a gate or a link already points at one). */
  titleId?: string;
  /** One muted line (a node, so a page can put a bold name in it). */
  lede?: ReactNode;
  /** DOM id of the lede <p>. */
  ledeId?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <p className={EYEBROW}>{props.eyebrow}</p>
        <h1 id={props.titleId} className={PAGE_TITLE}>{props.title}</h1>
        {props.lede ? <p id={props.ledeId} className={BODY_MUTED}>{props.lede}</p> : null}
      </div>
      {props.action ? <div className="shrink-0">{props.action}</div> : null}
    </header>
  );
}
