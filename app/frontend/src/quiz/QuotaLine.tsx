// 08-12-26: the three daily review quotas, one line — "Chapter 12/100 · Practice 40/100 · AI 5/30" (reviewed today /
// quota). Shared by Home, the review panel and Progress so the numbers read the same everywhere. A book without
// practice sets has no Practice part. Source: GET /api/review/due-blocks → quotas.
import { useReviewDueBlocks } from '../data/queries';
import type { ReviewQuotas } from '../data/queries';

const PARTS = [
  ['chapter', 'Chapter'],
  ['practice', 'Practice'],
  ['ai', 'AI'],
] as const;

export function QuotaLine({ id, quotas, className = '' }: { id: string; quotas: ReviewQuotas | undefined; className?: string }) {
  if (!quotas) return null;
  const parts = PARTS.flatMap(([key, label]) => {
    const q = quotas[key];
    return q ? [{ key, label, q }] : [];
  });
  return (
    <p id={id} className={`text-sm text-gray-400 tabular-nums ${className}`}>
      Reviewed today:{' '}
      {parts.map(({ key, label, q }, index) => (
        <span key={key} data-quota={key}>
          {index > 0 ? ' · ' : ''}
          <span className="whitespace-nowrap">
            {label} <span className="font-semibold text-white">{q.done}/{q.cap}</span>
          </span>
        </span>
      ))}
    </p>
  );
}

/** The same line for one book, reading its own numbers (Home's current book, Progress book cards). */
export function BookQuotaLine({ id, moduleId, className }: { id: string; moduleId: string; className?: string }) {
  const review = useReviewDueBlocks(moduleId, true);
  return <QuotaLine id={id} quotas={review.data?.quotas} className={className} />;
}
