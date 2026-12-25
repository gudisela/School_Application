export type UserRole = 'teacher' | 'hod' | 'academic_director' | 'principal' | 'admin';

export type DocType = 'lesson_plan' | 'lesson_notes' | 'worksheet' | 'question_paper';

export type DocStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'revision_required'
  | 'resubmitted'
  | 'hod_approved'
  | 'director_approved'
  | 'principal_approved'
  | 'finalised';

export type DifficultyLevel = 'easy' | 'medium' | 'difficult' | 'mixed';

export type QuestionType =
  | 'mcq'
  | 'fill_blanks'
  | 'true_false'
  | 'match'
  | 'vsa'
  | 'sa'
  | 'la'
  | 'application'
  | 'case_study'
  | 'competency'
  | 'hots'
  | 'diagram'
  | 'numerical';

export type BloomLevel =
  | 'Remember'
  | 'Understand'
  | 'Apply'
  | 'Analyse'
  | 'Evaluate'
  | 'Create';

export interface WorkflowRule {
  requireHod: boolean;
  requireDirector: boolean;
  requirePrincipal: boolean;
}

export type WorkflowConfig = Record<DocType, WorkflowRule>;

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  effectiveRole?: UserRole;
  departmentId: number | null;
  departmentName?: string | null;
  designation: string;
  assignedSubjects: string[];
  assignedGrades: string[];
  active: boolean;
}

export interface DepartmentRecord {
  id: number;
  name: string;
  code: string;
  headName: string;
  description: string;
}

export interface AcademicTerm {
  name: string;
  startDate: string;
  endDate: string;
}

export interface AcademicYearRecord {
  id: number;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  terms: AcademicTerm[];
}

export interface CurriculumRecord {
  id: number;
  code: string;
  name: string;
  country: string;
  description: string;
  guidelines: string;
}

export interface SubjectRecord {
  id: number;
  name: string;
  code: string;
  departmentId: number | null;
  curriculumId: number | null;
  grades: string[];
  syllabusSummary: string;
}

export interface ClassRecord {
  id: number;
  name: string;
  grade: string;
  section: string;
  curriculumId: number | null;
  academicYearId: number | null;
  studentCount: number;
}

export interface DocumentTemplateRecord {
  id: number;
  name: string;
  docType: DocType;
  curriculumId: number | null;
  subjectId: number | null;
  description: string;
  guidelines: string;
  sectionsJson: string[];
  isDefault: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface LessonPlanContent {
  lessonTitle: string;
  periodDurationMinutes: number;
  learningOutcomes: string[];
  previousKnowledge: string;
  teachingObjectives: string[];
  starterActivity: string;
  teachingMethodology: string;
  teachingLearningActivities: string;
  teacherActivities: string;
  studentActivities: string;
  resourcesRequired: string[];
  differentiatedInstruction: string;
  higherOrderQuestions: string[];
  formativeAssessment: string;
  homeworkExtension: string;
  teacherReflection: string;
  expectedOutcomes: string;
  bloomAlignment: string[];
  nepAlignment: string;
  periodBreakdown: Array<{ period: number; focus: string; activities: string; timing: string }>;
  verificationNotes: string[];
}

export interface LessonNotesContent {
  topicIntroduction: string;
  conceptExplanation: string;
  keyTerminology: Array<{ term: string; definition: string }>;
  detailedExplanations: string;
  examples: Array<{ title: string; body: string; solution?: string }>;
  derivationsOrEquations: string;
  diagramDescriptions: Array<{ title: string; labels: string[]; explanation: string }>;
  realWorldApplications: string[];
  importantPoints: string[];
  summary: string;
  knowledgeCheckQuestions: Array<{ question: string; answer: string }>;
  practiceQuestions: Array<{ question: string; marks: number; type: string; answer: string }>;
  uploadedReferences: Array<{ name: string; summary: string }>;
  verificationNotes: string[];
}

export interface AssessmentQuestion {
  id: string;
  numberLabel: string;
  questionType: QuestionType;
  questionText: string;
  options?: string[];
  subparts?: Array<{ label: string; text: string; marks: number; answer?: string }>;
  internalChoice?: string;
  marks: number;
  difficulty: 'easy' | 'medium' | 'difficult';
  bloomLevel: BloomLevel;
  assessmentObjective?: string;
  chapter?: string;
  topic?: string;
  diagramNote?: string;
  answer: string;
  markingScheme: string;
  alternativeAnswers?: string;
}

export interface WorksheetContent {
  instructions: string;
  learningOutcomes: string[];
  questions: AssessmentQuestion[];
  examinerNotes: string;
  verificationNotes: string[];
}

export interface QuestionPaperSection {
  id: string;
  label: string; // e.g., Section A
  title: string;
  instructions: string;
  questions: AssessmentQuestion[];
}

export interface QuestionPaperContent {
  examName: string;
  generalInstructions: string[];
  syllabusCoverage: string[];
  examinerInstructions: string;
  sections: QuestionPaperSection[];
  difficultyTarget: { easy: number; medium: number; difficult: number };
  verificationNotes: string[];
}

export interface DocumentRecord {
  id: number;
  docCode: string;
  docType: DocType;
  title: string;
  status: DocStatus;
  academicYear: string;
  term: string;
  curriculum: string;
  grade: string;
  departmentId: number | null;
  departmentName?: string | null;
  subject: string;
  chapter: string;
  topic: string;
  subtopic: string;
  authorId: number | null;
  authorUid: string;
  authorName: string;
  version: number;
  totalMarks: number | null;
  durationMinutes: number | null;
  periodsCount: number | null;
  difficulty: string | null;
  syllabusReference: string;
  needsVerification: boolean;
  content: Record<string, unknown>;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersionRecord {
  id: number;
  documentId: number;
  versionNumber: number;
  title: string;
  content: Record<string, unknown>;
  changeSummary: string;
  createdBy: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: number;
  documentId: number;
  actorName: string;
  actorRole: string;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  comments: string;
  versionNumber: number;
  createdAt: string;
}

export interface QuestionBankItem {
  id: number;
  questionCode: string;
  curriculum: string;
  grade: string;
  departmentId: number | null;
  subject: string;
  chapter: string;
  topic: string;
  subtopic: string;
  questionType: QuestionType;
  questionText: string;
  options: string[];
  marks: number;
  difficulty: 'easy' | 'medium' | 'difficult';
  bloomLevel: BloomLevel;
  assessmentObjective: string;
  diagramDescription: string;
  answer: string;
  markingScheme: string;
  sourceReference: string;
  createdBy: string;
  createdAt: string;
}

export interface SystemSettingsRecord {
  id: number;
  schoolName: string;
  academicMotto: string;
  defaultLanguage: string;
  defaultCurriculum: string;
  defaultModel: string;
  workflowConfig: WorkflowConfig;
  aiGuidelines: string;
  updatedAt: string;
}

export interface PaperVerificationReport {
  totalMarksCalculated: number;
  targetMarks: number;
  marksMatch: boolean;
  sectionTotals: Array<{ section: string; marks: number; questionCount: number }>;
  numberingSequential: boolean;
  numberingIssues: string[];
  duplicateQuestions: string[];
  difficultyDistribution: { easy: number; medium: number; difficult: number };
  difficultyPercentages: { easy: number; medium: number; difficult: number };
  bloomDistribution: Record<string, number>;
  objectiveDistribution: Record<string, number>;
  syllabusChaptersCovered: string[];
  isValid: boolean;
  warnings: string[];
}
