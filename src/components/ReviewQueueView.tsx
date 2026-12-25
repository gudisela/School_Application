import { useEffect, useState } from 'react';
import { CheckCircle2, MessageSquare, RotateCcw } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import {
  canPerformWorkflowAction,
  DOC_TYPE_LABELS,
  getRequiredApprovalStages,
  STATUS_LABELS,
} from '../shared/academicLogic.ts';
import type { AuditLogRecord, DocumentRecord, UserRole, WorkflowConfig } from '../shared/types.ts';
import { StatusText } from './StatusBadge.tsx';
import { DocumentPrintBody } from './DocumentStudio.tsx';

interface ReviewQueueViewProps {
  activeRole: UserRole;
  workflowConfig: WorkflowConfig;
  initialDocId?: number | null;
  onClearInitialDoc?: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function ReviewQueueView({
  activeRole,
  workflowConfig,
  initialDocId,
  onClearInitialDoc,
  onNotify,
}: ReviewQueueViewProps) {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<DocumentRecord | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [comment, setComment] = useState('');
  const [filterMode, setFilterMode] = useState<'actionable' | 'all'>('actionable');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ documents: DocumentRecord[] }>('/api/documents');
      setDocs(res.documents);
      if (initialDocId) {
        const hit = res.documents.find((d) => d.id === initialDocId);
        if (hit) selectDoc(hit.id);
        onClearInitialDoc?.();
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load review queue.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [activeRole]);

  const selectDoc = async (id: number) => {
    try {
      const res = await apiRequest<{ document: DocumentRecord; auditLogs: AuditLogRecord[] }>(
        `/api/documents/${id}`,
      );
      setSelected(res.document);
      setAuditLogs(res.auditLogs);
      setComment('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load document details.', 'error');
    }
  };

  const act = async (action: 'review' | 'request_revision' | 'approve' | 'resubmit' | 'submit') => {
    if (!selected) return;
    if (action === 'request_revision' && !comment.trim()) {
      onNotify('Please write revision comments before returning the document.', 'error');
      return;
    }
    try {
      const res = await apiRequest<{ document: DocumentRecord }>(`/api/documents/${selected.id}/workflow`, {
        method: 'POST',
        body: JSON.stringify({ action, comments: comment.trim() }),
      });
      onNotify(`Moved ${res.document.docCode} to ${STATUS_LABELS[res.document.status]}.`, 'success');
      setComment('');
      await selectDoc(res.document.id);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Workflow transition failed.', 'error');
    }
  };

  const visibleDocs = docs.filter((d) => {
    if (filterMode === 'all') return true;
    return (
      canPerformWorkflowAction(d.status, d.docType, activeRole, 'approve', workflowConfig) ||
      canPerformWorkflowAction(d.status, d.docType, activeRole, 'request_revision', workflowConfig) ||
      canPerformWorkflowAction(d.status, d.docType, activeRole, 'resubmit', workflowConfig)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#162119]">Review and Approvals</h1>
          <p className="text-sm text-[#506156] mt-0.5">
            Multi-level academic quality control with complete version audit logs.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#e6ece7] rounded-lg">
          <button
            type="button"
            onClick={() => setFilterMode('actionable')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              filterMode === 'actionable' ? 'bg-white text-[#162119] shadow-sm' : 'text-[#506156]'
            }`}
          >
            Awaiting My Action
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              filterMode === 'all' ? 'bg-white text-[#162119] shadow-sm' : 'text-[#506156]'
            }`}
          >
            All Documents
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-[#dce4de] rounded-lg overflow-hidden">
          {loading ? (
            <div className="p-6 text-sm text-[#506156]">Loading queue…</div>
          ) : visibleDocs.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#506156]">
              No documents currently awaiting your action.
            </div>
          ) : (
            <ul className="divide-y divide-[#eef3ef]">
              {visibleDocs.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => selectDoc(d.id)}
                    className={`w-full text-left px-4 py-3.5 hover:bg-[#f7faf7] transition-colors cursor-pointer ${
                      selected?.id === d.id ? 'bg-[#e6f2ea]/60' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium text-[#162119]">{d.title}</span>
                      <StatusText status={d.status} />
                    </div>
                    <div className="text-xs text-[#506156] mt-1">
                      <span className="font-mono">{d.docCode}</span> · {DOC_TYPE_LABELS[d.docType]} · {d.subject} · {d.authorName}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#dce4de] rounded-lg p-6 space-y-5">
          {!selected ? (
            <div className="p-10 text-center text-sm text-[#506156]">
              Select a document from the left queue to inspect content, review feedback, and approve or request revisions.
            </div>
          ) : (
            <>
              <div className="border-b border-[#eef3ef] pb-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[#506156]">
                    {getRequiredApprovalStages(selected.docType, workflowConfig).join(' → ')}
                  </span>
                  <StatusText status={selected.status} />
                </div>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Write reviewer comments, syllabus observations, or requested changes…"
                  className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md"
                />
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {canPerformWorkflowAction(selected.status, selected.docType, activeRole, 'approve', workflowConfig) && (
                    <button
                      type="button"
                      onClick={() => act('approve')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1f6e43] hover:bg-[#175734] text-white text-xs font-medium rounded-md cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve & Advance
                    </button>
                  )}
                  {canPerformWorkflowAction(selected.status, selected.docType, activeRole, 'request_revision', workflowConfig) && (
                    <button
                      type="button"
                      onClick={() => act('request_revision')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#f1cfb3] bg-[#fdf0e6] text-[#9a3f07] text-xs font-medium rounded-md cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Request Revision
                    </button>
                  )}
                  {canPerformWorkflowAction(selected.status, selected.docType, activeRole, 'resubmit', workflowConfig) && (
                    <button
                      type="button"
                      onClick={() => act('resubmit')}
                      className="px-3.5 py-2 bg-[#c85c12] text-white text-xs font-medium rounded-md cursor-pointer"
                    >
                      Resubmit Revised Draft
                    </button>
                  )}
                  {canPerformWorkflowAction(selected.status, selected.docType, activeRole, 'submit', workflowConfig) && (
                    <button
                      type="button"
                      onClick={() => act('submit')}
                      className="px-3.5 py-2 bg-[#c85c12] text-white text-xs font-medium rounded-md cursor-pointer"
                    >
                      Submit for Review
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-[380px] overflow-y-auto pr-2">
                <DocumentPrintBody doc={selected} includeAnswers />
              </div>

              <div className="border-t border-[#eef3ef] pt-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#162119]">
                  <MessageSquare className="w-3.5 h-3.5 text-[#506156]" />
                  <span>Audit Trail ({auditLogs.length})</span>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {auditLogs.map((l) => (
                    <div key={l.id} className="p-2.5 bg-[#f7faf7] rounded text-xs space-y-0.5">
                      <div className="flex justify-between font-medium text-[#162119]">
                        <span>{l.actorName} · {l.action.replace(/_/g, ' ')}</span>
                        <span className="font-mono text-[#506156] tabular-nums">v{l.versionNumber}</span>
                      </div>
                      <p className="text-[#506156]">{l.comments}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
