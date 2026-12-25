import { useEffect, useState } from 'react';
import { Copy, Download, Eye, Search } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { exportDocumentToDocx, exportDocumentToPdf } from '../lib/exporters.ts';
import { DOC_TYPE_LABELS } from '../shared/academicLogic.ts';
import type { CurriculumRecord, DepartmentRecord, DocumentRecord, SubjectRecord } from '../shared/types.ts';
import { StatusText } from './StatusBadge.tsx';
import { DocumentPrintBody } from './DocumentStudio.tsx';

interface LibraryViewProps {
  curricula: CurriculumRecord[];
  departments: DepartmentRecord[];
  subjects: SubjectRecord[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onOpenDoc: (docType: string, docId: number) => void;
}

export function LibraryView({ curricula, departments, subjects, onNotify, onOpenDoc }: LibraryViewProps) {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [docType, setDocType] = useState('all');
  const [curriculum, setCurriculum] = useState('all');
  const [departmentId, setDepartmentId] = useState('all');
  const [subject, setSubject] = useState('all');
  const [approvedOnly, setApprovedOnly] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (docType !== 'all') qs.set('docType', docType);
      if (curriculum !== 'all') qs.set('curriculum', curriculum);
      if (departmentId !== 'all') qs.set('departmentId', departmentId);
      if (subject !== 'all') qs.set('subject', subject);
      if (approvedOnly) qs.set('approvedOnly', 'true');
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest<{ documents: DocumentRecord[] }>(`/api/documents?${qs.toString()}`);
      setDocs(res.documents);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load library.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [docType, curriculum, departmentId, subject, approvedOnly]);

  const handleDuplicate = async (doc: DocumentRecord) => {
    try {
      const res = await apiRequest<{ document: DocumentRecord }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          docType: doc.docType,
          title: `${doc.title} (Copy)`,
          academicYear: doc.academicYear,
          term: doc.term,
          curriculum: doc.curriculum,
          grade: doc.grade,
          departmentId: doc.departmentId,
          subject: doc.subject,
          chapter: doc.chapter,
          topic: doc.topic,
          subtopic: doc.subtopic,
          totalMarks: doc.totalMarks,
          durationMinutes: doc.durationMinutes,
          periodsCount: doc.periodsCount,
          difficulty: doc.difficulty,
          syllabusReference: doc.syllabusReference,
          content: doc.content,
          changeSummary: `Reused from ${doc.docCode}`,
        }),
      });
      onNotify(`Created reusable draft ${res.document.docCode}.`, 'success');
      onOpenDoc(
        doc.docType === 'lesson_plan' ? 'lesson_plans' : doc.docType === 'lesson_notes' ? 'lesson_notes' : doc.docType === 'worksheet' ? 'worksheets' : 'question_papers',
        res.document.id,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not duplicate resource.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#162119]">Academic Resource Library</h1>
          <p className="text-sm text-[#506156] mt-0.5">
            Central repository of institutional teaching plans, notes, worksheets, and examinations.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm text-[#162119] cursor-pointer">
          <input
            type="checkbox"
            checked={approvedOnly}
            onChange={(e) => setApprovedOnly(e.target.checked)}
            className="rounded border-[#dce4de] accent-[#1f6e43]"
          />
          <span>Approved & finalised only</span>
        </label>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[#506156] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search by title, chapter, or code…"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md"
          />
        </div>
        <select value={docType} onChange={(e) => setDocType(e.target.value)} className="px-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md">
          <option value="all">All Types</option>
          <option value="lesson_plan">Lesson Plans</option>
          <option value="lesson_notes">Lesson Notes</option>
          <option value="worksheet">Worksheets</option>
          <option value="question_paper">Question Papers</option>
        </select>
        <select value={curriculum} onChange={(e) => setCurriculum(e.target.value)} className="px-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md">
          <option value="all">All Curricula</option>
          {curricula.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
        </select>
        <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="px-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md">
          <option value="all">All Departments</option>
          {departments.map((d) => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
        </select>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full p-8 text-sm text-[#506156]">Loading resources…</div>
        ) : docs.length === 0 ? (
          <div className="col-span-full p-10 bg-white border border-[#dce4de] rounded-lg text-center text-sm text-[#506156]">
            No library resources match these filters. Try disabling "Approved & finalised only".
          </div>
        ) : (
          docs.map((doc) => (
            <div key={doc.id} className="bg-white border border-[#dce4de] rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[#506156]">
                  <span>{DOC_TYPE_LABELS[doc.docType]}</span>
                  <StatusText status={doc.status} />
                </div>
                <h2 className="font-display font-semibold text-base text-[#162119] leading-snug">
                  {doc.title}
                </h2>
                <p className="text-xs text-[#506156]">
                  <span className="font-mono">{doc.docCode}</span> · {doc.curriculum} · {doc.grade} · {doc.subject}
                </p>
                {doc.chapter && <p className="text-xs text-[#506156]">Unit: {doc.chapter}</p>}
              </div>

              <div className="pt-3 border-t border-[#eef3ef] flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewDoc(doc)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#dce4de] rounded hover:bg-[#f5f7f5] cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(doc)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#dce4de] rounded hover:bg-[#f5f7f5] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Reuse
                </button>
                <button
                  type="button"
                  onClick={() => exportDocumentToDocx(doc, true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[#1f6e43] hover:underline cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> DOCX
                </button>
                <button
                  type="button"
                  onClick={() => exportDocumentToPdf(doc, true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[#1f6e43] hover:underline cursor-pointer"
                >
                  PDF
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#dce4de] rounded-lg max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#dce4de] flex items-center justify-between">
              <div className="font-display font-semibold text-base text-[#162119]">{previewDoc.title}</div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="text-sm text-[#506156] hover:text-[#162119] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <DocumentPrintBody doc={previewDoc} includeAnswers />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
