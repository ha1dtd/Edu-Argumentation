// Progress page (02-12-26 redesign): everything that used to sit under "Your learning" / "Your progress" on the Account
// page, MOVED here unchanged — same panels, same reads, same behaviour. Account keeps who you are; Settings keeps preferences.
//
// Four sections in one row of pills so the page is never one 9,000 px scroll (390 px phone, was 9,845 px on Account):
//   Overview   today / week / streak / due / wrong tiles + one card per book
//   Learning   what is weak · what is improving · activity heatmap + 12-week trend      (one book)
//   Time       time per topic / session + review schedule + grade mix                    (one book)
//   Mastery    mastery per chapter + Next up + recent assessments + History of every answer (one book)
// The book select sits above the three book sections. Picking a book opens it (as the Account select did).
// Behaviour kept from Account: opens on the book studied LAST, once per visit, before the per-book reads (see 'placed').
// ⛔ Sections are hidden with hidden-view, never unmounted (same rule as the screens), so ids stay in the DOM.
// ⛔ Class strings are complete literals (Tailwind purge).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getJson } from '../data/client';
import { useAccountOverview, useModules } from '../data/queries';
import { useBookContext } from '../state/BookProvider';
import { PageHeader } from '../shell/PageHeader';
import { BODY_MUTED, CAPTION, CARD, EMPTY, PAGE_WRAP, PILL, PILL_OFF, PILL_ON, SECTION_TITLE } from '../shell/ui';
import { InsightsPanel } from './InsightsPanel';
import { ProgressPanel } from './ProgressPanel';
import { BooksOverview, OverviewTiles } from './OverviewPanel';
import { accountBooks } from './bookList';

interface Stats {
  completed: { module: string; lessons: number; lastAt: string }[];
  attempts: { module: string; block: string; score: number; total: number; source: string; at: string }[];
  wrongAnswers: { module: string; count: number }[];
  wrongTotal: number;
}

export type ProgressSection = 'overview' | 'learning' | 'time' | 'mastery';
const SECTIONS: ReadonlyArray<{ id: ProgressSection; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'learning', label: 'Learning' },
  { id: 'time', label: 'Time' },
  { id: 'mastery', label: 'Mastery' },
];

function lessonLabel(block: string): string {
  const m = /^ch(\d{2})-b(\d{2})$/.exec(block);
  return m ? `Chapter ${Number(m[1])} · lesson ${Number(m[2])}` : block;
}

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

const SELECT =
  'min-h-[44px] max-w-full rounded-lg border border-gray-600 bg-gray-900 px-3 text-sm text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600';

/** `onStartRun`: switch to the quiz screen after a panel seeded a run (Practice on a weak topic, Retry wrong, Next up). */
export function ProgressScreen({ open, onStartRun }: { open: boolean; onStartRun?: () => void }) {
  const modules = useModules();
  const { moduleId: openModule, activeBookFile, openBook } = useBookContext();
  const [section, setSection] = useState<ProgressSection>('overview');
  const stats = useQuery({
    queryKey: ['account-stats'],
    queryFn: () => getJson<Stats>('/api/account/stats'),
    enabled: open,
    refetchOnMount: 'always',
  });
  const overview = useAccountOverview(open);
  const books = useMemo(() => accountBooks(modules.data), [modules.data]);
  const titleOf = (module: string) => books.find((b) => b.module === module)?.title ?? module;

  // Opens on the book studied LAST (once per visit, after the overview answered). `ready` holds back the per-book reads
  // (insights, mastery, history) until the book is settled, so the page never fetches a book it is about to leave.
  const placed = useRef(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!open) { placed.current = false; setReady(false); return; }
    if (placed.current) return;
    if (overview.isError || modules.isError) { placed.current = true; setReady(true); return; }
    if (!overview.isFetched || overview.isFetching || !books.length) return;
    placed.current = true;
    setReady(true);
    const last = overview.data?.lastBook ? books.find((b) => b.module === overview.data?.lastBook) : undefined;
    if (last && last.file !== activeBookFile && last.module !== openModule) openBook(last.file);
  }, [open, overview.isFetched, overview.isFetching, overview.isError, modules.isError, overview.data?.lastBook, books, activeBookFile, openModule, openBook]);

  const attempts = stats.data?.attempts ?? [];
  const shownAttempts = attempts.slice(0, 5);
  const moreAttempts = attempts.slice(5);
  const attemptRow = (a: Stats['attempts'][number], i: number) => (
    <li key={`${a.at}-${i}`} className="py-2 flex flex-wrap justify-between gap-2">
      <span className="text-gray-200">{titleOf(a.module)} — {lessonLabel(a.block)}</span>
      <span className={a.score === a.total ? 'text-green-400 font-semibold' : 'text-amber-400 font-semibold'}>
        {a.score} / {a.total}
        <span className="ml-3 font-normal text-gray-400">{when(a.at)}</span>
      </span>
    </li>
  );
  const show = (id: ProgressSection) => (section === id ? '' : 'hidden-view ');
  const bookScoped = section !== 'overview';

  return (
    <div className={PAGE_WRAP}>
      <PageHeader eyebrow="Progress" title="Your progress" titleId="progress-title"
        lede="What you studied, what is weak, where the time goes and what is due. Only yours." />

      <div id="progress-sections" role="tablist" aria-label="Progress sections" className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
        {SECTIONS.map((s) => (
          <button key={s.id} type="button" role="tab" id={`progress-tab-${s.id}`} aria-selected={section === s.id ? 'true' : 'false'}
            aria-controls={`progress-${s.id}`} className={`${PILL} ${section === s.id ? PILL_ON : PILL_OFF}`} onClick={() => setSection(s.id)}>
            {s.label}
          </button>
        ))}
      </div>

      {bookScoped && books.length > 1 ? (
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="account-book" className={CAPTION}>Book</label>
          <select id="account-book" className={SELECT} value={activeBookFile ?? ''} onChange={(e) => e.target.value && openBook(e.target.value)}>
            {!activeBookFile && <option value="">{titleOf(openModule)}</option>}
            {books.map((b) => <option key={b.module} value={b.file}>{b.title}</option>)}
          </select>
        </div>
      ) : null}

      <div id="progress-overview" role="tabpanel" aria-labelledby="progress-tab-overview" className={`${show('overview')}space-y-6`}>
        <section className={CARD} aria-labelledby="progress-today-title">
          <h2 id="progress-today-title" className={SECTION_TITLE}>At a glance</h2>
          <p className={BODY_MUTED}>Across every book.</p>
          <OverviewTiles overview={overview.data} />
          {overview.isError ? <p className="mt-4 text-sm text-red-300" role="alert">Could not load your numbers.</p> : null}
        </section>
        <BooksOverview overview={overview.data} books={books} selected={openModule} loading={overview.isLoading} failed={overview.isError}
          onPick={(module) => { const b = books.find((x) => x.module === module); if (b) { openBook(b.file); setSection('learning'); } }} />
      </div>

      <section id="account-insights" role="tabpanel" aria-labelledby="progress-tab-learning" className={`${show('learning')}${CARD}`}>
        <h2 id="account-insights-title" className={SECTION_TITLE}>Learning</h2>
        <p className={BODY_MUTED}>{titleOf(openModule)}: what is weak and what is improving.</p>
        <InsightsPanel moduleId={openModule} title={titleOf(openModule)} open={open && ready} part="learning" onStartRun={() => onStartRun?.()} />
      </section>

      <section id="progress-time" role="tabpanel" aria-labelledby="progress-tab-time" className={`${show('time')}${CARD}`}>
        <h2 className={SECTION_TITLE}>Time and reviews</h2>
        <p className={BODY_MUTED}>{titleOf(openModule)}: where the time goes and how the review schedule is doing.</p>
        <InsightsPanel moduleId={openModule} title={titleOf(openModule)} open={open && ready} part="time" onStartRun={() => onStartRun?.()} />
      </section>

      <section id="progress-mastery" role="tabpanel" aria-labelledby="progress-tab-mastery" className={`${show('mastery')}${CARD}`} aria-label="Mastery and history">
        <h2 id="account-progress-title" className={SECTION_TITLE}>Mastery and history</h2>
        <p className={`${BODY_MUTED} mb-6`}>Mastery per chapter, your latest lesson assessments and every answer.</p>
        {stats.isError ? <p className="text-sm text-red-300" role="alert">Could not load your numbers.</p> : null}
        <h3 className={`mb-3 ${CAPTION}`}>Recent assessments</h3>
        {stats.data && !attempts.length ? <p className={EMPTY}>No assessments finished yet.</p> : null}
        <ul id="account-attempts" className="divide-y divide-gray-700 text-sm">
          {shownAttempts.map(attemptRow)}
        </ul>
        {moreAttempts.length > 0 && (
          <details id="account-attempts-more">
            <summary className="cursor-pointer text-sm text-gray-200 min-h-[44px] flex items-center">Show {moreAttempts.length} more</summary>
            <ul className="divide-y divide-gray-700 text-sm">{moreAttempts.map((a, i) => attemptRow(a, i + 5))}</ul>
          </details>
        )}
        {onStartRun ? <ProgressPanel open={open && ready} onStartRun={onStartRun} showBookSelect={false} /> : null}
      </section>
    </div>
  );
}
