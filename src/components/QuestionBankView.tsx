import { useEffect, useState } from 'react';
import { FileUp, Plus, Search, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { parseCsvQuestions } from '../shared/academicLogic.ts';
import type { BloomLevel, CurriculumRecord, QuestionBankItem, QuestionType, SubjectRecord } from '../shared/types.ts';

interface QuestionBankViewProps {
  curricula: CurriculumRecord[];
  subjects: SubjectRecord[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const BLOOMS: BloomLevel[] = ['Remember', 'Understand', 'Apply', 'Analyse', 'Evaluate', 'Create'];

export function QuestionBankView({ curricula, subjects, onNotify }: QuestionBankViewProps) {
  const [questions, setQuestions] = useState<QuestionBankItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [curriculumFilter, setCurriculumFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');

  const [showAdd, setShowAdd] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);

  const [form, setForm] = useState({
    curriculum: curricula[0]?.code ?? 'CBSE',
    grade: 'Grade 10',
    subject: subjects[0]?.name ?? 'Physics',
    chapter: '',
    topic: '',
    questionType: 'sa' as QuestionType,
    questionText: '',
    marks: 2,
    difficulty: 'medium' as 'easy' | 'medium' | 'difficult',
    bloomLevel: 'Understand' as BloomLevel,
    answer: '',
    markingScheme: '',
    sourceReference: 'School Question Bank',
  });

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (curriculumFilter !== 'all') qs.set('curriculum', curriculumFilter);
      if (subjectFilter !== 'all') qs.set('subject', subjectFilter);
      if (difficultyFilter !== 'all') qs.set('difficulty', difficultyFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest<{ questions: QuestionBankItem[] }>(`/api/question-bank?${qs.toString()}`);
      setQuestions(res.questions);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load Question Bank.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [curriculumFilter, subjectFilter, difficultyFilter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.questionText.trim()) {
      onNotify('Enter the question text.', 'error');
      return;
    }
    try {
      await apiRequest('/api/question-bank', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      onNotify('Question added to the central bank.', 'success');
      setShowAdd(false);
      setForm((p) => ({ ...p, questionText: '', answer: '', markingScheme: '' }));
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save question.', 'error');
    }
  };

  const handleCsvImport = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseCsvQuestions(text, {
        curriculum: form.curriculum,
        grade: form.grade,
        subject: form.subject,
      });
      if (!parsed.length) {
        onNotify('No valid CSV rows found. Include a question_text header.', 'error');
        return;
      }
      const res = await apiRequest<{ count: number }>('/api/question-bank/bulk', {
        method: 'POST',
        body: JSON.stringify({ questions: parsed }),
      });
      onNotify(`Imported ${res.count} question(s) from CSV.`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CSV import failed.', 'error');
    }
  };

  const handleOcrUpload = async (file: File) => {
    setOcrBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i += 1) binary += String.fromCharCode(bytes[i]);
      const base64Data = btoa(binary);

      const extracted = await apiRequest<{ questions: Array<Record<string, unknown>> }>('/api/ai/ocr-extract', {
        method: 'POST',
        body: JSON.stringify({
          base64Data,
          mimeType: file.type,
          curriculum: form.curriculum,
          grade: form.grade,
          subject: form.subject,
        }),
      });
      if (!extracted.questions?.length) {
        onNotify('No questions could be extracted from the uploaded file.', 'error');
        return;
      }
      const imported = await apiRequest<{ count: number }>('/api/question-bank/bulk', {
        method: 'POST',
        body: JSON.stringify({
          questions: extracted.questions.map((q) => ({
            ...q,
            curriculum: form.curriculum,
            grade: form.grade,
            subject: form.subject,
            sourceReference: `OCR: ${file.name}`,
          })),
        }),
      });
      onNotify(`Extracted and saved ${imported.count} question(s) via OCR.`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'OCR extraction failed.', 'error');
    } finally {
      setOcrBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/question-bank/${id}`, { method: 'DELETE' });
      onNotify('Question removed.', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete question.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#162119]">Question Bank</h1>
          <p className="text-sm text-[#506156] mt-0.5">
            Central repository tagged by curriculum, Bloom’s Taxonomy, difficulty, marks, and marking scheme.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-sm border border-[#dce4de] bg-white hover:bg-[#f5f7f5] rounded-md cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Import CSV</span>
            <input type="file" accept=".csv" className="hidden" onChange={(e) => e.target.files?.[0] && handleCsvImport(e.target.files[0])} />
          </label>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-sm border border-[#f1cfb3] bg-[#fdf0e6] text-[#9a3f07] hover:bg-[#fae4d3] rounded-md cursor-pointer">
            <FileUp className="w-4 h-4" />
            <span>{ocrBusy ? 'Extracting…' : 'OCR PDF / Image'}</span>
            <input
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              className="hidden"
              disabled={ocrBusy}
              onChange={(e) => e.target.files?.[0] && handleOcrUpload(e.target.files[0])}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1f6e43] hover:bg-[#175734] text-white text-sm font-medium rounded-md cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Question</span>
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="bg-white border border-[#dce4de] rounded-lg p-5 space-y-3">
          <div className="grid sm:grid-cols-4 gap-3">
            <select value={form.curriculum} onChange={(e) => setForm({ ...form, curriculum: e.target.value })} className="px-2.5 py-2 text-sm border border-[#dce4de] rounded-md bg-white">
              {curricula.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
            <select value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="px-2.5 py-2 text-sm border border-[#dce4de] rounded-md bg-white">
              {subjects.map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}
            </select>
            <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as any })} className="px-2.5 py-2 text-sm border border-[#dce4de] rounded-md bg-white">
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="difficult">Difficult</option>
            </select>
            <select value={form.bloomLevel} onChange={(e) => setForm({ ...form, bloomLevel: e.target.value as BloomLevel })} className="px-2.5 py-2 text-sm border border-[#dce4de] rounded-md bg-white">
              {BLOOMS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <input type="text" placeholder="Chapter" value={form.chapter} onChange={(e) => setForm({ ...form, chapter: e.target.value })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
            <input type="text" placeholder="Topic" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
            <input type="number" min={1} max={20} placeholder="Marks" value={form.marks} onChange={(e) => setForm({ ...form, marks: Number(e.target.value) })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md tabular-nums" />
          </div>
          <textarea rows={2} required placeholder="Question prompt…" value={form.questionText} onChange={(e) => setForm({ ...form, questionText: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
          <div className="grid sm:grid-cols-2 gap-3">
            <input type="text" placeholder="Answer key" value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
            <input type="text" placeholder="Marking scheme" value={form.markingScheme} onChange={(e) => setForm({ ...form, markingScheme: e.target.value })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-1.5 text-sm border border-[#dce4de] rounded-md cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-1.5 text-sm bg-[#1f6e43] text-white font-medium rounded-md cursor-pointer">Save Question</button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-[#506156] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search questions or chapters…"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md"
          />
        </div>
        <select value={curriculumFilter} onChange={(e) => setCurriculumFilter(e.target.value)} className="px-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md">
          <option value="all">All Curricula</option>
          {curricula.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
        </select>
        <select value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} className="px-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md">
          <option value="all">All Subjects</option>
          {subjects.map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}
        </select>
        <select value={difficultyFilter} onChange={(e) => setDifficultyFilter(e.target.value)} className="px-3 py-2 text-sm bg-white border border-[#dce4de] rounded-md">
          <option value="all">All Levels</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="difficult">Difficult</option>
        </select>
      </div>

      <div className="bg-white border border-[#dce4de] rounded-lg divide-y divide-[#eef3ef]">
        {loading ? (
          <div className="p-8 text-sm text-[#506156]">Loading question bank…</div>
        ) : questions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#506156]">No questions match your filter.</div>
        ) : (
          questions.map((q) => (
            <div key={q.id} className="p-5 hover:bg-[#f9fbf9] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#506156]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-[#162119]">{q.questionCode}</span>
                  <span>·</span>
                  <span>{q.curriculum}</span>
                  <span>·</span>
                  <span>{q.grade}</span>
                  <span>·</span>
                  <span>{q.subject}</span>
                  <span>·</span>
                  <span>{q.questionType.toUpperCase()}</span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">{q.marks}m</span>
                  <span>·</span>
                  <span className="capitalize">{q.difficulty}</span>
                  <span>·</span>
                  <span>{q.bloomLevel}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(q.id)}
                  aria-label={`Delete ${q.questionCode}`}
                  className="text-[#506156] hover:text-[#b91c1c] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-sm font-medium text-[#162119]">{q.questionText}</p>
              {q.answer && (
                <p className="text-xs text-[#1f6e43]">
                  <strong>Key:</strong> {q.answer} {q.markingScheme ? `· ${q.markingScheme}` : ''}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
