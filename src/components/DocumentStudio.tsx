import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  History,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Send,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { exportDocumentToDocx, exportDocumentToPdf } from '../lib/exporters.ts';
import {
  canPerformWorkflowAction,
  DOC_TYPE_LABELS,
  getRequiredApprovalStages,
  STATUS_LABELS,
  verifyQuestionPaper,
} from '../shared/academicLogic.ts';
import type {
  AssessmentQuestion,
  AuditLogRecord,
  CurriculumRecord,
  DocStatus,
  DocType,
  DocumentRecord,
  DocumentVersionRecord,
  LessonNotesContent,
  LessonPlanContent,
  QuestionBankItem,
  QuestionPaperContent,
  SubjectRecord,
  UserRole,
  WorkflowConfig,
  WorksheetContent,
} from '../shared/types.ts';
import { StatusText } from './StatusBadge.tsx';

interface DocumentStudioProps {
  docType: DocType;
  curricula: CurriculumRecord[];
  subjects: SubjectRecord[];
  activeRole: UserRole;
  workflowConfig: WorkflowConfig;
  initialDocId?: number | null;
  onClearInitialDoc?: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const GRADES = ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
const TERMS = ['Term 1', 'Term 2', 'Term 3'];

const WORKSHEET_TYPES = [
  { id: 'mcq', label: 'MCQ' },
  { id: 'fill_blanks', label: 'Fill in the blanks' },
  { id: 'true_false', label: 'True / False' },
  { id: 'vsa', label: 'Very Short Answer' },
  { id: 'sa', label: 'Short Answer' },
  { id: 'la', label: 'Long Answer' },
  { id: 'application', label: 'Application' },
  { id: 'case_study', label: 'Case Study' },
  { id: 'competency', label: 'Competency' },
  { id: 'hots', label: 'HOTS' },
  { id: 'numerical', label: 'Numerical' },
];

export function DocumentStudio({
  docType,
  curricula,
  subjects,
  activeRole,
  workflowConfig,
  initialDocId,
  onClearInitialDoc,
  onNotify,
}: DocumentStudioProps) {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [curriculumFilter, setCurriculumFilter] = useState<string>('all');

  const [selectedDoc, setSelectedDoc] = useState<DocumentRecord | null>(null);
  const [versions, setVersions] = useState<DocumentVersionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'editor' | 'preview' | 'versions' | 'audit'>('editor');
  const [includeAnswers, setIncludeAnswers] = useState(true);
  const [creatingNew, setCreatingNew] = useState(false);

  // Generation / Metadata state
  const [title, setTitle] = useState('');
  const [curriculum, setCurriculum] = useState(curricula[0]?.code ?? 'CBSE');
  const [grade, setGrade] = useState('Grade 10');
  const [subject, setSubject] = useState(subjects[0]?.name ?? 'Physics');
  const [term, setTerm] = useState('Term 1');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [chapter, setChapter] = useState('');
  const [topic, setTopic] = useState('');
  const [subtopic, setSubtopic] = useState('');
  const [syllabusReference, setSyllabusReference] = useState('');
  const [periodsCount, setPeriodsCount] = useState(3);
  const [durationMinutes, setDurationMinutes] = useState(docType === 'question_paper' ? 60 : 40);
  const [totalMarks, setTotalMarks] = useState(docType === 'question_paper' ? 25 : 15);
  const [difficulty, setDifficulty] = useState('medium');
  const [questionCount, setQuestionCount] = useState(5);
  const [selectedQTypes, setSelectedQTypes] = useState<string[]>(['mcq', 'sa', 'application', 'hots']);
  const [learningObjectives, setLearningObjectives] = useState('');
  const [methodology, setMethodology] = useState('Inquiry-based learning with guided practice');
  const [pattern, setPattern] = useState('Section A (MCQ), Section B (Short Answer), Section C (Long Answer & Case Study)');
  const [content, setContent] = useState<Record<string, unknown>>({});

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenSection, setRegenSection] = useState<string | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [showRevisionInput, setShowRevisionInput] = useState(false);

  const [qBankPickerOpen, setQBankPickerOpen] = useState(false);
  const [qBankItems, setQBankItems] = useState<QuestionBankItem[]>([]);

  const loadList = async () => {
    setLoadingList(true);
    try {
      const qs = new URLSearchParams({ docType });
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (curriculumFilter !== 'all') qs.set('curriculum', curriculumFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest<{ documents: DocumentRecord[] }>(`/api/documents?${qs.toString()}`);
      setDocs(res.documents);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load documents.', 'error');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    setSelectedDoc(null);
    setCreatingNew(false);
    loadList();
  }, [docType, statusFilter, curriculumFilter]);

  useEffect(() => {
    if (initialDocId) {
      openDocument(initialDocId);
      onClearInitialDoc?.();
    }
  }, [initialDocId]);

  const openDocument = async (id: number) => {
    try {
      const res = await apiRequest<{
        document: DocumentRecord;
        versions: DocumentVersionRecord[];
        auditLogs: AuditLogRecord[];
      }>(`/api/documents/${id}`);
      const d = res.document;
      setSelectedDoc(d);
      setCreatingNew(false);
      setVersions(res.versions);
      setAuditLogs(res.auditLogs);
      setTitle(d.title);
      setCurriculum(d.curriculum);
      setGrade(d.grade);
      setSubject(d.subject);
      setTerm(d.term);
      setAcademicYear(d.academicYear);
      setChapter(d.chapter);
      setTopic(d.topic);
      setSubtopic(d.subtopic);
      setSyllabusReference(d.syllabusReference);
      setPeriodsCount(d.periodsCount ?? 3);
      setDurationMinutes(d.durationMinutes ?? (docType === 'question_paper' ? 60 : 40));
      setTotalMarks(d.totalMarks ?? 25);
      setDifficulty(d.difficulty ?? 'medium');
      setContent(d.content ?? {});
      setActiveTab('editor');
      setShowRevisionInput(false);
      setReviewComment('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not open document.', 'error');
    }
  };

  const startNewDocument = () => {
    setSelectedDoc(null);
    setCreatingNew(true);
    setVersions([]);
    setAuditLogs([]);
    setTitle('');
    setChapter('');
    setTopic('');
    setSubtopic('');
    setSyllabusReference('');
    setLearningObjectives('');
    setContent({});
    setActiveTab('editor');
  };

  const handleAiGenerate = async () => {
    if (!topic.trim() && !chapter.trim()) {
      onNotify('Please enter at least a chapter or topic before generating.', 'error');
      return;
    }
    setGenerating(true);
    try {
      let endpoint = '/api/ai/lesson-plan';
      let payload: Record<string, unknown> = {
        academicYear,
        curriculum,
        grade,
        subject,
        term,
        chapter,
        topic,
        subtopic,
        periodsCount,
        periodDurationMinutes: durationMinutes,
        learningObjectives,
        teachingMethodology: methodology,
        syllabusReference,
      };
      if (docType === 'lesson_notes') {
        endpoint = '/api/ai/lesson-notes';
        payload = {
          ...payload,
          uploadedReferences: (content.uploadedReferences as unknown[]) ?? [],
        };
      } else if (docType === 'worksheet') {
        endpoint = '/api/ai/worksheet';
        payload = {
          ...payload,
          learningOutcomes: learningObjectives,
          difficulty,
          questionCount,
          totalMarks,
          durationMinutes,
          questionTypes: selectedQTypes,
        };
      } else if (docType === 'question_paper') {
        endpoint = '/api/ai/question-paper';
        payload = {
          ...payload,
          examName: title || `${term} Examination — ${grade} ${subject}`,
          syllabusCoverage: chapter || topic,
          totalMarks,
          durationMinutes,
          pattern,
        };
      }

      const res = await apiRequest<{ content: Record<string, unknown> }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setContent(res.content);
      if (!title.trim()) {
        const autoTitle =
          (res.content.lessonTitle as string) ||
          (res.content.examName as string) ||
          `${topic || chapter} — ${DOC_TYPE_LABELS[docType]}`;
        setTitle(autoTitle);
      }
      onNotify('Content generated in British English. Please verify before submitting.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerateSection = async (sectionKey: string, label: string, currentVal: string) => {
    setRegenSection(sectionKey);
    try {
      const res = await apiRequest<{ text: string; verificationNote: string }>('/api/ai/regenerate-section', {
        method: 'POST',
        body: JSON.stringify({
          docType,
          sectionName: label,
          contextSummary: `${curriculum} ${grade} ${subject} — ${chapter} / ${topic}`,
          currentValue: currentVal,
          curriculum,
        }),
      });
      setContent((prev) => ({
        ...prev,
        [sectionKey]: res.text,
        verificationNotes: [
          ...((prev.verificationNotes as string[]) ?? []),
          `${label}: ${res.verificationNote}`,
        ].slice(-6),
      }));
      onNotify(`Regenerated "${label}".`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not regenerate section.', 'error');
    } finally {
      setRegenSection(null);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      onNotify('Please enter a document title.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        docType,
        title: title.trim(),
        academicYear,
        term,
        curriculum,
        grade,
        subject,
        chapter,
        topic,
        subtopic,
        syllabusReference,
        periodsCount,
        durationMinutes,
        totalMarks: docType === 'worksheet' || docType === 'question_paper' ? totalMarks : null,
        difficulty,
        needsVerification: Boolean((content.verificationNotes as string[] | undefined)?.length),
        content,
        changeSummary: selectedDoc ? 'Updated document content' : 'Initial draft created',
      };

      if (selectedDoc) {
        const res = await apiRequest<{ document: DocumentRecord }>(`/api/documents/${selectedDoc.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setSelectedDoc(res.document);
        onNotify(`Saved version ${res.document.version}.`, 'success');
        await openDocument(res.document.id);
      } else {
        const res = await apiRequest<{ document: DocumentRecord }>('/api/documents', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify(`Created draft ${res.document.docCode}.`, 'success');
        await openDocument(res.document.id);
      }
      await loadList();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save document.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleWorkflow = async (
    action: 'submit' | 'resubmit' | 'review' | 'request_revision' | 'approve' | 'finalise',
  ) => {
    if (!selectedDoc) return;
    if (action === 'request_revision' && !reviewComment.trim()) {
      setShowRevisionInput(true);
      onNotify('Please provide review feedback explaining what needs revision.', 'error');
      return;
    }
    try {
      const res = await apiRequest<{ document: DocumentRecord }>(`/api/documents/${selectedDoc.id}/workflow`, {
        method: 'POST',
        body: JSON.stringify({ action, comments: reviewComment.trim() }),
      });
      setSelectedDoc(res.document);
      setReviewComment('');
      setShowRevisionInput(false);
      onNotify(`Status updated to ${STATUS_LABELS[res.document.status]}.`, 'success');
      await openDocument(res.document.id);
      await loadList();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Workflow action failed.', 'error');
    }
  };

  const handleDelete = async (doc: DocumentRecord) => {
    try {
      await apiRequest(`/api/documents/${doc.id}`, { method: 'DELETE' });
      onNotify(`Deleted ${doc.docCode}.`, 'success');
      setSelectedDoc(null);
      setCreatingNew(false);
      await loadList();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete document.', 'error');
    }
  };

  const handleReferenceUpload = async (file: File) => {
    try {
      const text = await file.text();
      const summary = text.slice(0, 800);
      setContent((prev) => ({
        ...prev,
        uploadedReferences: [
          ...((prev.uploadedReferences as Array<{ name: string; summary: string }>) ?? []),
          { name: file.name, summary },
        ],
      }));
      onNotify(`Attached reference "${file.name}".`, 'success');
    } catch {
      onNotify('Could not read file. Try a text or markdown reference.', 'error');
    }
  };

  const openBankPicker = async () => {
    setQBankPickerOpen(true);
    try {
      const res = await apiRequest<{ questions: QuestionBankItem[] }>(
        `/api/question-bank?subject=${encodeURIComponent(subject)}`,
      );
      setQBankItems(res.questions);
    } catch {
      onNotify('Failed to load Question Bank.', 'error');
    }
  };

  const insertFromBank = (q: QuestionBankItem) => {
    if (docType === 'worksheet') {
      const existing = ((content as unknown as WorksheetContent).questions ?? []).slice();
      existing.push({
        id: `qb-${Date.now()}-${q.id}`,
        numberLabel: String(existing.length + 1),
        questionType: q.questionType,
        questionText: q.questionText,
        options: q.options,
        marks: q.marks,
        difficulty: q.difficulty,
        bloomLevel: q.bloomLevel,
        chapter: q.chapter,
        answer: q.answer,
        markingScheme: q.markingScheme,
      });
      setContent({ ...content, questions: existing });
    } else if (docType === 'question_paper') {
      const paper = content as unknown as QuestionPaperContent;
      const sections = (paper.sections ?? [
        { id: 'sec-a', label: 'Section A', title: 'Questions', instructions: 'Answer all questions.', questions: [] },
      ]).map((s) => ({ ...s, questions: [...(s.questions ?? [])] }));
      const lastIdx = sections.length - 1;
      const totalExisting = sections.reduce((sum, s) => sum + s.questions.length, 0);
      sections[lastIdx].questions.push({
        id: `qb-${Date.now()}-${q.id}`,
        numberLabel: String(totalExisting + 1),
        questionType: q.questionType,
        questionText: q.questionText,
        options: q.options,
        marks: q.marks,
        difficulty: q.difficulty,
        bloomLevel: q.bloomLevel,
        assessmentObjective: q.assessmentObjective,
        chapter: q.chapter,
        answer: q.answer,
        markingScheme: q.markingScheme,
      });
      setContent({ ...paper, sections });
    }
    onNotify(`Inserted ${q.questionCode} into document.`, 'success');
  };

  const verificationReport = useMemo(() => {
    if (docType !== 'question_paper') return null;
    const paper = content as unknown as QuestionPaperContent;
    if (!paper.sections?.length) return null;
    return verifyQuestionPaper(paper, totalMarks);
  }, [docType, content, totalMarks]);

  const buildCurrentDocForExport = (): DocumentRecord =>
    selectedDoc
      ? { ...selectedDoc, title, curriculum, grade, subject, term, academicYear, totalMarks, durationMinutes, content }
      : {
          id: 0,
          docCode: `${docType.toUpperCase().slice(0, 2)}-DRAFT`,
          docType,
          title: title || 'Untitled Academic Document',
          status: 'draft',
          academicYear,
          term,
          curriculum,
          grade,
          departmentId: null,
          subject,
          chapter,
          topic,
          subtopic,
          authorId: null,
          authorUid: '',
          authorName: 'Faculty',
          version: 1,
          totalMarks,
          durationMinutes,
          periodsCount,
          difficulty,
          syllabusReference,
          needsVerification: false,
          content,
          dueDate: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

  // Render List View
  if (!selectedDoc && !creatingNew) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#162119]">
              {DOC_TYPE_LABELS[docType]}s
            </h1>
            <p className="text-sm text-[#506156] mt-0.5">
              Create, edit, verify, submit, and export standardised school {DOC_TYPE_LABELS[docType].toLowerCase()}s.
            </p>
          </div>
          <button
            type="button"
            onClick={startNewDocument}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1f6e43] hover:bg-[#175734] text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New {DOC_TYPE_LABELS[docType]}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#506156] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadList()}
              placeholder={`Search ${DOC_TYPE_LABELS[docType].toLowerCase()}s…`}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1f6e43]/30 focus:border-[#1f6e43]"
            />
          </div>
          <select
            value={curriculumFilter}
            onChange={(e) => setCurriculumFilter(e.target.value)}
            aria-label="Filter by curriculum"
            className="px-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md text-[#162119]"
          >
            <option value="all">All Curricula</option>
            {curricula.map((c) => (
              <option key={c.code} value={c.code}>{c.code}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="px-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md text-[#162119]"
          >
            <option value="all">All Statuses</option>
            {(Object.keys(STATUS_LABELS) as DocStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={loadList}
            className="px-3.5 py-2 text-sm border border-[#dce4de] bg-white hover:bg-[#f5f7f5] rounded-md cursor-pointer"
          >
            Filter
          </button>
        </div>

        <div className="bg-white border border-[#dce4de] rounded-lg overflow-hidden">
          {loadingList ? (
            <div className="p-8 text-sm text-[#506156]">Loading records…</div>
          ) : docs.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <FileText className="w-8 h-8 text-[#9cb0a1] mx-auto" />
              <p className="text-sm text-[#506156]">
                No {DOC_TYPE_LABELS[docType].toLowerCase()}s match your current filters.
              </p>
              <button
                type="button"
                onClick={startNewDocument}
                className="px-4 py-2 bg-[#1f6e43] text-white text-sm font-medium rounded-md cursor-pointer"
              >
                Create your first {DOC_TYPE_LABELS[docType]}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#f7faf7] border-b border-[#dce4de] text-xs text-[#506156]">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Document</th>
                    <th className="text-left font-medium px-3 py-3">Curriculum</th>
                    <th className="text-left font-medium px-3 py-3">Subject & Grade</th>
                    <th className="text-left font-medium px-3 py-3">Status</th>
                    <th className="text-right font-medium px-3 py-3">Ver</th>
                    <th className="text-right font-medium px-5 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef3ef]">
                  {docs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-[#f9fbf9]">
                      <td className="px-5 py-3">
                        <div className="font-medium text-[#162119]">{doc.title}</div>
                        <div className="text-xs text-[#506156] mt-0.5">
                          <span className="font-mono">{doc.docCode}</span> · {doc.authorName}
                          {doc.needsVerification && (
                            <span className="text-[#c85c12]"> · Verification noted</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-[#506156] whitespace-nowrap">{doc.curriculum}</td>
                      <td className="px-3 py-3 text-xs text-[#506156] whitespace-nowrap">
                        {doc.subject} · {doc.grade}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <StatusText status={doc.status} />
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-[#506156]">
                        v{doc.version}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openDocument(doc.id)}
                          className="text-xs font-medium text-[#1f6e43] hover:underline cursor-pointer"
                        >
                          Open studio
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  const requiredStages = getRequiredApprovalStages(docType, workflowConfig);
  const currentStatus = (selectedDoc?.status ?? 'draft') as DocStatus;

  return (
    <div className="space-y-5">
      {/* Editor Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedDoc(null);
              setCreatingNew(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-[#dce4de] bg-white hover:bg-[#f5f7f5] rounded-md cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <div>
            <div className="flex items-center gap-2 text-xs text-[#506156]">
              <span>{DOC_TYPE_LABELS[docType]}</span>
              {selectedDoc && (
                <>
                  <span>·</span>
                  <span className="font-mono">{selectedDoc.docCode}</span>
                  <span>·</span>
                  <span className="font-mono">v{selectedDoc.version}</span>
                  <span>·</span>
                  <StatusText status={selectedDoc.status} />
                </>
              )}
            </div>
            <h1 className="font-display text-xl font-bold text-[#162119]">
              {title || `New ${DOC_TYPE_LABELS[docType]}`}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1f6e43] hover:bg-[#175734] text-white text-sm font-medium rounded-md disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving…' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            onClick={() => exportDocumentToDocx(buildCurrentDocForExport(), includeAnswers)}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#dce4de] bg-white hover:bg-[#f5f7f5] text-sm rounded-md cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Word</span>
          </button>
          <button
            type="button"
            onClick={() => exportDocumentToPdf(buildCurrentDocForExport(), includeAnswers)}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#dce4de] bg-white hover:bg-[#f5f7f5] text-sm rounded-md cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            aria-label="Print document"
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#dce4de] bg-white hover:bg-[#f5f7f5] text-sm rounded-md cursor-pointer"
          >
            <Printer className="w-4 h-4" />
          </button>
          {selectedDoc && (activeRole === 'admin' || selectedDoc.status === 'draft') && (
            <button
              type="button"
              onClick={() => handleDelete(selectedDoc)}
              aria-label={`Delete ${selectedDoc.docCode}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#f5c2c2] text-[#b91c1c] bg-white hover:bg-[#fef2f2] text-sm rounded-md cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Approval Stage Pipeline & Actions */}
      {selectedDoc && (
        <div className="no-print bg-white border border-[#dce4de] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#506156]">
            <span className="font-medium text-[#162119]">Approval Path:</span>
            {requiredStages.map((stage, i) => (
              <span key={stage} className="inline-flex items-center gap-2">
                <span>{stage}</span>
                {i < requiredStages.length - 1 && <span aria-hidden="true">→</span>}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canPerformWorkflowAction(currentStatus, docType, activeRole, 'submit', workflowConfig) && (
              <button
                type="button"
                onClick={() => handleWorkflow('submit')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#c85c12] hover:bg-[#a64a0d] text-white text-xs font-medium rounded-md cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Submit for Review
              </button>
            )}
            {canPerformWorkflowAction(currentStatus, docType, activeRole, 'resubmit', workflowConfig) && (
              <button
                type="button"
                onClick={() => handleWorkflow('resubmit')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#c85c12] hover:bg-[#a64a0d] text-white text-xs font-medium rounded-md cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Resubmit
              </button>
            )}
            {canPerformWorkflowAction(currentStatus, docType, activeRole, 'request_revision', workflowConfig) && (
              <button
                type="button"
                onClick={() => setShowRevisionInput((v) => !v)}
                className="px-3 py-1.5 border border-[#f1cfb3] bg-[#fdf0e6] text-[#9a3f07] text-xs font-medium rounded-md cursor-pointer"
              >
                Request Revision
              </button>
            )}
            {canPerformWorkflowAction(currentStatus, docType, activeRole, 'approve', workflowConfig) && (
              <button
                type="button"
                onClick={() => handleWorkflow('approve')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1f6e43] hover:bg-[#175734] text-white text-xs font-medium rounded-md cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve Stage
              </button>
            )}
          </div>

          {showRevisionInput && (
            <div className="w-full pt-3 border-t border-[#eef3ef] flex flex-wrap gap-2">
              <input
                type="text"
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Explain required edits or syllabus adjustments…"
                className="flex-1 min-w-[240px] px-3 py-1.5 text-sm border border-[#dce4de] rounded-md"
              />
              <button
                type="button"
                onClick={() => handleWorkflow('request_revision')}
                className="px-3.5 py-1.5 bg-[#b91c1c] text-white text-xs font-medium rounded-md cursor-pointer"
              >
                Send Revision Request
              </button>
            </div>
          )}
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="no-print flex items-center gap-1 p-1 bg-[#e6ece7] rounded-lg w-fit">
        {[
          { id: 'editor', label: 'Studio Editor' },
          { id: 'preview', label: 'Print Preview' },
          ...(selectedDoc
            ? [
                { id: 'versions', label: `Versions (${versions.length})` },
                { id: 'audit', label: `Audit Trail (${auditLogs.length})` },
              ]
            : []),
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === tab.id ? 'bg-white text-[#162119] shadow-sm' : 'text-[#506156] hover:text-[#162119]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Verification Notes Banner */}
      {Array.isArray(content.verificationNotes) && (content.verificationNotes as string[]).length > 0 && activeTab !== 'versions' && activeTab !== 'audit' && (
        <div className="no-print border border-[#f1cfb3] bg-[#fdf0e6] rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-[#9a3f07]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Teacher verification notes:</span>{' '}
            {(content.verificationNotes as string[]).join(' · ')}
          </div>
        </div>
      )}

      {activeTab === 'editor' && (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left Rail: Inputs & AI Engine */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-[#dce4de] rounded-lg p-5 space-y-3.5">
              <h2 className="font-display text-sm font-semibold text-[#162119]">
                Academic Configuration
              </h2>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#506156]">Document Title</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`e.g. Spherical Mirrors ${DOC_TYPE_LABELS[docType]}`}
                  className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#506156]">Curriculum</span>
                  <select
                    value={curriculum}
                    onChange={(e) => setCurriculum(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-[#dce4de] rounded-md bg-white"
                  >
                    {curricula.map((c) => (
                      <option key={c.code} value={c.code}>{c.code}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#506156]">Grade / Class</span>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-[#dce4de] rounded-md bg-white"
                  >
                    {GRADES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#506156]">Subject</span>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-[#dce4de] rounded-md bg-white"
                  >
                    {subjects.map((s) => (
                      <option key={s.code} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#506156]">Term</span>
                  <select
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-[#dce4de] rounded-md bg-white"
                  >
                    {TERMS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#506156]">Unit / Chapter</span>
                <input
                  type="text"
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  placeholder="e.g. Light – Reflection and Refraction"
                  className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#506156]">Topic</span>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Spherical Mirrors"
                  className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#506156]">Syllabus Reference (optional)</span>
                <input
                  type="text"
                  value={syllabusReference}
                  onChange={(e) => setSyllabusReference(e.target.value)}
                  placeholder="Supplied official code"
                  className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md"
                />
              </label>

              {docType === 'lesson_plan' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#506156]">Periods</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={periodsCount}
                        onChange={(e) => setPeriodsCount(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md tabular-nums"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#506156]">Mins / Period</span>
                      <input
                        type="number"
                        min={20}
                        max={120}
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md tabular-nums"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#506156]">Methodology</span>
                    <input
                      type="text"
                      value={methodology}
                      onChange={(e) => setMethodology(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md"
                    />
                  </label>
                </>
              )}

              {(docType === 'worksheet' || docType === 'question_paper') && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#506156]">Total Marks</span>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={totalMarks}
                      onChange={(e) => setTotalMarks(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md tabular-nums"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#506156]">Duration (min)</span>
                    <input
                      type="number"
                      min={15}
                      max={240}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md tabular-nums"
                    />
                  </label>
                </div>
              )}

              {docType === 'worksheet' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#506156]">Questions</span>
                      <input
                        type="number"
                        min={2}
                        max={20}
                        value={questionCount}
                        onChange={(e) => setQuestionCount(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md tabular-nums"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#506156]">Difficulty</span>
                      <select
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value)}
                        className="w-full px-2.5 py-2 text-sm border border-[#dce4de] rounded-md bg-white"
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="difficult">Difficult</option>
                        <option value="mixed">Mixed</option>
                      </select>
                    </label>
                  </div>
                  <div className="text-xs font-medium text-[#506156] pt-1">Question Types</div>
                  <div className="flex flex-wrap gap-1.5">
                    {WORKSHEET_TYPES.map((qt) => {
                      const active = selectedQTypes.includes(qt.id);
                      return (
                        <button
                          key={qt.id}
                          type="button"
                          onClick={() =>
                            setSelectedQTypes((prev) =>
                              active ? prev.filter((x) => x !== qt.id) : [...prev, qt.id],
                            )
                          }
                          className={`px-2 py-1 text-xs rounded border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#e6f2ea] border-[#4ca36d] text-[#175734]'
                              : 'bg-white border-[#dce4de] text-[#506156]'
                          }`}
                        >
                          {qt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {docType === 'question_paper' && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#506156]">Section Pattern</span>
                  <textarea
                    rows={2}
                    value={pattern}
                    onChange={(e) => setPattern(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md"
                  />
                </label>
              )}

              {(docType === 'lesson_plan' || docType === 'lesson_notes' || docType === 'worksheet') && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#506156]">Learning Objectives / Notes</span>
                  <textarea
                    rows={2}
                    value={learningObjectives}
                    onChange={(e) => setLearningObjectives(e.target.value)}
                    placeholder="Key competencies or focus points…"
                    className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md"
                  />
                </label>
              )}

              <button
                type="button"
                onClick={handleAiGenerate}
                disabled={generating}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#c85c12] hover:bg-[#a64a0d] text-white text-sm font-medium rounded-md transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                <span>{generating ? 'Generating with AI…' : `Generate ${DOC_TYPE_LABELS[docType]}`}</span>
              </button>

              {(docType === 'worksheet' || docType === 'question_paper') && (
                <button
                  type="button"
                  onClick={openBankPicker}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 border border-[#dce4de] bg-white hover:bg-[#f5f7f5] text-sm font-medium rounded-md cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Insert from Question Bank</span>
                </button>
              )}

              {docType === 'lesson_notes' && (
                <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 border border-[#dce4de] bg-white hover:bg-[#f5f7f5] text-sm font-medium rounded-md cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>Attach Reference Material</span>
                  <input
                    type="file"
                    accept=".txt,.md,.csv"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handleReferenceUpload(e.target.files[0])}
                  />
                </label>
              )}
            </div>

            {/* Automated Verification Report for Question Papers */}
            {verificationReport && (
              <div className="bg-white border border-[#dce4de] rounded-lg p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-[#162119]">
                    Automated Verification
                  </h3>
                  <span className={`text-xs font-medium ${verificationReport.isValid ? 'text-[#1f6e43]' : 'text-[#c85c12]'}`}>
                    {verificationReport.isValid ? 'Checks passed' : 'Needs review'}
                  </span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#506156]">Total Marks</span>
                    <span className="font-mono tabular-nums text-[#162119]">
                      {verificationReport.totalMarksCalculated} / {verificationReport.targetMarks}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#506156]">Sequential Numbering</span>
                    <span className={verificationReport.numberingSequential ? 'text-[#1f6e43]' : 'text-[#b91c1c]'}>
                      {verificationReport.numberingSequential ? 'Valid' : 'Gaps detected'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#506156]">Duplicate Questions</span>
                    <span className={verificationReport.duplicateQuestions.length === 0 ? 'text-[#1f6e43]' : 'text-[#b91c1c]'}>
                      {verificationReport.duplicateQuestions.length}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[#eef3ef]">
                    <div className="text-[#506156] mb-1">Difficulty Split</div>
                    <div className="font-mono text-[#162119] tabular-nums">
                      Easy {verificationReport.difficultyPercentages.easy}% · Med {verificationReport.difficultyPercentages.medium}% · Diff {verificationReport.difficultyPercentages.difficult}%
                    </div>
                  </div>
                  {verificationReport.warnings.length > 0 && (
                    <ul className="pt-2 border-t border-[#eef3ef] space-y-1 text-[#9a3f07]">
                      {verificationReport.warnings.map((w, i) => (
                        <li key={i}>• {w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Pane: Structured Editor */}
          <div className="lg:col-span-8 bg-white border border-[#dce4de] rounded-lg p-6 space-y-5">
            {docType === 'lesson_plan' && (
              <LessonPlanEditor
                data={content as unknown as LessonPlanContent}
                onChange={(next) => setContent(next as unknown as Record<string, unknown>)}
                onRegenerate={handleRegenerateSection}
                regenSection={regenSection}
              />
            )}
            {docType === 'lesson_notes' && (
              <LessonNotesEditor
                data={content as unknown as LessonNotesContent}
                onChange={(next) => setContent(next as unknown as Record<string, unknown>)}
                onRegenerate={handleRegenerateSection}
                regenSection={regenSection}
              />
            )}
            {docType === 'worksheet' && (
              <WorksheetEditor
                data={content as unknown as WorksheetContent}
                onChange={(next) => setContent(next as unknown as Record<string, unknown>)}
                includeAnswers={includeAnswers}
                setIncludeAnswers={setIncludeAnswers}
              />
            )}
            {docType === 'question_paper' && (
              <QuestionPaperEditor
                data={content as unknown as QuestionPaperContent}
                onChange={(next) => setContent(next as unknown as Record<string, unknown>)}
                includeAnswers={includeAnswers}
                setIncludeAnswers={setIncludeAnswers}
              />
            )}
          </div>
        </div>
      )}

      {activeTab === 'preview' && (
        <div className="print-sheet bg-white border border-[#dce4de] rounded-lg p-8 max-w-4xl mx-auto space-y-6">
          <div className="no-print flex items-center justify-between pb-4 border-b border-[#dce4de]">
            <span className="text-xs text-[#506156]">Printable Institutional Layout</span>
            {(docType === 'worksheet' || docType === 'question_paper') && (
              <div className="flex items-center gap-1 p-1 bg-[#e6ece7] rounded-md">
                <button
                  type="button"
                  onClick={() => setIncludeAnswers(false)}
                  className={`px-3 py-1 text-xs rounded font-medium cursor-pointer ${!includeAnswers ? 'bg-white text-[#162119]' : 'text-[#506156]'}`}
                >
                  Student Copy
                </button>
                <button
                  type="button"
                  onClick={() => setIncludeAnswers(true)}
                  className={`px-3 py-1 text-xs rounded font-medium cursor-pointer ${includeAnswers ? 'bg-white text-[#162119]' : 'text-[#506156]'}`}
                >
                  Teacher Marking Key
                </button>
              </div>
            )}
          </div>
          <DocumentPrintBody
            doc={buildCurrentDocForExport()}
            includeAnswers={includeAnswers}
          />
        </div>
      )}

      {activeTab === 'versions' && (
        <div className="bg-white border border-[#dce4de] rounded-lg divide-y divide-[#eef3ef]">
          {versions.length === 0 ? (
            <div className="p-6 text-sm text-[#506156]">No saved revisions yet.</div>
          ) : (
            versions.map((v) => (
              <div key={v.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-[#162119]">
                    <History className="w-4 h-4 text-[#1f6e43]" />
                    <span>Version {v.versionNumber} — {v.title}</span>
                  </div>
                  <div className="text-xs text-[#506156] mt-0.5">
                    {v.changeSummary} · {v.createdBy} · {new Date(v.createdAt).toLocaleString('en-GB')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setContent(v.content);
                    setActiveTab('editor');
                    onNotify(`Loaded version ${v.versionNumber} into editor. Save to apply.`, 'success');
                  }}
                  className="text-xs font-medium text-[#1f6e43] hover:underline cursor-pointer"
                >
                  Restore copy
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="bg-white border border-[#dce4de] rounded-lg divide-y divide-[#eef3ef]">
          {auditLogs.map((l) => (
            <div key={l.id} className="p-4 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#162119]">
                  {l.actorName} ({l.actorRole.replace(/_/g, ' ')}) — {l.action.replace(/_/g, ' ')}
                </span>
                <span className="font-mono text-[#506156] tabular-nums">
                  {new Date(l.createdAt).toLocaleString('en-GB')}
                </span>
              </div>
              <p className="text-sm text-[#506156]">{l.comments}</p>
            </div>
          ))}
        </div>
      )}

      {/* Question Bank Picker Modal */}
      {qBankPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#dce4de] rounded-lg max-w-2xl w-full max-h-[80vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#dce4de] flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-[#162119]">
                Insert Question from Bank ({subject})
              </h3>
              <button
                type="button"
                onClick={() => setQBankPickerOpen(false)}
                className="text-sm text-[#506156] hover:text-[#162119] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="p-4 overflow-y-auto divide-y divide-[#eef3ef]">
              {qBankItems.length === 0 ? (
                <p className="text-sm text-[#506156] py-6 text-center">No questions found for {subject}.</p>
              ) : (
                qBankItems.map((q) => (
                  <div key={q.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-[#506156]">
                        <span className="font-mono">{q.questionCode}</span> · {q.questionType.toUpperCase()} · {q.marks}m · {q.difficulty} · {q.bloomLevel}
                      </div>
                      <p className="text-sm text-[#162119]">{q.questionText}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => insertFromBank(q)}
                      className="px-3 py-1.5 bg-[#1f6e43] text-white text-xs font-medium rounded-md shrink-0 cursor-pointer"
                    >
                      Insert
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SectionField({
  label,
  value,
  onChange,
  rows = 3,
  onRegenerate,
  busy,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  onRegenerate?: () => void;
  busy?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-[#162119]">{label}</label>
        {onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            disabled={busy}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#c85c12] hover:underline disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} />
            <span>{busy ? 'Regenerating…' : 'Regenerate section'}</span>
          </button>
        )}
      </div>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1f6e43]/25"
      />
    </div>
  );
}

function LessonPlanEditor({
  data,
  onChange,
  onRegenerate,
  regenSection,
}: {
  data: LessonPlanContent;
  onChange: (next: LessonPlanContent) => void;
  onRegenerate: (key: string, label: string, currentVal: string) => void;
  regenSection: string | null;
}) {
  const safe = data ?? ({} as LessonPlanContent);
  const setField = <K extends keyof LessonPlanContent>(k: K, v: LessonPlanContent[K]) =>
    onChange({ ...safe, [k]: v });

  return (
    <div className="space-y-4">
      <h2 className="font-display text-base font-semibold text-[#162119] border-b border-[#eef3ef] pb-2">
        Standardised Lesson Plan Template
      </h2>
      <SectionField
        label="Learning Outcomes (one per line)"
        value={(safe.learningOutcomes ?? []).join('\n')}
        onChange={(v) => setField('learningOutcomes', v.split('\n').filter(Boolean))}
        rows={3}
      />
      <SectionField
        label="Previous Knowledge"
        value={safe.previousKnowledge ?? ''}
        onChange={(v) => setField('previousKnowledge', v)}
        rows={2}
      />
      <SectionField
        label="Introduction / Starter Activity"
        value={safe.starterActivity ?? ''}
        onChange={(v) => setField('starterActivity', v)}
        onRegenerate={() => onRegenerate('starterActivity', 'Introduction / Starter Activity', safe.starterActivity ?? '')}
        busy={regenSection === 'starterActivity'}
      />
      <SectionField
        label="Teaching Methodology"
        value={safe.teachingMethodology ?? ''}
        onChange={(v) => setField('teachingMethodology', v)}
        rows={2}
      />
      <div className="grid md:grid-cols-2 gap-4">
        <SectionField
          label="Teacher Activities"
          value={safe.teacherActivities ?? ''}
          onChange={(v) => setField('teacherActivities', v)}
          onRegenerate={() => onRegenerate('teacherActivities', 'Teacher Activities', safe.teacherActivities ?? '')}
          busy={regenSection === 'teacherActivities'}
        />
        <SectionField
          label="Student Activities"
          value={safe.studentActivities ?? ''}
          onChange={(v) => setField('studentActivities', v)}
          onRegenerate={() => onRegenerate('studentActivities', 'Student Activities', safe.studentActivities ?? '')}
          busy={regenSection === 'studentActivities'}
        />
      </div>
      <SectionField
        label="Differentiated Instruction"
        value={safe.differentiatedInstruction ?? ''}
        onChange={(v) => setField('differentiatedInstruction', v)}
        onRegenerate={() => onRegenerate('differentiatedInstruction', 'Differentiated Instruction', safe.differentiatedInstruction ?? '')}
        busy={regenSection === 'differentiatedInstruction'}
      />
      <SectionField
        label="Higher-Order Thinking Questions (one per line)"
        value={(safe.higherOrderQuestions ?? []).join('\n')}
        onChange={(v) => setField('higherOrderQuestions', v.split('\n').filter(Boolean))}
        rows={3}
      />
      <div className="grid md:grid-cols-2 gap-4">
        <SectionField
          label="Formative Assessment"
          value={safe.formativeAssessment ?? ''}
          onChange={(v) => setField('formativeAssessment', v)}
          rows={2}
        />
        <SectionField
          label="Homework / Extension Activity"
          value={safe.homeworkExtension ?? ''}
          onChange={(v) => setField('homeworkExtension', v)}
          rows={2}
        />
      </div>
      <SectionField
        label="Expected Learning Outcomes"
        value={safe.expectedOutcomes ?? ''}
        onChange={(v) => setField('expectedOutcomes', v)}
        rows={2}
      />
      <SectionField
        label="Reflection & Teacher Remarks"
        value={safe.teacherReflection ?? ''}
        onChange={(v) => setField('teacherReflection', v)}
        rows={2}
      />
    </div>
  );
}

function LessonNotesEditor({
  data,
  onChange,
  onRegenerate,
  regenSection,
}: {
  data: LessonNotesContent;
  onChange: (next: LessonNotesContent) => void;
  onRegenerate: (key: string, label: string, currentVal: string) => void;
  regenSection: string | null;
}) {
  const safe = data ?? ({} as LessonNotesContent);
  const setField = <K extends keyof LessonNotesContent>(k: K, v: LessonNotesContent[K]) =>
    onChange({ ...safe, [k]: v });

  return (
    <div className="space-y-4">
      <h2 className="font-display text-base font-semibold text-[#162119] border-b border-[#eef3ef] pb-2">
        Student Lesson Notes Structure
      </h2>
      <SectionField
        label="1. Topic Introduction"
        value={safe.topicIntroduction ?? ''}
        onChange={(v) => setField('topicIntroduction', v)}
        onRegenerate={() => onRegenerate('topicIntroduction', 'Topic Introduction', safe.topicIntroduction ?? '')}
        busy={regenSection === 'topicIntroduction'}
      />
      <SectionField
        label="2. Concept Explanation"
        value={safe.conceptExplanation ?? ''}
        onChange={(v) => setField('conceptExplanation', v)}
      />
      <SectionField
        label="3. Detailed Explanations"
        value={safe.detailedExplanations ?? ''}
        onChange={(v) => setField('detailedExplanations', v)}
        rows={4}
      />
      <SectionField
        label="4. Formulae, Derivations or Chemical Equations"
        value={safe.derivationsOrEquations ?? ''}
        onChange={(v) => setField('derivationsOrEquations', v)}
        rows={3}
        onRegenerate={() => onRegenerate('derivationsOrEquations', 'Formulae and Derivations', safe.derivationsOrEquations ?? '')}
        busy={regenSection === 'derivationsOrEquations'}
      />
      <SectionField
        label="5. Real-World Applications (one per line)"
        value={(safe.realWorldApplications ?? []).join('\n')}
        onChange={(v) => setField('realWorldApplications', v.split('\n').filter(Boolean))}
        rows={2}
      />
      <SectionField
        label="6. Summary"
        value={safe.summary ?? ''}
        onChange={(v) => setField('summary', v)}
        rows={2}
      />
      {(safe.examples?.length ?? 0) > 0 && (
        <div className="border-t border-[#eef3ef] pt-3 space-y-2">
          <div className="text-xs font-semibold text-[#162119]">Worked Examples ({safe.examples.length})</div>
          {safe.examples.map((ex, idx) => (
            <div key={idx} className="p-3 border border-[#eef3ef] rounded-md bg-[#f9fbf9] text-sm">
              <div className="font-medium text-[#162119]">{ex.title}</div>
              <p className="text-[#506156] mt-0.5">{ex.body}</p>
              {ex.solution && <p className="text-[#1f6e43] text-xs mt-1">Solution: {ex.solution}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function WorksheetEditor({
  data,
  onChange,
  includeAnswers,
  setIncludeAnswers,
}: {
  data: WorksheetContent;
  onChange: (next: WorksheetContent) => void;
  includeAnswers: boolean;
  setIncludeAnswers: (v: boolean) => void;
}) {
  const safe = data ?? ({} as WorksheetContent);
  const questions = safe.questions ?? [];

  const updateQ = (idx: number, patch: Partial<AssessmentQuestion>) => {
    const next = questions.map((q, i) => (i === idx ? { ...q, ...patch } : q));
    onChange({ ...safe, questions: next });
  };

  const addBlank = () => {
    onChange({
      ...safe,
      questions: [
        ...questions,
        {
          id: `ws-${Date.now()}`,
          numberLabel: String(questions.length + 1),
          questionType: 'sa',
          questionText: '',
          marks: 2,
          difficulty: 'medium',
          bloomLevel: 'Understand',
          answer: '',
          markingScheme: '',
        },
      ],
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef3ef] pb-3">
        <h2 className="font-display text-base font-semibold text-[#162119]">
          Worksheet Items ({questions.length})
        </h2>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-0.5 bg-[#e6ece7] rounded-md">
            <button
              type="button"
              onClick={() => setIncludeAnswers(false)}
              className={`px-2.5 py-1 text-xs rounded font-medium cursor-pointer ${!includeAnswers ? 'bg-white text-[#162119]' : 'text-[#506156]'}`}
            >
              Student View
            </button>
            <button
              type="button"
              onClick={() => setIncludeAnswers(true)}
              className={`px-2.5 py-1 text-xs rounded font-medium cursor-pointer ${includeAnswers ? 'bg-white text-[#162119]' : 'text-[#506156]'}`}
            >
              Teacher Key
            </button>
          </div>
          <button
            type="button"
            onClick={addBlank}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[#dce4de] rounded-md hover:bg-[#f5f7f5] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </div>

      <SectionField
        label="Student Instructions"
        value={safe.instructions ?? ''}
        onChange={(v) => onChange({ ...safe, instructions: v })}
        rows={2}
      />

      <div className="space-y-3">
        {questions.map((q, idx) => (
          <div key={q.id || idx} className="p-4 border border-[#dce4de] rounded-md space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#506156]">
              <span className="font-mono font-semibold text-[#162119]">
                Q{q.numberLabel} · {q.questionType.toUpperCase()} · {q.difficulty} · {q.bloomLevel}
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={q.marks}
                  onChange={(e) => updateQ(idx, { marks: Number(e.target.value) })}
                  className="w-14 px-2 py-0.5 text-xs border border-[#dce4de] rounded tabular-nums text-right"
                  aria-label="Marks"
                />
                <span>marks</span>
                <button
                  type="button"
                  onClick={() => onChange({ ...safe, questions: questions.filter((_, i) => i !== idx) })}
                  className="text-[#b91c1c] hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>
            <textarea
              rows={2}
              value={q.questionText}
              onChange={(e) => updateQ(idx, { questionText: e.target.value })}
              placeholder="Enter question text…"
              className="w-full px-3 py-1.5 text-sm border border-[#dce4de] rounded-md"
            />
            {includeAnswers && (
              <div className="grid md:grid-cols-2 gap-3 pt-1">
                <input
                  type="text"
                  value={q.answer}
                  onChange={(e) => updateQ(idx, { answer: e.target.value })}
                  placeholder="Model answer"
                  className="w-full px-2.5 py-1.5 text-xs border border-[#dce4de] rounded bg-[#f9fbf9]"
                />
                <input
                  type="text"
                  value={q.markingScheme}
                  onChange={(e) => updateQ(idx, { markingScheme: e.target.value })}
                  placeholder="Marking scheme"
                  className="w-full px-2.5 py-1.5 text-xs border border-[#dce4de] rounded bg-[#f9fbf9]"
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function QuestionPaperEditor({
  data,
  onChange,
  includeAnswers,
  setIncludeAnswers,
}: {
  data: QuestionPaperContent;
  onChange: (next: QuestionPaperContent) => void;
  includeAnswers: boolean;
  setIncludeAnswers: (v: boolean) => void;
}) {
  const safe = data ?? ({} as QuestionPaperContent);
  const sections = safe.sections ?? [];

  const updateQuestion = (secIdx: number, qIdx: number, patch: Partial<AssessmentQuestion>) => {
    const nextSections = sections.map((sec, sI) =>
      sI !== secIdx
        ? sec
        : {
            ...sec,
            questions: sec.questions.map((q, qI) => (qI === qIdx ? { ...q, ...patch } : q)),
          },
    );
    onChange({ ...safe, sections: nextSections });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef3ef] pb-3">
        <h2 className="font-display text-base font-semibold text-[#162119]">
          Question Paper Sections ({sections.length})
        </h2>
        <div className="flex items-center gap-1 p-0.5 bg-[#e6ece7] rounded-md">
          <button
            type="button"
            onClick={() => setIncludeAnswers(false)}
            className={`px-2.5 py-1 text-xs rounded font-medium cursor-pointer ${!includeAnswers ? 'bg-white text-[#162119]' : 'text-[#506156]'}`}
          >
            Exam Paper
          </button>
          <button
            type="button"
            onClick={() => setIncludeAnswers(true)}
            className={`px-2.5 py-1 text-xs rounded font-medium cursor-pointer ${includeAnswers ? 'bg-white text-[#162119]' : 'text-[#506156]'}`}
          >
            Marking Scheme
          </button>
        </div>
      </div>

      {sections.length === 0 ? (
        <div className="p-6 text-sm text-[#506156] border border-dashed border-[#dce4de] rounded-md text-center">
          Click "Generate Question Paper" or "Insert from Question Bank" to populate sections.
        </div>
      ) : (
        sections.map((sec, sIdx) => (
          <div key={sec.id || sIdx} className="space-y-3 border-t border-[#eef3ef] pt-4 first:border-t-0 first:pt-0">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-display font-semibold text-sm text-[#1f6e43]">
                {sec.label}: {sec.title}
              </h3>
              <span className="text-xs text-[#506156]">{sec.instructions}</span>
            </div>
            {sec.questions.map((q, qIdx) => (
              <div key={q.id || qIdx} className="p-3.5 border border-[#dce4de] rounded-md space-y-2">
                <div className="flex items-center justify-between text-xs text-[#506156]">
                  <span className="font-mono font-semibold text-[#162119]">
                    Q{q.numberLabel} · {q.questionType.toUpperCase()} · {q.difficulty} · {q.bloomLevel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={q.marks}
                      onChange={(e) => updateQuestion(sIdx, qIdx, { marks: Number(e.target.value) })}
                      className="w-12 px-1.5 py-0.5 text-xs border border-[#dce4de] rounded tabular-nums text-right"
                    />
                    <span>marks</span>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={q.questionText}
                  onChange={(e) => updateQuestion(sIdx, qIdx, { questionText: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-sm border border-[#dce4de] rounded"
                />
                {q.internalChoice && (
                  <p className="text-xs italic text-[#506156]">{q.internalChoice}</p>
                )}
                {includeAnswers && (
                  <div className="grid md:grid-cols-2 gap-2 text-xs">
                    <input
                      type="text"
                      value={q.answer}
                      onChange={(e) => updateQuestion(sIdx, qIdx, { answer: e.target.value })}
                      placeholder="Answer key"
                      className="px-2.5 py-1.5 border border-[#dce4de] rounded bg-[#f9fbf9]"
                    />
                    <input
                      type="text"
                      value={q.markingScheme}
                      onChange={(e) => updateQuestion(sIdx, qIdx, { markingScheme: e.target.value })}
                      placeholder="Step marking scheme"
                      className="px-2.5 py-1.5 border border-[#dce4de] rounded bg-[#f9fbf9]"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        ))
      )}
    </div>
  );
}

export function DocumentPrintBody({
  doc,
  includeAnswers,
}: {
  doc: DocumentRecord;
  includeAnswers: boolean;
}) {
  return (
    <div className="space-y-5 text-[#162119]">
      <div className="border-b-2 border-[#1f6e43] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#506156]">
            {DOC_TYPE_LABELS[doc.docType]} · {doc.curriculum} · {doc.academicYear} {doc.term}
          </p>
          <h2 className="font-display text-2xl font-bold mt-1">{doc.title}</h2>
          <p className="text-xs text-[#506156] mt-1">
            {doc.grade} · {doc.subject} · Code {doc.docCode} · Author: {doc.authorName}
          </p>
        </div>
        {(doc.totalMarks || doc.durationMinutes) && (
          <div className="text-right font-mono text-xs tabular-nums">
            {doc.totalMarks ? <div>Max Marks: {doc.totalMarks}</div> : null}
            {doc.durationMinutes ? <div>Duration: {doc.durationMinutes} min</div> : null}
          </div>
        )}
      </div>

      {doc.docType === 'lesson_plan' && (() => {
        const c = doc.content as unknown as LessonPlanContent;
        return (
          <div className="space-y-4 text-sm">
            <div><h3 className="font-semibold text-[#1f6e43]">Learning Outcomes</h3><ul className="list-disc pl-5 mt-1 space-y-0.5">{(c.learningOutcomes ?? []).map((x, i) => <li key={i}>{x}</li>)}</ul></div>
            <div><h3 className="font-semibold text-[#1f6e43]">Previous Knowledge</h3><p className="mt-1">{c.previousKnowledge}</p></div>
            <div><h3 className="font-semibold text-[#1f6e43]">Introduction / Starter Activity</h3><p className="mt-1">{c.starterActivity}</p></div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div><h3 className="font-semibold text-[#1f6e43]">Teacher Activities</h3><p className="mt-1">{c.teacherActivities}</p></div>
              <div><h3 className="font-semibold text-[#1f6e43]">Student Activities</h3><p className="mt-1">{c.studentActivities}</p></div>
            </div>
            <div><h3 className="font-semibold text-[#1f6e43]">Differentiated Instruction</h3><p className="mt-1">{c.differentiatedInstruction}</p></div>
            <div><h3 className="font-semibold text-[#1f6e43]">Formative Assessment</h3><p className="mt-1">{c.formativeAssessment}</p></div>
            <div><h3 className="font-semibold text-[#1f6e43]">Homework / Extension</h3><p className="mt-1">{c.homeworkExtension}</p></div>
          </div>
        );
      })()}

      {doc.docType === 'lesson_notes' && (() => {
        const c = doc.content as unknown as LessonNotesContent;
        return (
          <div className="space-y-4 text-sm">
            <div><h3 className="font-semibold text-[#1f6e43]">Topic Introduction</h3><p className="mt-1">{c.topicIntroduction}</p></div>
            <div><h3 className="font-semibold text-[#1f6e43]">Concept Explanation</h3><p className="mt-1">{c.conceptExplanation}</p></div>
            {(c.derivationsOrEquations) && <div><h3 className="font-semibold text-[#1f6e43]">Formulae & Derivations</h3><p className="font-mono text-xs bg-[#f5f7f5] p-3 rounded mt-1">{c.derivationsOrEquations}</p></div>}
            <div><h3 className="font-semibold text-[#1f6e43]">Summary</h3><p className="mt-1">{c.summary}</p></div>
          </div>
        );
      })()}

      {doc.docType === 'worksheet' && (() => {
        const c = doc.content as unknown as WorksheetContent;
        return (
          <div className="space-y-4 text-sm">
            <p className="text-[#506156] italic">{c.instructions}</p>
            {(c.questions ?? []).map((q) => (
              <div key={q.id} className="space-y-1 border-b border-[#eef3ef] pb-3">
                <div className="flex justify-between gap-4">
                  <p><span className="font-semibold">Q{q.numberLabel}.</span> {q.questionText}</p>
                  <span className="font-mono text-xs shrink-0 tabular-nums">[{q.marks}m]</span>
                </div>
                {includeAnswers && (
                  <div className="text-xs text-[#1f6e43] pl-5">
                    <div><strong>Answer:</strong> {q.answer}</div>
                    <div><strong>Marking Scheme:</strong> {q.markingScheme}</div>
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      })()}

      {doc.docType === 'question_paper' && (() => {
        const c = doc.content as unknown as QuestionPaperContent;
        return (
          <div className="space-y-5 text-sm">
            <ul className="list-disc pl-5 text-xs text-[#506156]">
              {(c.generalInstructions ?? []).map((inst, i) => <li key={i}>{inst}</li>)}
            </ul>
            {(c.sections ?? []).map((sec) => (
              <div key={sec.id} className="space-y-3">
                <h3 className="font-semibold text-[#1f6e43] border-b border-[#dce4de] pb-1">
                  {sec.label}: {sec.title}
                </h3>
                {sec.questions.map((q) => (
                  <div key={q.id} className="space-y-1">
                    <div className="flex justify-between gap-4">
                      <p><span className="font-semibold">Q{q.numberLabel}.</span> {q.questionText}</p>
                      <span className="font-mono text-xs shrink-0 tabular-nums">[{q.marks}m]</span>
                    </div>
                    {q.options?.length ? (
                      <div className="grid sm:grid-cols-2 gap-1 pl-6 text-xs text-[#506156]">
                        {q.options.map((o, i) => <div key={i}>({String.fromCharCode(65 + i)}) {o}</div>)}
                      </div>
                    ) : null}
                    {q.internalChoice && <div className="pl-6 text-xs italic text-[#506156]">{q.internalChoice}</div>}
                    {includeAnswers && (
                      <div className="text-xs text-[#1f6e43] pl-6">
                        <div><strong>Answer:</strong> {q.answer}</div>
                        <div><strong>Marking Scheme:</strong> {q.markingScheme}</div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );
}
