import { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, FileText, Layers, ShieldCheck, ArrowRight } from 'lucide-react';

interface SignInScreenProps {
  onSignIn: () => void;
  loading: boolean;
  error: string | null;
}

interface PublicOverview {
  curricula: Array<{ code: string; name: string }>;
  departmentCount: number;
  sampleResourceCount: number;
}

export function SignInScreen({ onSignIn, loading, error }: SignInScreenProps) {
  const [overview, setOverview] = useState<PublicOverview | null>(null);

  useEffect(() => {
    fetch('/api/public/overview')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOverview(d))
      .catch(() => null);
  }, []);

  return (
    <div className="min-h-screen bg-[#f5f7f5] text-[#162119] flex flex-col">
      <header className="w-full border-b border-[#dce4de] bg-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="font-display font-bold text-lg tracking-tight text-[#162119] whitespace-nowrap shrink-0">
            SyllabusDesk
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#506156]">
            <a href="#modules" className="hover:text-[#1f6e43] transition-colors whitespace-nowrap shrink-0">Modules</a>
            <a href="#workflow" className="hover:text-[#1f6e43] transition-colors whitespace-nowrap shrink-0">Approvals</a>
            <a href="#curricula" className="hover:text-[#1f6e43] transition-colors whitespace-nowrap shrink-0">Curricula</a>
          </nav>
          <button
            type="button"
            onClick={onSignIn}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium bg-[#1f6e43] hover:bg-[#175734] text-white rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-[#c85c12]">
              Oakridge International Academy · Academic Operations
            </p>
            <h1 className="font-display text-4xl lg:text-[2.85rem] font-bold tracking-tight leading-[1.12] text-[#162119]" style={{ textWrap: 'balance' }}>
              Standardised academic planning and approval in one desk.
            </h1>
            <p className="text-base lg:text-lg text-[#506156] leading-relaxed max-w-xl">
              Prepare curriculum-aligned lesson plans, student-ready lesson notes, competency worksheets, and verified examination papers—with structured approval from HOD to Principal.
            </p>

            {error && (
              <div className="border border-[#f1cfb3] bg-[#fdf0e6] text-[#9a3f07] px-4 py-3 rounded-md text-sm">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={onSignIn}
                disabled={loading}
                className="inline-flex items-center gap-2.5 px-6 py-3 bg-[#1f6e43] hover:bg-[#175734] text-white text-sm font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>{loading ? 'Opening Google Sign-In…' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-[#506156]">
                Role-based workspace · Teachers · HODs · Directors · Principal
              </span>
            </div>

            <div className="pt-6 border-t border-[#dce4de] grid grid-cols-3 gap-6">
              <div>
                <div className="font-mono text-2xl font-semibold text-[#162119] tabular-nums">
                  {overview?.curricula.length ?? 4}
                </div>
                <div className="text-xs text-[#506156] mt-0.5">Curricula active</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-[#162119] tabular-nums">
                  {overview?.departmentCount ?? 4}
                </div>
                <div className="text-xs text-[#506156] mt-0.5">Departments</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-[#162119] tabular-nums">
                  {overview?.sampleResourceCount ?? 5}
                </div>
                <div className="text-xs text-[#506156] mt-0.5">Library records</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[340px] rounded-lg overflow-hidden border border-[#dce4de] bg-[#e6f2ea]">
              <img
                src="/src/assets/images/academic_library_hero_1798198458392.jpg"
                alt="Sunlit school library desk with printed lesson plans and textbooks"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>

        <section id="modules" className="border-t border-[#dce4de] bg-white">
          <div className="max-w-7xl mx-auto px-6 py-14">
            <h2 className="font-display text-2xl font-bold text-[#162119] mb-2">
              Four core authoring studios
            </h2>
            <p className="text-sm text-[#506156] mb-8 max-w-2xl">
              Every module writes in British English, follows institutional templates, supports single-section regeneration, and exports to Word (.docx) and PDF.
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  icon: BookOpen,
                  title: 'Lesson Plans',
                  desc: 'Period-by-period breakdown, Bloom’s Taxonomy, differentiation, and NEP 2020 alignment.',
                },
                {
                  icon: FileText,
                  title: 'Lesson Notes',
                  desc: 'Student-ready handouts with derivations, worked examples, diagram guides, and practice checks.',
                },
                {
                  icon: Layers,
                  title: 'Worksheets',
                  desc: 'Configurable question types with separate student copies and teacher marking schemes.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Question Papers',
                  desc: 'Central question bank, OCR extraction from PDFs, automated mark verification, and final release.',
                },
              ].map((item) => (
                <div key={item.title} className="p-5 border border-[#dce4de] rounded-lg bg-[#f9fbf9] space-y-2.5">
                  <item.icon className="w-5 h-5 text-[#1f6e43]" />
                  <h3 className="font-display font-semibold text-base text-[#162119]">{item.title}</h3>
                  <p className="text-sm text-[#506156] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="workflow" className="border-t border-[#dce4de] bg-[#f5f7f5]">
          <div className="max-w-7xl mx-auto px-6 py-12 grid lg:grid-cols-2 gap-10 items-start">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#162119] mb-2">
                Configurable quality assurance workflow
              </h2>
              <p className="text-sm text-[#506156] leading-relaxed max-w-lg">
                Examination papers and worksheets pass through structured reviews with complete version history and immutable audit comments at every transition.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              {[
                '01. Teacher drafts & submits',
                '02. HOD checks syllabus depth',
                '03. Academic Director reviews format',
                '04. Principal approves final release',
              ].map((step) => (
                <div key={step} className="flex items-center gap-2.5 p-3.5 bg-white border border-[#dce4de] rounded-md text-sm font-medium text-[#162119]">
                  <CheckCircle2 className="w-4 h-4 text-[#c85c12] shrink-0" />
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="curricula" className="border-t border-[#dce4de] bg-white">
          <div className="max-w-7xl mx-auto px-6 py-10 flex flex-wrap items-center justify-between gap-4 text-sm text-[#506156]">
            <span className="font-medium text-[#162119]">Supported Frameworks</span>
            <div className="flex flex-wrap items-center gap-4">
              {(overview?.curricula ?? [
                { code: 'CBSE', name: 'CBSE' },
                { code: 'ICSE', name: 'ICSE' },
                { code: 'IGCSE', name: 'Cambridge IGCSE' },
                { code: 'CAMBRIDGE_LS', name: 'Cambridge Lower Secondary' },
              ]).map((c, idx, arr) => (
                <span key={c.code} className="inline-flex items-center gap-4">
                  <span>{c.name}</span>
                  {idx < arr.length - 1 && <span aria-hidden="true" className="text-[#b6c4ba]">·</span>}
                </span>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
