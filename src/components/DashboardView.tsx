import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { ArrowRight, Calendar, Plus } from 'lucide-react';
import { DOC_TYPE_LABELS, ROLE_LABELS } from '../shared/academicLogic.ts';
import type { DocType, UserRole } from '../shared/types.ts';
import { StatusText } from './StatusBadge.tsx';

export interface DashboardPayload {
  role: UserRole;
  totals: {
    totalDocuments: number;
    lessonPlans: number;
    lessonNotes: number;
    worksheets: number;
    questionPapers: number;
    questionBankItems: number;
    finalisedCount: number;
    pendingReviewCount: number;
    revisionRequiredCount: number;
    awaitingRoleActionCount: number;
  };
  departmentBreakdown: Array<{
    departmentId: number;
    departmentName: string;
    code: string;
    headName: string;
    total: number;
    approved: number;
    pending: number;
    revision: number;
    compliancePct: number;
  }>;
  curriculumBreakdown: Array<{ curriculum: string; count: number }>;
  awaitingAction: Array<{
    id: number;
    docCode: string;
    title: string;
    docType: DocType;
    subject: string;
    grade: string;
    status: string;
    authorName: string;
    departmentName?: string | null;
  }>;
  recentActivity: Array<{
    id: number;
    documentId: number;
    actorName: string;
    actorRole: string;
    action: string;
    toStatus: string | null;
    comments: string;
    createdAt: string;
  }>;
  deadlines: Array<{
    id: number;
    docCode: string;
    title: string;
    docType: DocType;
    subject: string;
    grade: string;
    status: string;
    dueDate: string | null;
  }>;
}

interface DashboardViewProps {
  data: DashboardPayload | null;
  loading: boolean;
  userName: string;
  activeRole: UserRole;
  onNavigate: (view: string, docId?: number) => void;
}

const PIE_COLORS = ['#1f6e43', '#4ca36d', '#ea7d24', '#c85c12'];

export function DashboardView({ data, loading, userName, activeRole, onNavigate }: DashboardViewProps) {
  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 bg-[#e6ece7] rounded w-64" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-[#dce4de] rounded-lg" />
          ))}
        </div>
        <div className="h-72 bg-white border border-[#dce4de] rounded-lg" />
      </div>
    );
  }

  const typeChartData = [
    { name: 'Lesson Plans', value: data.totals.lessonPlans },
    { name: 'Lesson Notes', value: data.totals.lessonNotes },
    { name: 'Worksheets', value: data.totals.worksheets },
    { name: 'Question Papers', value: data.totals.questionPapers },
  ];

  const kpis =
    activeRole === 'teacher'
      ? [
          { label: 'Total Resources', value: data.totals.totalDocuments, note: `${data.totals.finalisedCount} finalised` },
          { label: 'Lesson Plans', value: data.totals.lessonPlans, note: `${data.totals.lessonNotes} lesson notes` },
          { label: 'Worksheets & Papers', value: data.totals.worksheets + data.totals.questionPapers, note: `${data.totals.questionBankItems} bank items` },
          { label: 'Revision Requested', value: data.totals.revisionRequiredCount, note: 'Feedback awaiting edits', highlight: data.totals.revisionRequiredCount > 0 },
        ]
      : [
          { label: 'Total Submissions', value: data.totals.totalDocuments, note: `${data.totals.finalisedCount} finalised` },
          { label: 'Awaiting Review', value: data.totals.awaitingRoleActionCount, note: `Assigned to ${ROLE_LABELS[activeRole]}`, highlight: data.totals.awaitingRoleActionCount > 0 },
          { label: 'Pending HOD Queue', value: data.totals.pendingReviewCount, note: `${data.totals.revisionRequiredCount} need revision` },
          { label: 'Question Bank', value: data.totals.questionBankItems, note: 'Standardised items' },
        ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#506156]">
            {ROLE_LABELS[activeRole]} Workspace · Academic Year 2026-27
          </p>
          <h1 className="font-display text-2xl font-bold text-[#162119] mt-0.5">
            Welcome back, {userName.split(' ')[0]}
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('lesson_plans')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1f6e43] hover:bg-[#175734] text-white text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Lesson Plan</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reviews')}
            className="px-3.5 py-2 border border-[#dce4de] bg-white hover:bg-[#f5f7f5] text-[#162119] text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review Queue
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="bg-white border border-[#dce4de] rounded-lg p-5">
            <div className="text-xs font-medium text-[#506156]">{k.label}</div>
            <div
              className={`font-mono text-3xl font-semibold tabular-nums mt-2 ${
                k.highlight ? 'text-[#c85c12]' : 'text-[#162119]'
              }`}
            >
              {k.value}
            </div>
            <div className="text-xs text-[#506156] mt-1.5">{k.note}</div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#dce4de] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#162119]">
                Department-wise Documentation Status
              </h2>
              <p className="text-xs text-[#506156] mt-0.5">
                Approved, awaiting review, and revision-required counts across departments
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-[#1f6e43] hover:underline whitespace-nowrap cursor-pointer"
            >
              Full reports
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.departmentBreakdown} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6ece7" />
                <XAxis dataKey="departmentName" tick={{ fill: '#506156', fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#506156', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '6px',
                    border: '1px solid #dce4de',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="approved" name="Approved / Finalised" fill="#1f6e43" radius={[3, 3, 0, 0]} />
                <Bar dataKey="pending" name="Pending Review" fill="#ea7d24" radius={[3, 3, 0, 0]} />
                <Bar dataKey="revision" name="Revision Required" fill="#c2410c" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#dce4de] rounded-lg p-5 flex flex-col">
          <h2 className="font-display text-base font-semibold text-[#162119]">
            Resource Distribution
          </h2>
          <p className="text-xs text-[#506156] mt-0.5 mb-3">
            Share across authoring studios
          </p>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={typeChartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={42}
                  outerRadius={68}
                  paddingAngle={2}
                >
                  {typeChartData.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '6px', border: '1px solid #dce4de', fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-2 text-xs">
            {typeChartData.map((item, idx) => (
              <div key={item.name} className="flex items-center justify-between text-[#506156]">
                <span className="truncate flex items-center gap-1.5">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {item.name}
                </span>
                <span className="font-mono font-medium text-[#162119] tabular-nums">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Action Queue + Upcoming Deadlines */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#dce4de] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#dce4de] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#162119]">
              Items Awaiting Attention
            </h2>
            <span className="text-xs font-mono text-[#506156] tabular-nums">
              {data.awaitingAction.length} shown
            </span>
          </div>
          {data.awaitingAction.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#506156]">
              No pending actions for your current role. Explore the Resource Library or create a new academic document.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#f7faf7] border-b border-[#dce4de] text-xs text-[#506156]">
                  <tr>
                    <th className="text-left font-medium px-5 py-2.5">Document</th>
                    <th className="text-left font-medium px-3 py-2.5">Type</th>
                    <th className="text-left font-medium px-3 py-2.5">Status</th>
                    <th className="text-right font-medium px-5 py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef3ef]">
                  {data.awaitingAction.map((doc) => (
                    <tr key={doc.id} className="hover:bg-[#f9fbf9]">
                      <td className="px-5 py-3">
                        <div className="font-medium text-[#162119]">{doc.title}</div>
                        <div className="text-xs text-[#506156] mt-0.5">
                          <span className="font-mono">{doc.docCode}</span> · {doc.grade} · {doc.subject} · {doc.authorName}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-[#506156] whitespace-nowrap">
                        {DOC_TYPE_LABELS[doc.docType]}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <StatusText status={doc.status as any} />
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onNavigate('reviews', doc.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1f6e43] hover:underline cursor-pointer"
                        >
                          Open <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-[#dce4de] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#dce4de] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#c85c12]" />
            <h2 className="font-display text-base font-semibold text-[#162119]">
              Upcoming Deadlines
            </h2>
          </div>
          {data.deadlines.length === 0 ? (
            <div className="p-6 text-sm text-[#506156]">All scheduled items are finalised.</div>
          ) : (
            <ul className="divide-y divide-[#eef3ef]">
              {data.deadlines.map((d) => (
                <li key={d.id} className="px-5 py-3 hover:bg-[#f9fbf9]">
                  <button
                    type="button"
                    onClick={() => onNavigate(d.docType === 'lesson_plan' ? 'lesson_plans' : d.docType === 'lesson_notes' ? 'lesson_notes' : d.docType === 'worksheet' ? 'worksheets' : 'question_papers', d.id)}
                    className="w-full text-left cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#162119] truncate">{d.title}</span>
                      <span className="font-mono text-xs text-[#c85c12] tabular-nums shrink-0">{d.dueDate}</span>
                    </div>
                    <div className="text-xs text-[#506156] mt-0.5">
                      {DOC_TYPE_LABELS[d.docType]} · {d.grade} · {d.subject}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Recent Audit Activity */}
      <div className="bg-white border border-[#dce4de] rounded-lg p-5">
        <h2 className="font-display text-base font-semibold text-[#162119] mb-3">
          Recent Workflow Activity
        </h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.recentActivity.slice(0, 6).map((log) => (
            <div key={log.id} className="p-3 border border-[#eef3ef] rounded-md bg-[#f9fbf9]">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#162119]">{log.actorName}</span>
                <span className="text-[#506156] capitalize">{log.action.replace(/_/g, ' ')}</span>
              </div>
              <p className="text-xs text-[#506156] mt-1 line-clamp-2">{log.comments || 'Status transition recorded.'}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
