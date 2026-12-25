import { useState } from 'react';
import { Plus, Save } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { DOC_TYPE_LABELS } from '../shared/academicLogic.ts';
import type {
  AcademicYearRecord,
  CurriculumRecord,
  DepartmentRecord,
  DocumentTemplateRecord,
  SubjectRecord,
  UserRole,
} from '../shared/types.ts';

interface CurriculumTemplatesViewProps {
  curricula: CurriculumRecord[];
  subjects: SubjectRecord[];
  departments: DepartmentRecord[];
  academicYears: AcademicYearRecord[];
  templates: DocumentTemplateRecord[];
  activeRole: UserRole;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function CurriculumTemplatesView({
  curricula,
  subjects,
  departments,
  academicYears,
  templates,
  activeRole,
  onRefresh,
  onNotify,
}: CurriculumTemplatesViewProps) {
  const [tab, setTab] = useState<'templates' | 'curricula' | 'subjects' | 'years'>('templates');
  const [editingTplId, setEditingTplId] = useState<number | null>(null);
  const [tplGuidelines, setTplGuidelines] = useState('');
  const [newCurr, setNewCurr] = useState({ code: '', name: '', country: 'International', description: '', guidelines: '' });
  const [newSubj, setNewSubj] = useState({ name: '', code: '', departmentId: String(departments[0]?.id ?? ''), curriculumId: String(curricula[0]?.id ?? ''), syllabusSummary: '' });

  const canManage = ['admin', 'academic_director', 'hod'].includes(activeRole);

  const saveTemplate = async (id: number) => {
    try {
      await apiRequest(`/api/templates/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ guidelines: tplGuidelines }),
      });
      onNotify('Template guidelines updated for the AI engine.', 'success');
      setEditingTplId(null);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update template.', 'error');
    }
  };

  const addCurriculum = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/curricula', { method: 'POST', body: JSON.stringify(newCurr) });
      onNotify('Curriculum framework added.', 'success');
      setNewCurr({ code: '', name: '', country: 'International', description: '', guidelines: '' });
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add curriculum.', 'error');
    }
  };

  const addSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/subjects', {
        method: 'POST',
        body: JSON.stringify({
          ...newSubj,
          departmentId: Number(newSubj.departmentId) || null,
          curriculumId: Number(newSubj.curriculumId) || null,
        }),
      });
      onNotify('Subject created.', 'success');
      setNewSubj({ name: '', code: '', departmentId: String(departments[0]?.id ?? ''), curriculumId: String(curricula[0]?.id ?? ''), syllabusSummary: '' });
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add subject.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#162119]">Curriculum and Templates</h1>
        <p className="text-sm text-[#506156] mt-0.5">
          Institutional guidelines, syllabi, and document templates automatically applied during AI generation.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#e6ece7] rounded-lg w-fit">
        {[
          { id: 'templates', label: 'Document Templates' },
          { id: 'curricula', label: 'Curricula' },
          { id: 'subjects', label: 'Subjects' },
          { id: 'years', label: 'Academic Years' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === t.id ? 'bg-white text-[#162119] shadow-sm' : 'text-[#506156]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'templates' && (
        <div className="grid md:grid-cols-2 gap-4">
          {templates.map((tpl) => (
            <div key={tpl.id} className="bg-white border border-[#dce4de] rounded-lg p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-[#506156]">{DOC_TYPE_LABELS[tpl.docType]} · Updated by {tpl.updatedBy}</div>
                  <h2 className="font-display font-semibold text-base text-[#162119] mt-0.5">{tpl.name}</h2>
                </div>
                {canManage && editingTplId !== tpl.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTplId(tpl.id);
                      setTplGuidelines(tpl.guidelines);
                    }}
                    className="text-xs font-medium text-[#1f6e43] hover:underline cursor-pointer"
                  >
                    Edit rules
                  </button>
                )}
              </div>
              <p className="text-sm text-[#506156]">{tpl.description}</p>
              {editingTplId === tpl.id ? (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={tplGuidelines}
                    onChange={(e) => setTplGuidelines(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#dce4de] rounded-md"
                  />
                  <div className="flex gap-2 justify-end">
                    <button type="button" onClick={() => setEditingTplId(null)} className="px-3 py-1 text-xs border border-[#dce4de] rounded cursor-pointer">Cancel</button>
                    <button type="button" onClick={() => saveTemplate(tpl.id)} className="inline-flex items-center gap-1 px-3 py-1 text-xs bg-[#1f6e43] text-white rounded cursor-pointer">
                      <Save className="w-3 h-3" /> Save
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#162119] bg-[#f7faf7] p-3 rounded border border-[#eef3ef]">
                  <strong>AI Template Guidelines:</strong> {tpl.guidelines}
                </p>
              )}
              <div className="text-xs text-[#506156]">
                Sections: {(tpl.sectionsJson ?? []).join(' · ')}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'curricula' && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            {curricula.map((c) => (
              <div key={c.id} className="bg-white border border-[#dce4de] rounded-lg p-5 space-y-2">
                <div className="flex items-center justify-between text-xs text-[#506156]">
                  <span className="font-mono font-semibold text-[#1f6e43]">{c.code}</span>
                  <span>{c.country}</span>
                </div>
                <h2 className="font-display font-semibold text-base text-[#162119]">{c.name}</h2>
                <p className="text-sm text-[#506156]">{c.description}</p>
                {c.guidelines && <p className="text-xs text-[#162119] bg-[#f7faf7] p-2.5 rounded">{c.guidelines}</p>}
              </div>
            ))}
          </div>
          {canManage && (
            <form onSubmit={addCurriculum} className="bg-white border border-[#dce4de] rounded-lg p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#162119]">Add Curriculum Framework</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <input required placeholder="Code (e.g. IB_MYP)" value={newCurr.code} onChange={(e) => setNewCurr({ ...newCurr, code: e.target.value })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
                <input required placeholder="Framework Name" value={newCurr.name} onChange={(e) => setNewCurr({ ...newCurr, name: e.target.value })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
                <input placeholder="Region / Country" value={newCurr.country} onChange={(e) => setNewCurr({ ...newCurr, country: e.target.value })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
              </div>
              <textarea rows={2} placeholder="AI alignment guidelines for this curriculum…" value={newCurr.guidelines} onChange={(e) => setNewCurr({ ...newCurr, guidelines: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
              <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1f6e43] text-white text-sm font-medium rounded-md cursor-pointer">
                <Plus className="w-4 h-4" /> Add Curriculum
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'subjects' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#dce4de] rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-[#f7faf7] border-b border-[#dce4de] text-xs text-[#506156]">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Subject</th>
                  <th className="text-left font-medium px-3 py-3">Code</th>
                  <th className="text-left font-medium px-3 py-3">Grades</th>
                  <th className="text-left font-medium px-5 py-3">Syllabus Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef3ef]">
                {subjects.map((s) => (
                  <tr key={s.id}>
                    <td className="px-5 py-3 font-medium text-[#162119]">{s.name}</td>
                    <td className="px-3 py-3 font-mono text-xs text-[#506156]">{s.code}</td>
                    <td className="px-3 py-3 text-xs text-[#506156]">{(s.grades ?? []).join(', ')}</td>
                    <td className="px-5 py-3 text-xs text-[#506156]">{s.syllabusSummary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canManage && (
            <form onSubmit={addSubject} className="bg-white border border-[#dce4de] rounded-lg p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#162119]">Add Subject</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <input required placeholder="Subject Name" value={newSubj.name} onChange={(e) => setNewSubj({ ...newSubj, name: e.target.value })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
                <input required placeholder="Code (e.g. ECON)" value={newSubj.code} onChange={(e) => setNewSubj({ ...newSubj, code: e.target.value })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
                <select value={String(newSubj.departmentId)} onChange={(e) => setNewSubj({ ...newSubj, departmentId: e.target.value })} className="px-3 py-2 text-sm border border-[#dce4de] rounded-md bg-white">
                  {departments.map((d) => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
                </select>
              </div>
              <input placeholder="Syllabus summary" value={newSubj.syllabusSummary} onChange={(e) => setNewSubj({ ...newSubj, syllabusSummary: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
              <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1f6e43] text-white text-sm font-medium rounded-md cursor-pointer">
                <Plus className="w-4 h-4" /> Add Subject
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'years' && (
        <div className="grid md:grid-cols-2 gap-4">
          {academicYears.map((y) => (
            <div key={y.id} className="bg-white border border-[#dce4de] rounded-lg p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-base text-[#162119]">Academic Year {y.label}</h2>
                {y.isCurrent && <span className="text-xs font-medium text-[#1f6e43]">Current</span>}
              </div>
              <p className="text-xs font-mono text-[#506156] tabular-nums">{y.startDate} → {y.endDate}</p>
              <ul className="pt-2 space-y-1 text-xs text-[#506156]">
                {(y.terms ?? []).map((t) => (
                  <li key={t.name} className="flex justify-between">
                    <span>{t.name}</span>
                    <span className="font-mono tabular-nums">{t.startDate} — {t.endDate}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
