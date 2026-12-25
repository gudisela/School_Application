import { useState } from 'react';
import { Save } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { DOC_TYPE_LABELS } from '../shared/academicLogic.ts';
import type { DocType, SystemSettingsRecord, UserRole, WorkflowConfig } from '../shared/types.ts';

interface SettingsViewProps {
  settings: SystemSettingsRecord;
  activeRole: UserRole;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const DOC_TYPES: DocType[] = ['lesson_plan', 'lesson_notes', 'worksheet', 'question_paper'];

export function SettingsView({ settings, activeRole, onRefresh, onNotify }: SettingsViewProps) {
  const [schoolName, setSchoolName] = useState(settings.schoolName);
  const [academicMotto, setAcademicMotto] = useState(settings.academicMotto);
  const [defaultCurriculum, setDefaultCurriculum] = useState(settings.defaultCurriculum);
  const [defaultLanguage, setDefaultLanguage] = useState(settings.defaultLanguage);
  const [defaultModel, setDefaultModel] = useState(settings.defaultModel);
  const [aiGuidelines, setAiGuidelines] = useState(settings.aiGuidelines);
  const [workflowConfig, setWorkflowConfig] = useState<WorkflowConfig>(settings.workflowConfig);
  const [saving, setSaving] = useState(false);

  const canEdit = activeRole === 'admin' || activeRole === 'principal';

  const toggleStage = (dt: DocType, key: 'requireHod' | 'requireDirector' | 'requirePrincipal') => {
    setWorkflowConfig((prev) => ({
      ...prev,
      [dt]: { ...prev[dt], [key]: !prev[dt][key] },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          schoolName,
          academicMotto,
          defaultCurriculum,
          defaultLanguage,
          defaultModel,
          aiGuidelines,
          workflowConfig,
        }),
      });
      onNotify('Institutional settings saved.', 'success');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#162119]">Settings</h1>
          <p className="text-sm text-[#506156] mt-0.5">
            Institutional profile, British English authoring rules, AI model selection, and approval workflow policy.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1f6e43] hover:bg-[#175734] text-white text-sm font-medium rounded-md disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving…' : 'Save Settings'}</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-[#dce4de] rounded-lg p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[#162119]">School Profile & AI Defaults</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#506156]">School Name</span>
            <input disabled={!canEdit} value={schoolName} onChange={(e) => setSchoolName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#506156]">Academic Motto</span>
            <input disabled={!canEdit} value={academicMotto} onChange={(e) => setAcademicMotto(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#506156]">Default Curriculum</span>
            <select disabled={!canEdit} value={defaultCurriculum} onChange={(e) => setDefaultCurriculum(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md bg-white">
              <option value="CBSE">CBSE</option>
              <option value="ICSE">ICSE</option>
              <option value="IGCSE">Cambridge IGCSE</option>
              <option value="CAMBRIDGE_LS">Cambridge Lower Secondary</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#506156]">Language Variant</span>
            <select disabled={!canEdit} value={defaultLanguage} onChange={(e) => setDefaultLanguage(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md bg-white">
              <option value="en-GB">British English (Default)</option>
              <option value="en-US">American English</option>
            </select>
          </label>
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-xs font-medium text-[#506156]">Content Generation Model</span>
            <select disabled={!canEdit} value={defaultModel} onChange={(e) => setDefaultModel(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md bg-white">
              <option value="gemini-helium">Balanced Academic Engine (Recommended)</option>
              <option value="gemini-3.5-flash-lite">Fast Drafting Engine</option>
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#506156]">Global AI Academic Standardisation Guidelines</span>
          <textarea
            disabled={!canEdit}
            rows={4}
            value={aiGuidelines}
            onChange={(e) => setAiGuidelines(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#dce4de] rounded-md"
          />
        </label>
      </div>

      <div className="bg-white border border-[#dce4de] rounded-lg p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[#162119]">Configurable Approval Workflow Matrix</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[#dce4de] text-xs text-[#506156]">
              <tr>
                <th className="text-left font-medium py-2.5">Document Type</th>
                <th className="text-center font-medium py-2.5">HOD Review</th>
                <th className="text-center font-medium py-2.5">Academic Director</th>
                <th className="text-center font-medium py-2.5">Principal Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef3ef]">
              {DOC_TYPES.map((dt) => (
                <tr key={dt}>
                  <td className="py-3 font-medium text-[#162119]">{DOC_TYPE_LABELS[dt]}</td>
                  {(['requireHod', 'requireDirector', 'requirePrincipal'] as const).map((field) => (
                    <td key={field} className="py-3 text-center">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={workflowConfig[dt]?.[field] ?? false}
                        onChange={() => toggleStage(dt, field)}
                        className="accent-[#1f6e43] w-4 h-4 cursor-pointer"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
