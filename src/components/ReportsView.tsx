import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Download } from 'lucide-react';
import type { DashboardPayload } from './DashboardView.tsx';

interface ReportsViewProps {
  data: DashboardPayload | null;
}

export function ReportsView({ data }: ReportsViewProps) {
  if (!data) {
    return <div className="p-8 text-sm text-[#506156]">Loading institutional analytics…</div>;
  }

  const exportCsv = () => {
    const headers = ['Department', 'Head', 'Total', 'Approved', 'Pending', 'Revision Required', 'Compliance %'];
    const rows = data.departmentBreakdown.map((d) => [
      d.departmentName,
      d.headName,
      d.total,
      d.approved,
      d.pending,
      d.revision,
      d.compliancePct,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'academic-compliance-report.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#162119]">Reports and Analytics</h1>
          <p className="text-sm text-[#506156] mt-0.5">
            Department-wise academic compliance, approval velocity, and curriculum distribution.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#dce4de] bg-white hover:bg-[#f5f7f5] text-sm font-medium rounded-md cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Download CSV</span>
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#dce4de] rounded-lg p-5">
          <h2 className="font-display text-base font-semibold text-[#162119] mb-4">
            Compliance Percentage by Department
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.departmentBreakdown} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6ece7" />
                <XAxis dataKey="departmentName" tick={{ fill: '#506156', fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fill: '#506156', fontSize: 12 }} unit="%" />
                <Tooltip contentStyle={{ borderRadius: '6px', border: '1px solid #dce4de', fontSize: '12px' }} />
                <Bar dataKey="compliancePct" name="Compliance %" fill="#1f6e43" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#dce4de] rounded-lg p-5">
          <h2 className="font-display text-base font-semibold text-[#162119] mb-4">
            Documents by Curriculum
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.curriculumBreakdown} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6ece7" />
                <XAxis dataKey="curriculum" tick={{ fill: '#506156', fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#506156', fontSize: 12 }} />
                <Tooltip contentStyle={{ borderRadius: '6px', border: '1px solid #dce4de', fontSize: '12px' }} />
                <Bar dataKey="count" name="Documents" fill="#ea7d24" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#dce4de] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#dce4de]">
          <h2 className="font-display text-base font-semibold text-[#162119]">
            Departmental Summary Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#f7faf7] border-b border-[#dce4de] text-xs text-[#506156]">
              <tr>
                <th className="text-left font-medium px-5 py-3">Department</th>
                <th className="text-left font-medium px-3 py-3">Head of Department</th>
                <th className="text-right font-medium px-3 py-3">Total</th>
                <th className="text-right font-medium px-3 py-3">Approved</th>
                <th className="text-right font-medium px-3 py-3">Pending</th>
                <th className="text-right font-medium px-3 py-3">Revision</th>
                <th className="text-right font-medium px-5 py-3">Compliance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef3ef]">
              {data.departmentBreakdown.map((d) => (
                <tr key={d.departmentId} className="hover:bg-[#f9fbf9]">
                  <td className="px-5 py-3 font-medium text-[#162119]">{d.departmentName}</td>
                  <td className="px-3 py-3 text-[#506156]">{d.headName}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">{d.total}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#1f6e43]">{d.approved}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#c85c12]">{d.pending}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#b91c1c]">{d.revision}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold">{d.compliancePct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
