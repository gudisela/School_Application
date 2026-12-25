import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  code: text('code').notNull().unique(),
  headName: text('head_name').notNull().default(''),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull().default('teacher'), // teacher | hod | academic_director | principal | admin
  departmentId: integer('department_id').references(() => departments.id, { onDelete: 'set null' }),
  designation: text('designation').notNull().default('Subject Teacher'),
  assignedSubjects: jsonb('assigned_subjects').$type<string[]>().notNull().default([]),
  assignedGrades: jsonb('assigned_grades').$type<string[]>().notNull().default([]),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const academicYears = pgTable('academic_years', {
  id: serial('id').primaryKey(),
  label: text('label').notNull().unique(), // e.g., 2026-27
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  isCurrent: boolean('is_current').notNull().default(false),
  terms: jsonb('terms')
    .$type<Array<{ name: string; startDate: string; endDate: string }>>()
    .notNull()
    .default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const curricula = pgTable('curricula', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // CBSE | ICSE | IGCSE | CAMBRIDGE_LS | custom
  name: text('name').notNull(),
  country: text('country').notNull().default('International'),
  description: text('description').notNull().default(''),
  guidelines: text('guidelines').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  departmentId: integer('department_id').references(() => departments.id, { onDelete: 'set null' }),
  curriculumId: integer('curriculum_id').references(() => curricula.id, { onDelete: 'set null' }),
  grades: jsonb('grades').$type<string[]>().notNull().default([]),
  syllabusSummary: text('syllabus_summary').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(), // e.g., Grade 10-A
  grade: text('grade').notNull(), // e.g., Grade 10
  section: text('section').notNull().default('A'),
  curriculumId: integer('curriculum_id').references(() => curricula.id, { onDelete: 'set null' }),
  academicYearId: integer('academic_year_id').references(() => academicYears.id, { onDelete: 'set null' }),
  studentCount: integer('student_count').notNull().default(28),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const documentTemplates = pgTable('document_templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  docType: text('doc_type').notNull(), // lesson_plan | lesson_notes | worksheet | question_paper
  curriculumId: integer('curriculum_id').references(() => curricula.id, { onDelete: 'set null' }),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  description: text('description').notNull().default(''),
  guidelines: text('guidelines').notNull().default(''),
  sectionsJson: jsonb('sections_json').$type<string[]>().notNull().default([]),
  isDefault: boolean('is_default').notNull().default(false),
  updatedBy: text('updated_by').notNull().default('Academic Office'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  docCode: text('doc_code').notNull().unique(),
  docType: text('doc_type').notNull(), // lesson_plan | lesson_notes | worksheet | question_paper
  title: text('title').notNull(),
  status: text('status').notNull().default('draft'),
  academicYear: text('academic_year').notNull().default('2026-27'),
  term: text('term').notNull().default('Term 1'),
  curriculum: text('curriculum').notNull().default('CBSE'),
  grade: text('grade').notNull().default('Grade 10'),
  departmentId: integer('department_id').references(() => departments.id, { onDelete: 'set null' }),
  subject: text('subject').notNull(),
  chapter: text('chapter').notNull().default(''),
  topic: text('topic').notNull().default(''),
  subtopic: text('subtopic').notNull().default(''),
  authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
  authorUid: text('author_uid').notNull().default(''),
  authorName: text('author_name').notNull().default(''),
  version: integer('version').notNull().default(1),
  totalMarks: integer('total_marks'),
  durationMinutes: integer('duration_minutes'),
  periodsCount: integer('periods_count'),
  difficulty: text('difficulty').default('medium'),
  syllabusReference: text('syllabus_reference').notNull().default(''),
  needsVerification: boolean('needs_verification').notNull().default(false),
  content: jsonb('content').$type<Record<string, unknown>>().notNull().default({}),
  dueDate: text('due_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const documentVersions = pgTable('document_versions', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id')
    .references(() => documents.id, { onDelete: 'cascade' })
    .notNull(),
  versionNumber: integer('version_number').notNull(),
  title: text('title').notNull(),
  content: jsonb('content').$type<Record<string, unknown>>().notNull().default({}),
  changeSummary: text('change_summary').notNull().default('Saved revision'),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const documentAuditLogs = pgTable('document_audit_logs', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id')
    .references(() => documents.id, { onDelete: 'cascade' })
    .notNull(),
  actorId: integer('actor_id').references(() => users.id, { onDelete: 'set null' }),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  fromStatus: text('from_status'),
  toStatus: text('to_status'),
  comments: text('comments').notNull().default(''),
  versionNumber: integer('version_number').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const questionBank = pgTable('question_bank', {
  id: serial('id').primaryKey(),
  questionCode: text('question_code').notNull().unique(),
  curriculum: text('curriculum').notNull().default('CBSE'),
  grade: text('grade').notNull().default('Grade 10'),
  departmentId: integer('department_id').references(() => departments.id, { onDelete: 'set null' }),
  subject: text('subject').notNull(),
  chapter: text('chapter').notNull().default(''),
  topic: text('topic').notNull().default(''),
  subtopic: text('subtopic').notNull().default(''),
  questionType: text('question_type').notNull().default('sa'),
  questionText: text('question_text').notNull(),
  options: jsonb('options').$type<string[]>().notNull().default([]),
  marks: integer('marks').notNull().default(2),
  difficulty: text('difficulty').notNull().default('medium'), // easy | medium | difficult
  bloomLevel: text('bloom_level').notNull().default('Understand'),
  assessmentObjective: text('assessment_objective').notNull().default('AO1: Knowledge and Understanding'),
  diagramDescription: text('diagram_description').notNull().default(''),
  answer: text('answer').notNull().default(''),
  markingScheme: text('marking_scheme').notNull().default(''),
  sourceReference: text('source_reference').notNull().default('School Bank'),
  createdBy: text('created_by').notNull().default('Faculty'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  schoolName: text('school_name').notNull().default('Oakridge International Academy'),
  academicMotto: text('academic_motto').notNull().default('Consistent Standards, Thoughtful Teaching'),
  defaultLanguage: text('default_language').notNull().default('en-GB'),
  defaultCurriculum: text('default_curriculum').notNull().default('CBSE'),
  defaultModel: text('default_model').notNull().default('gemini-helium'),
  workflowConfig: jsonb('workflow_config')
    .$type<Record<string, { requireHod: boolean; requireDirector: boolean; requirePrincipal: boolean }>>()
    .notNull()
    .default({
      lesson_plan: { requireHod: true, requireDirector: false, requirePrincipal: false },
      lesson_notes: { requireHod: true, requireDirector: false, requirePrincipal: false },
      worksheet: { requireHod: true, requireDirector: true, requirePrincipal: false },
      question_paper: { requireHod: true, requireDirector: true, requirePrincipal: true },
    }),
  aiGuidelines: text('ai_guidelines')
    .notNull()
    .default(
      'Use British English throughout. Stay strictly within the prescribed syllabus. Never invent syllabus reference codes. Align assessments with Bloom’s Taxonomy and mark any formula, diagram, or factual assertion needing teacher verification.',
    ),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
