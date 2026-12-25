import type {
  AssessmentQuestion,
  DocStatus,
  DocType,
  PaperVerificationReport,
  QuestionBankItem,
  QuestionPaperContent,
  UserRole,
  WorkflowConfig,
} from './types.ts';

export const STATUS_LABELS: Record<DocStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under Review',
  revision_required: 'Revision Required',
  resubmitted: 'Resubmitted',
  hod_approved: 'HOD Approved',
  director_approved: 'Academic Director Approved',
  principal_approved: 'Principal Approved',
  finalised: 'Finalised',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  teacher: 'Teacher',
  hod: 'Head of Department',
  academic_director: 'Academic Director',
  principal: 'Principal',
  admin: 'Administrator',
};

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  lesson_plan: 'Lesson Plan',
  lesson_notes: 'Lesson Notes',
  worksheet: 'Worksheet',
  question_paper: 'Question Paper',
};

export const DEFAULT_WORKFLOW_CONFIG: WorkflowConfig = {
  lesson_plan: { requireHod: true, requireDirector: false, requirePrincipal: false },
  lesson_notes: { requireHod: true, requireDirector: false, requirePrincipal: false },
  worksheet: { requireHod: true, requireDirector: true, requirePrincipal: false },
  question_paper: { requireHod: true, requireDirector: true, requirePrincipal: true },
};

export function getNextStatusOnApprove(
  currentStatus: DocStatus,
  docType: DocType,
  role: UserRole,
  config: WorkflowConfig = DEFAULT_WORKFLOW_CONFIG,
): DocStatus | null {
  const rules = config[docType] ?? DEFAULT_WORKFLOW_CONFIG[docType];
  const isAdmin = role === 'admin';

  if (
    (currentStatus === 'submitted' ||
      currentStatus === 'under_review' ||
      currentStatus === 'resubmitted') &&
    (role === 'hod' || isAdmin)
  ) {
    if (!rules.requireDirector && !rules.requirePrincipal) {
      return 'finalised';
    }
    return 'hod_approved';
  }

  if (currentStatus === 'hod_approved' && (role === 'academic_director' || isAdmin)) {
    if (!rules.requirePrincipal) {
      return 'finalised';
    }
    return 'director_approved';
  }

  if (currentStatus === 'director_approved' && (role === 'principal' || isAdmin)) {
    return 'finalised';
  }

  if (
    currentStatus === 'principal_approved' &&
    (role === 'principal' || role === 'admin')
  ) {
    return 'finalised';
  }

  return null;
}

export function canPerformWorkflowAction(
  currentStatus: DocStatus,
  docType: DocType,
  role: UserRole,
  action: 'submit' | 'resubmit' | 'review' | 'request_revision' | 'approve' | 'finalise',
  config: WorkflowConfig = DEFAULT_WORKFLOW_CONFIG,
): boolean {
  const isAdmin = role === 'admin';
  const rules = config[docType] ?? DEFAULT_WORKFLOW_CONFIG[docType];

  if (action === 'submit') {
    return currentStatus === 'draft' && (role === 'teacher' || isAdmin || role === 'hod');
  }
  if (action === 'resubmit') {
    return currentStatus === 'revision_required' && (role === 'teacher' || isAdmin || role === 'hod');
  }
  if (action === 'review') {
    if (currentStatus === 'submitted' || currentStatus === 'resubmitted') {
      return role === 'hod' || isAdmin;
    }
    return false;
  }
  if (action === 'request_revision') {
    if (
      (currentStatus === 'submitted' ||
        currentStatus === 'under_review' ||
        currentStatus === 'resubmitted') &&
      (role === 'hod' || isAdmin)
    ) {
      return true;
    }
    if (currentStatus === 'hod_approved' && (role === 'academic_director' || isAdmin)) {
      return true;
    }
    if (
      (currentStatus === 'director_approved' || currentStatus === 'hod_approved') &&
      (role === 'principal' || isAdmin)
    ) {
      return true;
    }
    return false;
  }
  if (action === 'approve') {
    return getNextStatusOnApprove(currentStatus, docType, role, config) !== null;
  }
  if (action === 'finalise') {
    if (currentStatus === 'principal_approved') return role === 'principal' || isAdmin;
    if (currentStatus === 'hod_approved' && !rules.requireDirector && !rules.requirePrincipal) {
      return role === 'hod' || isAdmin;
    }
    if (currentStatus === 'director_approved' && !rules.requirePrincipal) {
      return role === 'academic_director' || isAdmin;
    }
    return false;
  }
  return false;
}

export function getRequiredApprovalStages(
  docType: DocType,
  config: WorkflowConfig = DEFAULT_WORKFLOW_CONFIG,
): string[] {
  const rule = config[docType] ?? DEFAULT_WORKFLOW_CONFIG[docType];
  const stages = ['Draft', 'Submitted'];
  if (rule.requireHod) stages.push('HOD Review');
  if (rule.requireDirector) stages.push('Academic Director');
  if (rule.requirePrincipal) stages.push('Principal');
  stages.push('Finalised');
  return stages;
}

export function calculateMarksFromQuestions(questions: AssessmentQuestion[]): number {
  return questions.reduce((sum, q) => {
    const base = Number.isFinite(Number(q.marks)) ? Number(q.marks) : 0;
    return sum + base;
  }, 0);
}

export function normaliseQuestionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function verifyQuestionPaper(
  paper: QuestionPaperContent,
  targetMarks: number,
): PaperVerificationReport {
  const sectionTotals: Array<{ section: string; marks: number; questionCount: number }> = [];
  const numberingIssues: string[] = [];
  const duplicateQuestions: string[] = [];
  const seenNormalized = new Map<string, string>();
  const difficultyDistribution = { easy: 0, medium: 0, difficult: 0 };
  const bloomDistribution: Record<string, number> = {};
  const objectiveDistribution: Record<string, number> = {};
  const chaptersSet = new Set<string>();
  const warnings: string[] = [];

  let totalMarksCalculated = 0;
  let expectedNumber = 1;
  let numberingSequential = true;

  for (const section of paper.sections ?? []) {
    const qs = section.questions ?? [];
    const secMarks = calculateMarksFromQuestions(qs);
    sectionTotals.push({
      section: section.label || section.title,
      marks: secMarks,
      questionCount: qs.length,
    });
    totalMarksCalculated += secMarks;

    for (const q of qs) {
      const numericPart = parseInt(String(q.numberLabel).replace(/[^0-9]/g, ''), 10);
      if (Number.isNaN(numericPart) || numericPart !== expectedNumber) {
        numberingSequential = false;
        numberingIssues.push(
          `Expected question ${expectedNumber} in ${section.label}, found "${q.numberLabel || 'blank'}".`,
        );
      }
      expectedNumber += 1;

      const norm = normaliseQuestionText(q.questionText || '');
      if (norm.length > 10) {
        if (seenNormalized.has(norm)) {
          duplicateQuestions.push(
            `Q${q.numberLabel} repeats content from Q${seenNormalized.get(norm)}.`,
          );
        } else {
          seenNormalized.set(norm, String(q.numberLabel));
        }
      }

      const diff = q.difficulty || 'medium';
      if (diff === 'easy' || diff === 'medium' || diff === 'difficult') {
        difficultyDistribution[diff] += Number(q.marks) || 0;
      }

      const bloom = q.bloomLevel || 'Understand';
      bloomDistribution[bloom] = (bloomDistribution[bloom] ?? 0) + (Number(q.marks) || 0);

      const ao = q.assessmentObjective || 'AO1: Knowledge and Understanding';
      objectiveDistribution[ao] = (objectiveDistribution[ao] ?? 0) + (Number(q.marks) || 0);

      if (q.chapter && q.chapter.trim()) {
        chaptersSet.add(q.chapter.trim());
      }
    }
  }

  const safeTotal = totalMarksCalculated || 1;
  const difficultyPercentages = {
    easy: Math.round((difficultyDistribution.easy / safeTotal) * 100),
    medium: Math.round((difficultyDistribution.medium / safeTotal) * 100),
    difficult: Math.round((difficultyDistribution.difficult / safeTotal) * 100),
  };

  const marksMatch = totalMarksCalculated === targetMarks;
  if (!marksMatch) {
    warnings.push(
      `Calculated total (${totalMarksCalculated} marks) does not match configured maximum (${targetMarks} marks).`,
    );
  }
  if (!numberingSequential) {
    warnings.push('Question numbering is non-sequential across sections.');
  }
  if (duplicateQuestions.length > 0) {
    warnings.push(`Found ${duplicateQuestions.length} potential duplicate question(s).`);
  }
  if (chaptersSet.size === 0 && (paper.syllabusCoverage?.length ?? 0) === 0) {
    warnings.push('No syllabus chapters tagged on questions or coverage list.');
  }

  return {
    totalMarksCalculated,
    targetMarks,
    marksMatch,
    sectionTotals,
    numberingSequential,
    numberingIssues,
    duplicateQuestions,
    difficultyDistribution,
    difficultyPercentages,
    bloomDistribution,
    objectiveDistribution,
    syllabusChaptersCovered: Array.from(chaptersSet),
    isValid: marksMatch && numberingSequential && duplicateQuestions.length === 0,
    warnings,
  };
}

export function parseCsvQuestions(
  csvText: string,
  defaults: { curriculum: string; grade: string; subject: string },
): Array<Omit<QuestionBankItem, 'id' | 'questionCode' | 'createdAt' | 'departmentId'>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const getCol = (row: string[], keys: string[], fallback = '') => {
    for (const k of keys) {
      const idx = headers.indexOf(k);
      if (idx >= 0 && row[idx] !== undefined && row[idx] !== '') return row[idx];
    }
    return fallback;
  };

  const results: Array<Omit<QuestionBankItem, 'id' | 'questionCode' | 'createdAt' | 'departmentId'>> = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const questionText = getCol(cols, ['question_text', 'question', 'prompt']);
    if (!questionText) continue;
    const rawDiff = getCol(cols, ['difficulty', 'level'], 'medium').toLowerCase();
    const difficulty: 'easy' | 'medium' | 'difficult' =
      rawDiff === 'easy' || rawDiff === 'difficult' ? rawDiff : 'medium';
    const rawMarks = parseInt(getCol(cols, ['marks', 'mark'], '2'), 10);
    const marks = Number.isFinite(rawMarks) && rawMarks > 0 ? rawMarks : 2;
    const rawOpts = getCol(cols, ['options'], '');
    const options = rawOpts ? rawOpts.split('|').map((s) => s.trim()).filter(Boolean) : [];
    const rawBloom = getCol(cols, ['bloom_level', 'bloom'], 'Understand');
    const validBlooms = ['Remember', 'Understand', 'Apply', 'Analyse', 'Evaluate', 'Create'];
    const bloomLevel = (validBlooms.find((b) => b.toLowerCase() === rawBloom.toLowerCase()) ??
      'Understand') as QuestionBankItem['bloomLevel'];
    const qType = getCol(cols, ['question_type', 'type'], 'sa').toLowerCase() as QuestionBankItem['questionType'];

    results.push({
      curriculum: getCol(cols, ['curriculum'], defaults.curriculum),
      grade: getCol(cols, ['grade', 'class'], defaults.grade),
      subject: getCol(cols, ['subject'], defaults.subject),
      chapter: getCol(cols, ['chapter', 'unit'], ''),
      topic: getCol(cols, ['topic'], ''),
      subtopic: getCol(cols, ['subtopic'], ''),
      questionType: qType || 'sa',
      questionText,
      options,
      marks,
      difficulty,
      bloomLevel,
      assessmentObjective: getCol(cols, ['assessment_objective', 'ao'], 'AO1: Knowledge and Understanding'),
      diagramDescription: getCol(cols, ['diagram_description', 'diagram'], ''),
      answer: getCol(cols, ['answer', 'key'], ''),
      markingScheme: getCol(cols, ['marking_scheme', 'rubric'], ''),
      sourceReference: getCol(cols, ['source_reference', 'source'], 'Imported CSV'),
      createdBy: 'Imported',
    });
  }

  return results;
}

export function isValidRole(role: string): role is UserRole {
  return ['teacher', 'hod', 'academic_director', 'principal', 'admin'].includes(role);
}

export function formatDocCodePrefix(docType: DocType): string {
  switch (docType) {
    case 'lesson_plan':
      return 'LP';
    case 'lesson_notes':
      return 'LN';
    case 'worksheet':
      return 'WS';
    case 'question_paper':
      return 'QP';
  }
}

export function canEditDocument(
  status: DocStatus,
  role: UserRole,
  isAuthor: boolean,
): boolean {
  if (role === 'admin') return true;
  if (status === 'finalised') return false;
  if ((status === 'draft' || status === 'revision_required') && isAuthor) return true;
  if (role === 'hod' && (status === 'submitted' || status === 'under_review' || status === 'resubmitted')) {
    return true;
  }
  return false;
}
