import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  CheckSquare,
  ClipboardList,
  Database,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { auth, logOut, signInWithGoogle } from './lib/firebase.ts';
import { apiRequest, setPreviewRole } from './lib/api.ts';
import { DEFAULT_WORKFLOW_CONFIG, ROLE_LABELS } from './shared/academicLogic.ts';
import type {
  AcademicYearRecord,
  CurriculumRecord,
  DepartmentRecord,
  DocumentTemplateRecord,
  SubjectRecord,
  SystemSettingsRecord,
  UserProfile,
  UserRole,
} from './shared/types.ts';
import { SignInScreen } from './components/SignInScreen.tsx';
import { DashboardView, type DashboardPayload } from './components/DashboardView.tsx';
import { DocumentStudio } from './components/DocumentStudio.tsx';
import { QuestionBankView } from './components/QuestionBankView.tsx';
import { ReviewQueueView } from './components/ReviewQueueView.tsx';
import { LibraryView } from './components/LibraryView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { CurriculumTemplatesView } from './components/CurriculumTemplatesView.tsx';
import { UsersView } from './components/UsersView.tsx';
import { SettingsView } from './components/SettingsView.tsx';

type NavKey =
  | 'dashboard'
  | 'lesson_plans'
  | 'lesson_notes'
  | 'worksheets'
  | 'question_papers'
  | 'question_bank'
  | 'library'
  | 'reviews'
  | 'reports'
  | 'curriculum'
  | 'users'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavKey; label: string; icon: React.ElementType }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'lesson_plans', label: 'Lesson Plans', icon: BookOpen },
  { id: 'lesson_notes', label: 'Lesson Notes', icon: FileText },
  { id: 'worksheets', label: 'Worksheets', icon: ClipboardList },
  { id: 'question_papers', label: 'Question Papers', icon: Layers },
  { id: 'question_bank', label: 'Question Bank', icon: Database },
  { id: 'library', label: 'Academic Resource Library', icon: FolderOpen },
  { id: 'reviews', label: 'Review and Approvals', icon: CheckSquare },
  { id: 'reports', label: 'Reports and Analytics', icon: BarChart3 },
  { id: 'curriculum', label: 'Curriculum and Templates', icon: BookOpen },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface BootstrapPayload {
  user: UserProfile;
  departments: DepartmentRecord[];
  academicYears: AcademicYearRecord[];
  curricula: CurriculumRecord[];
  subjects: SubjectRecord[];
  templates: DocumentTemplateRecord[];
  settings: SystemSettingsRecord;
}

export default function App() {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(null);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);

  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [pendingDocId, setPendingDocId] = useState<number | null>(null);
  const [rolePerspective, setRolePerspective] = useState<UserRole | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const notify = (msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((prev) => (prev?.msg === msg ? null : prev)), 4200);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
      setAuthReady(true);
      if (!u) {
        setBootstrap(null);
        setDashboard(null);
        setRolePerspective(null);
        setPreviewRole(null);
      }
    });
    return () => unsub();
  }, []);

  const loadBootstrap = async () => {
    const data = await apiRequest<BootstrapPayload>('/api/bootstrap');
    setBootstrap(data);
  };

  const loadDashboard = async () => {
    setLoadingDash(true);
    try {
      const data = await apiRequest<DashboardPayload>('/api/dashboard');
      setDashboard(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load dashboard.', 'error');
    } finally {
      setLoadingDash(false);
    }
  };

  useEffect(() => {
    if (!fbUser) return;
    loadBootstrap()
      .then(() => loadDashboard())
      .catch((err) => notify(err instanceof Error ? err.message : 'Failed to load workspace.', 'error'));
  }, [fbUser]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleRoleSwitch = async (nextRole: UserRole) => {
    setRolePerspective(nextRole);
    setPreviewRole(nextRole);
    await loadDashboard();
    notify(`Viewing workspace as ${ROLE_LABELS[nextRole]}.`, 'success');
  };

  const handleNavigate = (view: string, docId?: number) => {
    setActiveNav(view as NavKey);
    if (docId) setPendingDocId(docId);
    setMobileMenuOpen(false);
    if (view === 'dashboard' || view === 'reports') {
      loadDashboard();
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f5f7f5] flex items-center justify-center text-sm text-[#506156]">
        Loading SyllabusDesk…
      </div>
    );
  }

  if (!fbUser) {
    return <SignInScreen onSignIn={handleSignIn} loading={signingIn} error={authError} />;
  }

  const user = bootstrap?.user;
  const activeRole: UserRole = rolePerspective ?? user?.effectiveRole ?? user?.role ?? 'teacher';
  const workflowConfig = bootstrap?.settings.workflowConfig ?? DEFAULT_WORKFLOW_CONFIG;
  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen bg-[#f5f7f5] text-[#162119] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-white border-r border-[#dce4de] flex flex-col shrink-0 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-[#dce4de] flex items-center justify-between">
          <div>
            <div className="font-display font-bold text-base text-[#162119] leading-tight">
              SyllabusDesk
            </div>
            <div className="text-[11px] text-[#506156] truncate max-w-[170px]">
              {bootstrap?.settings.schoolName ?? 'Academic Management'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden text-[#506156] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors text-left cursor-pointer ${
                  active
                    ? 'bg-[#e6f2ea] text-[#175734] font-semibold'
                    : 'text-[#506156] hover:bg-[#f5f7f5] hover:text-[#162119]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#dce4de] space-y-3">
          {user?.role === 'admin' && (
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#506156]">Admin View Perspective</span>
              <select
                value={activeRole}
                onChange={(e) => handleRoleSwitch(e.target.value as UserRole)}
                className="w-full px-2 py-1.5 text-xs bg-[#f7faf7] border border-[#dce4de] rounded-md text-[#162119]"
              >
                <option value="admin">Administrator</option>
                <option value="principal">Principal</option>
                <option value="academic_director">Academic Director</option>
                <option value="hod">Head of Department</option>
                <option value="teacher">Teacher</option>
              </select>
            </label>
          )}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#162119] truncate">
                {user?.name ?? fbUser.displayName ?? 'Faculty'}
              </div>
              <div className="text-[11px] text-[#506156] truncate">
                {ROLE_LABELS[activeRole]}
              </div>
            </div>
            <button
              type="button"
              onClick={() => logOut()}
              aria-label="Sign out"
              className="p-1.5 text-[#506156] hover:text-[#b91c1c] rounded cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 h-16 bg-white border-b border-[#dce4de] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-[#506156] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#506156] truncate">
              <span>{bootstrap?.settings.schoolName ?? 'SyllabusDesk'}</span>
              <span className="mx-2 text-[#b6c4ba]">/</span>
              <span className="font-medium text-[#162119]">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#506156] shrink-0">
            <span className="hidden sm:inline whitespace-nowrap">
              British English · {ROLE_LABELS[activeRole]}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1360px] w-full mx-auto">
          {!bootstrap ? (
            <div className="p-8 text-sm text-[#506156]">Loading academic workspace…</div>
          ) : (
            <>
              {activeNav === 'dashboard' && (
                <DashboardView
                  data={dashboard}
                  loading={loadingDash}
                  userName={bootstrap.user.name}
                  activeRole={activeRole}
                  onNavigate={handleNavigate}
                />
              )}

              {(activeNav === 'lesson_plans' ||
                activeNav === 'lesson_notes' ||
                activeNav === 'worksheets' ||
                activeNav === 'question_papers') && (
                <DocumentStudio
                  docType={
                    activeNav === 'lesson_plans'
                      ? 'lesson_plan'
                      : activeNav === 'lesson_notes'
                        ? 'lesson_notes'
                        : activeNav === 'worksheets'
                          ? 'worksheet'
                          : 'question_paper'
                  }
                  curricula={bootstrap.curricula}
                  subjects={bootstrap.subjects}
                  activeRole={activeRole}
                  workflowConfig={workflowConfig}
                  initialDocId={pendingDocId}
                  onClearInitialDoc={() => setPendingDocId(null)}
                  onNotify={notify}
                />
              )}

              {activeNav === 'question_bank' && (
                <QuestionBankView
                  curricula={bootstrap.curricula}
                  subjects={bootstrap.subjects}
                  onNotify={notify}
                />
              )}

              {activeNav === 'reviews' && (
                <ReviewQueueView
                  activeRole={activeRole}
                  workflowConfig={workflowConfig}
                  initialDocId={pendingDocId}
                  onClearInitialDoc={() => setPendingDocId(null)}
                  onNotify={notify}
                />
              )}

              {activeNav === 'library' && (
                <LibraryView
                  curricula={bootstrap.curricula}
                  departments={bootstrap.departments}
                  subjects={bootstrap.subjects}
                  onNotify={notify}
                  onOpenDoc={handleNavigate}
                />
              )}

              {activeNav === 'reports' && <ReportsView data={dashboard} />}

              {activeNav === 'curriculum' && (
                <CurriculumTemplatesView
                  curricula={bootstrap.curricula}
                  subjects={bootstrap.subjects}
                  departments={bootstrap.departments}
                  academicYears={bootstrap.academicYears}
                  templates={bootstrap.templates}
                  activeRole={activeRole}
                  onRefresh={loadBootstrap}
                  onNotify={notify}
                />
              )}

              {activeNav === 'users' && (
                <UsersView
                  departments={bootstrap.departments}
                  currentUserRole={bootstrap.user.role}
                  onNotify={notify}
                />
              )}

              {activeNav === 'settings' && (
                <SettingsView
                  settings={bootstrap.settings}
                  activeRole={activeRole}
                  onRefresh={loadBootstrap}
                  onNotify={notify}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-md border text-sm shadow-sm ${
            toast.tone === 'error'
              ? 'bg-[#fdf0e6] border-[#f1cfb3] text-[#9a3f07]'
              : 'bg-[#162119] border-[#162119] text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
