import { STATUS_LABELS } from '../shared/academicLogic.ts';
import type { DocStatus } from '../shared/types.ts';

const STATUS_STYLES: Record<DocStatus, string> = {
  draft: 'text-[#506156]',
  submitted: 'text-[#C85C12]',
  under_review: 'text-[#C85C12]',
  revision_required: 'text-[#B91C1C]',
  resubmitted: 'text-[#C85C12]',
  hod_approved: 'text-[#1F6E43]',
  director_approved: 'text-[#1F6E43]',
  principal_approved: 'text-[#1F6E43]',
  finalised: 'text-[#175734] font-semibold',
};

export function StatusText({ status }: { status: DocStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${STATUS_STYLES[status] ?? 'text-[#506156]'}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}
