import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import { ROLE_LABELS } from '../shared/academicLogic.ts';
import type { DepartmentRecord, UserProfile, UserRole } from '../shared/types.ts';

interface UsersViewProps {
  departments: DepartmentRecord[];
  currentUserRole: UserRole;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const ROLES: UserRole[] = ['teacher', 'hod', 'academic_director', 'principal', 'admin'];

export function UsersView({ departments, currentUserRole, onNotify }: UsersViewProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ users: UserProfile[] }>('/api/users');
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateUser = async (id: number, patch: Partial<UserProfile>) => {
    try {
      await apiRequest(`/api/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      onNotify('User permissions updated.', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update user.', 'error');
    }
  };

  const canEdit = currentUserRole === 'admin';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#162119]">User Management</h1>
        <p className="text-sm text-[#506156] mt-0.5">
          Manage faculty accounts, department assignments, and role-based access control.
        </p>
      </div>

      {error ? (
        <div className="bg-white border border-[#f1cfb3] rounded-lg p-6 text-sm text-[#9a3f07]">{error}</div>
      ) : (
        <div className="bg-white border border-[#dce4de] rounded-lg overflow-hidden">
          {loading ? (
            <div className="p-8 text-sm text-[#506156]">Loading faculty directory…</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#f7faf7] border-b border-[#dce4de] text-xs text-[#506156]">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Faculty Member</th>
                    <th className="text-left font-medium px-3 py-3">Role</th>
                    <th className="text-left font-medium px-3 py-3">Department</th>
                    <th className="text-left font-medium px-3 py-3">Designation</th>
                    <th className="text-right font-medium px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef3ef]">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#f9fbf9]">
                      <td className="px-5 py-3">
                        <div className="font-medium text-[#162119]">{u.name}</div>
                        <div className="text-xs text-[#506156]">{u.email}</div>
                      </td>
                      <td className="px-3 py-3">
                        {canEdit ? (
                          <select
                            value={u.role}
                            onChange={(e) => updateUser(u.id, { role: e.target.value as UserRole })}
                            className="px-2 py-1 text-xs border border-[#dce4de] rounded bg-white"
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-[#162119]">{ROLE_LABELS[u.role]}</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {canEdit ? (
                          <select
                            value={u.departmentId ?? ''}
                            onChange={(e) =>
                              updateUser(u.id, { departmentId: e.target.value ? Number(e.target.value) : null })
                            }
                            className="px-2 py-1 text-xs border border-[#dce4de] rounded bg-white"
                          >
                            <option value="">All Departments</option>
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>{d.name}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-[#506156]">{u.departmentName ?? 'Institutional'}</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-[#506156]">{u.designation}</td>
                      <td className="px-5 py-3 text-right">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => updateUser(u.id, { active: !u.active })}
                            className={`text-xs font-medium cursor-pointer ${
                              u.active ? 'text-[#1f6e43]' : 'text-[#b91c1c]'
                            }`}
                          >
                            {u.active ? 'Active' : 'Inactive'}
                          </button>
                        ) : (
                          <span className="text-xs text-[#1f6e43]">{u.active ? 'Active' : 'Inactive'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
