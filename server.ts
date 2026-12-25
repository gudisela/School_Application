import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  academicYears,
  classes,
  curricula,
  departments,
  documentAuditLogs,
  documentTemplates,
  documentVersions,
  documents,
  questionBank,
  subjects,
  systemSettings,
  users,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seedData.ts';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  extractQuestionsFromUploadedFile,
  generateStructuredAcademicContent,
  regenerateSingleSection,
} from './src/lib/aiEngine.ts';
import {
  canPerformWorkflowAction,
  DEFAULT_WORKFLOW_CONFIG,
  formatDocCodePrefix,
  getNextStatusOnApprove,
  isValidRole,
  verifyQuestionPaper,
} from './src/shared/academicLogic.ts';
import type {
  DocStatus,
  DocType,
  QuestionPaperContent,
  UserRole,
  WorkflowConfig,
} from './src/shared/types.ts';

const app = express();
app.use(express.json({ limit: '15mb' }));

async function loadSettings() {
  await ensureSeeded();
  const rows = await db.select().from(systemSettings).limit(1);
  if (rows.length > 0) return rows[0];
  const created = await db.insert(systemSettings).values({}).returning();
  return created[0];
}

async function generateNextDocCode(docType: DocType): Promise<string> {
  const prefix = formatDocCodePrefix(docType);
  const year = new Date().getFullYear();
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(documents)
    .where(eq(documents.docType, docType));
  const seq = (rows[0]?.count ?? 0) + 1 + Math.floor(Math.random() * 90 + 10);
  return `${prefix}-${year}-${String(seq).padStart(3, '0')}`;
}

async function generateNextQuestionCode(): Promise<string> {
  const rows = await db.select({ count: sql<number>`count(*)::int` }).from(questionBank);
  const seq = (rows[0]?.count ?? 0) + 1;
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `QB-${String(seq).padStart(3, '0')}-${suffix}`;
}

// Public non-sensitive overview counts for the Sign-In screen
app.get('/api/public/overview', async (_req, res) => {
  try {
    await ensureSeeded();
    const [currRows, deptRows, docRows] = await Promise.all([
      db.select({ code: curricula.code, name: curricula.name }).from(curricula),
      db.select({ count: sql<number>`count(*)::int` }).from(departments),
      db.select({ count: sql<number>`count(*)::int` }).from(documents),
    ]);
    res.json({
      curricula: currRows,
      departmentCount: deptRows[0]?.count ?? 0,
      sampleResourceCount: docRows[0]?.count ?? 0,
    });
  } catch (err) {
    console.error('Public overview failed:', err);
    res.status(500).json({ error: 'Unable to load platform summary.' });
  }
});

// Current authenticated user profile
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  await ensureSeeded();
  res.json({ user: req.userProfile });
});

// Bootstrap data (reference tables + settings)
app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [deptList, yearList, currList, subjList, classList, tplList, settings] = await Promise.all([
      db.select().from(departments).orderBy(departments.name),
      db.select().from(academicYears).orderBy(desc(academicYears.isCurrent), academicYears.label),
      db.select().from(curricula).orderBy(curricula.code),
      db.select().from(subjects).orderBy(subjects.name),
      db.select().from(classes).orderBy(classes.grade, classes.section),
      db.select().from(documentTemplates).orderBy(documentTemplates.docType, documentTemplates.name),
      loadSettings(),
    ]);

    res.json({
      user: req.userProfile,
      departments: deptList,
      academicYears: yearList,
      curricula: currList,
      subjects: subjList,
      classes: classList,
      templates: tplList,
      settings,
    });
  } catch (err) {
    console.error('Bootstrap failed:', err);
    res.status(500).json({ error: 'Failed to load academic configuration.' });
  }
});

// Dashboard analytics aggregated per role
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [allDocs, allDepts, allQBank, recentLogs] = await Promise.all([
      db.select().from(documents).orderBy(desc(documents.updatedAt)),
      db.select().from(departments),
      db.select({ count: sql<number>`count(*)::int` }).from(questionBank),
      db
        .select({
          id: documentAuditLogs.id,
          documentId: documentAuditLogs.documentId,
          actorName: documentAuditLogs.actorName,
          actorRole: documentAuditLogs.actorRole,
          action: documentAuditLogs.action,
          toStatus: documentAuditLogs.toStatus,
          comments: documentAuditLogs.comments,
          createdAt: documentAuditLogs.createdAt,
        })
        .from(documentAuditLogs)
        .orderBy(desc(documentAuditLogs.createdAt))
        .limit(12),
    ]);

    const deptById = new Map(allDepts.map((d) => [d.id, d.name]));
    const statusCounts: Record<string, number> = {};
    const typeCounts: Record<string, number> = {
      lesson_plan: 0,
      lesson_notes: 0,
      worksheet: 0,
      question_paper: 0,
    };

    for (const d of allDocs) {
      statusCounts[d.status] = (statusCounts[d.status] ?? 0) + 1;
      typeCounts[d.docType] = (typeCounts[d.docType] ?? 0) + 1;
    }

    const departmentBreakdown = allDepts.map((dept) => {
      const deptDocs = allDocs.filter((d) => d.departmentId === dept.id);
      const approved = deptDocs.filter((d) =>
        ['hod_approved', 'director_approved', 'principal_approved', 'finalised'].includes(d.status),
      ).length;
      const pending = deptDocs.filter((d) =>
        ['submitted', 'under_review', 'resubmitted'].includes(d.status),
      ).length;
      const revision = deptDocs.filter((d) => d.status === 'revision_required').length;
      return {
        departmentId: dept.id,
        departmentName: dept.name,
        code: dept.code,
        headName: dept.headName,
        total: deptDocs.length,
        approved,
        pending,
        revision,
        compliancePct: deptDocs.length ? Math.round((approved / deptDocs.length) * 100) : 0,
      };
    });

    const userId = req.userProfile?.id;
    const role = req.effectiveRole ?? 'teacher';
    const awaitingAction = allDocs.filter((d) => {
      if (role === 'hod') return ['submitted', 'under_review', 'resubmitted'].includes(d.status);
      if (role === 'academic_director') return d.status === 'hod_approved';
      if (role === 'principal') return d.status === 'director_approved' || d.status === 'principal_approved';
      if (role === 'admin') return ['submitted', 'under_review', 'resubmitted', 'hod_approved', 'director_approved', 'revision_required'].includes(d.status);
      return d.authorId === userId && (d.status === 'draft' || d.status === 'revision_required');
    });

    const curriculumBreakdownMap = new Map<string, number>();
    for (const d of allDocs) {
      curriculumBreakdownMap.set(d.curriculum, (curriculumBreakdownMap.get(d.curriculum) ?? 0) + 1);
    }

    res.json({
      role,
      totals: {
        totalDocuments: allDocs.length,
        lessonPlans: typeCounts.lesson_plan,
        lessonNotes: typeCounts.lesson_notes,
        worksheets: typeCounts.worksheet,
        questionPapers: typeCounts.question_paper,
        questionBankItems: allQBank[0]?.count ?? 0,
        finalisedCount: statusCounts.finalised ?? 0,
        pendingReviewCount:
          (statusCounts.submitted ?? 0) +
          (statusCounts.under_review ?? 0) +
          (statusCounts.resubmitted ?? 0),
        revisionRequiredCount: statusCounts.revision_required ?? 0,
        awaitingRoleActionCount: awaitingAction.length,
      },
      statusCounts,
      typeCounts,
      departmentBreakdown,
      curriculumBreakdown: Array.from(curriculumBreakdownMap.entries()).map(([curriculum, count]) => ({
        curriculum,
        count,
      })),
      awaitingAction: awaitingAction.slice(0, 8).map((d) => ({
        ...d,
        departmentName: d.departmentId ? deptById.get(d.departmentId) ?? null : null,
      })),
      recentActivity: recentLogs,
      deadlines: allDocs
        .filter((d) => d.dueDate && d.status !== 'finalised')
        .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
        .slice(0, 6)
        .map((d) => ({
          id: d.id,
          docCode: d.docCode,
          title: d.title,
          docType: d.docType,
          subject: d.subject,
          grade: d.grade,
          status: d.status,
          dueDate: d.dueDate,
        })),
    });
  } catch (err) {
    console.error('Dashboard fetch failed:', err);
    res.status(500).json({ error: 'Failed to load dashboard summary.' });
  }
});

// Documents CRUD + Filtering
app.get('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const { docType, status, curriculum, grade, subject, departmentId, search, approvedOnly } = req.query;
    const [rows, deptRows] = await Promise.all([
      db.select().from(documents).orderBy(desc(documents.updatedAt)),
      db.select().from(departments),
    ]);
    const deptById = new Map(deptRows.map((d) => [d.id, d.name]));

    let filtered = rows.map((r) => ({
      ...r,
      departmentName: r.departmentId ? deptById.get(r.departmentId) ?? null : null,
    }));

    if (docType && typeof docType === 'string' && docType !== 'all') {
      filtered = filtered.filter((d) => d.docType === docType);
    }
    if (status && typeof status === 'string' && status !== 'all') {
      filtered = filtered.filter((d) => d.status === status);
    }
    if (approvedOnly === 'true') {
      filtered = filtered.filter((d) =>
        ['hod_approved', 'director_approved', 'principal_approved', 'finalised'].includes(d.status),
      );
    }
    if (curriculum && typeof curriculum === 'string' && curriculum !== 'all') {
      filtered = filtered.filter((d) => d.curriculum === curriculum);
    }
    if (grade && typeof grade === 'string' && grade !== 'all') {
      filtered = filtered.filter((d) => d.grade === grade);
    }
    if (subject && typeof subject === 'string' && subject !== 'all') {
      filtered = filtered.filter((d) => d.subject === subject);
    }
    if (departmentId && typeof departmentId === 'string' && departmentId !== 'all') {
      filtered = filtered.filter((d) => String(d.departmentId) === departmentId);
    }
    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.docCode.toLowerCase().includes(q) ||
          d.subject.toLowerCase().includes(q) ||
          d.chapter.toLowerCase().includes(q) ||
          d.topic.toLowerCase().includes(q) ||
          d.authorName.toLowerCase().includes(q),
      );
    }

    res.json({ documents: filtered });
  } catch (err) {
    console.error('Documents list failed:', err);
    res.status(500).json({ error: 'Failed to load academic documents.' });
  }
});

app.get('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }
    const found = await db.select().from(documents).where(eq(documents.id, id)).limit(1);
    if (!found.length) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const [versions, logs] = await Promise.all([
      db
        .select()
        .from(documentVersions)
        .where(eq(documentVersions.documentId, id))
        .orderBy(desc(documentVersions.versionNumber)),
      db
        .select()
        .from(documentAuditLogs)
        .where(eq(documentAuditLogs.documentId, id))
        .orderBy(desc(documentAuditLogs.createdAt)),
    ]);

    const doc = found[0];
    const verification =
      doc.docType === 'question_paper'
        ? verifyQuestionPaper(
            doc.content as unknown as QuestionPaperContent,
            doc.totalMarks ?? 0,
          )
        : null;

    res.json({ document: doc, versions, auditLogs: logs, verification });
  } catch (err) {
    console.error('Document fetch failed:', err);
    res.status(500).json({ error: 'Failed to load document details.' });
  }
});

const createDocSchema = z.object({
  docType: z.enum(['lesson_plan', 'lesson_notes', 'worksheet', 'question_paper']),
  title: z.string().min(2).max(200),
  academicYear: z.string().default('2026-27'),
  term: z.string().default('Term 1'),
  curriculum: z.string().default('CBSE'),
  grade: z.string().default('Grade 10'),
  departmentId: z.number().int().nullable().optional(),
  subject: z.string().min(1),
  chapter: z.string().default(''),
  topic: z.string().default(''),
  subtopic: z.string().default(''),
  totalMarks: z.number().int().nullable().optional(),
  durationMinutes: z.number().int().nullable().optional(),
  periodsCount: z.number().int().nullable().optional(),
  difficulty: z.string().nullable().optional(),
  syllabusReference: z.string().default(''),
  needsVerification: z.boolean().default(false),
  content: z.record(z.string(), z.unknown()).default({}),
  dueDate: z.string().nullable().optional(),
  changeSummary: z.string().optional(),
});

app.post('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid document details.', details: parsed.error.flatten() });
      return;
    }
    const data = parsed.data;
    const docCode = await generateNextDocCode(data.docType);
    const author = req.userProfile!;

    let departmentId = data.departmentId ?? null;
    if (!departmentId) {
      const subj = await db.select().from(subjects).where(eq(subjects.name, data.subject)).limit(1);
      departmentId = subj[0]?.departmentId ?? null;
    }

    const [created] = await db
      .insert(documents)
      .values({
        docCode,
        docType: data.docType,
        title: data.title,
        status: 'draft',
        academicYear: data.academicYear,
        term: data.term,
        curriculum: data.curriculum,
        grade: data.grade,
        departmentId,
        subject: data.subject,
        chapter: data.chapter,
        topic: data.topic,
        subtopic: data.subtopic,
        authorId: author.id,
        authorUid: author.uid,
        authorName: author.name,
        version: 1,
        totalMarks: data.totalMarks ?? null,
        durationMinutes: data.durationMinutes ?? null,
        periodsCount: data.periodsCount ?? null,
        difficulty: data.difficulty ?? 'medium',
        syllabusReference: data.syllabusReference,
        needsVerification: data.needsVerification,
        content: data.content,
        dueDate: data.dueDate ?? null,
      })
      .returning();

    await db.insert(documentVersions).values({
      documentId: created.id,
      versionNumber: 1,
      title: created.title,
      content: created.content,
      changeSummary: data.changeSummary ?? 'Initial document draft',
      createdBy: author.name,
    });

    await db.insert(documentAuditLogs).values({
      documentId: created.id,
      actorId: author.id,
      actorName: author.name,
      actorRole: req.effectiveRole ?? author.role,
      action: 'created',
      fromStatus: null,
      toStatus: 'draft',
      comments: data.changeSummary ?? 'Created draft document.',
      versionNumber: 1,
    });

    res.status(201).json({ document: created });
  } catch (err) {
    console.error('Create document failed:', err);
    res.status(500).json({ error: 'Failed to save document.' });
  }
});

app.put('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }
    const existingRows = await db.select().from(documents).where(eq(documents.id, id)).limit(1);
    if (!existingRows.length) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const existing = existingRows[0];
    const actor = req.userProfile!;
    const role = req.effectiveRole ?? actor.role;

    const isOwner = existing.authorUid === actor.uid || existing.authorId === actor.id;
    const allowed =
      role === 'admin' ||
      isOwner ||
      (role === 'hod' && ['submitted', 'under_review', 'resubmitted'].includes(existing.status));
    if (!allowed) {
      res.status(403).json({ error: 'You do not have permission to edit this document.' });
      return;
    }
    if (existing.status === 'finalised' && role !== 'admin') {
      res.status(409).json({ error: 'Finalised documents are locked. Duplicate to create a new revision.' });
      return;
    }

    const nextVersion = existing.version + 1;
    const body = req.body as Record<string, unknown>;
    const updatedTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title;
    const updatedContent =
      body.content && typeof body.content === 'object'
        ? (body.content as Record<string, unknown>)
        : existing.content;

    const [updated] = await db
      .update(documents)
      .set({
        title: updatedTitle,
        academicYear: typeof body.academicYear === 'string' ? body.academicYear : existing.academicYear,
        term: typeof body.term === 'string' ? body.term : existing.term,
        curriculum: typeof body.curriculum === 'string' ? body.curriculum : existing.curriculum,
        grade: typeof body.grade === 'string' ? body.grade : existing.grade,
        subject: typeof body.subject === 'string' ? body.subject : existing.subject,
        chapter: typeof body.chapter === 'string' ? body.chapter : existing.chapter,
        topic: typeof body.topic === 'string' ? body.topic : existing.topic,
        subtopic: typeof body.subtopic === 'string' ? body.subtopic : existing.subtopic,
        totalMarks: typeof body.totalMarks === 'number' ? body.totalMarks : existing.totalMarks,
        durationMinutes: typeof body.durationMinutes === 'number' ? body.durationMinutes : existing.durationMinutes,
        periodsCount: typeof body.periodsCount === 'number' ? body.periodsCount : existing.periodsCount,
        difficulty: typeof body.difficulty === 'string' ? body.difficulty : existing.difficulty,
        syllabusReference:
          typeof body.syllabusReference === 'string' ? body.syllabusReference : existing.syllabusReference,
        needsVerification:
          typeof body.needsVerification === 'boolean' ? body.needsVerification : existing.needsVerification,
        dueDate: typeof body.dueDate === 'string' ? body.dueDate : existing.dueDate,
        content: updatedContent,
        version: nextVersion,
        updatedAt: new Date(),
      })
      .where(eq(documents.id, id))
      .returning();

    const changeSummary =
      typeof body.changeSummary === 'string' && body.changeSummary.trim()
        ? body.changeSummary.trim()
        : 'Saved edits';

    await db.insert(documentVersions).values({
      documentId: id,
      versionNumber: nextVersion,
      title: updated.title,
      content: updated.content,
      changeSummary,
      createdBy: actor.name,
    });

    await db.insert(documentAuditLogs).values({
      documentId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: role,
      action: 'updated',
      fromStatus: existing.status,
      toStatus: existing.status,
      comments: changeSummary,
      versionNumber: nextVersion,
    });

    res.json({ document: updated });
  } catch (err) {
    console.error('Update document failed:', err);
    res.status(500).json({ error: 'Failed to update document.' });
  }
});

app.delete('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existingRows = await db.select().from(documents).where(eq(documents.id, id)).limit(1);
    if (!existingRows.length) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const existing = existingRows[0];
    const actor = req.userProfile!;
    const role = req.effectiveRole ?? actor.role;
    const isOwner = existing.authorUid === actor.uid || existing.authorId === actor.id;
    if (role !== 'admin' && !(isOwner && existing.status === 'draft')) {
      res.status(403).json({ error: 'Only draft documents owned by you or an administrator can be deleted.' });
      return;
    }
    await db.delete(documents).where(eq(documents.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete document failed:', err);
    res.status(500).json({ error: 'Failed to delete document.' });
  }
});

// Multi-level workflow transitions
app.post('/api/documents/:id/workflow', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const schema = z.object({
      action: z.enum(['submit', 'resubmit', 'review', 'request_revision', 'approve', 'finalise']),
      comments: z.string().max(2000).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid workflow action.' });
      return;
    }

    const existingRows = await db.select().from(documents).where(eq(documents.id, id)).limit(1);
    if (!existingRows.length) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const existing = existingRows[0];
    const actor = req.userProfile!;
    const role = req.effectiveRole ?? actor.role;
    const settings = await loadSettings();
    const workflowConfig: WorkflowConfig =
      (settings.workflowConfig as unknown as WorkflowConfig) ?? DEFAULT_WORKFLOW_CONFIG;

    const currentStatus = existing.status as DocStatus;
    const docType = existing.docType as DocType;
    const { action, comments } = parsed.data;

    if (!canPerformWorkflowAction(currentStatus, docType, role, action, workflowConfig)) {
      res.status(403).json({
        error: `Action "${action}" is not permitted for role "${role}" on status "${currentStatus}".`,
      });
      return;
    }

    let nextStatus: DocStatus = currentStatus;
    if (action === 'submit') nextStatus = 'submitted';
    else if (action === 'resubmit') nextStatus = 'resubmitted';
    else if (action === 'review') nextStatus = 'under_review';
    else if (action === 'request_revision') {
      if (!comments.trim()) {
        res.status(400).json({ error: 'Please include review comments when requesting revisions.' });
        return;
      }
      nextStatus = 'revision_required';
    } else if (action === 'approve') {
      const target = getNextStatusOnApprove(currentStatus, docType, role, workflowConfig);
      if (!target) {
        res.status(409).json({ error: 'No valid approval step available for this role and document status.' });
        return;
      }
      nextStatus = target;
    } else if (action === 'finalise') {
      nextStatus = 'finalised';
    }

    const [updated] = await db
      .update(documents)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(documents.id, id))
      .returning();

    await db.insert(documentAuditLogs).values({
      documentId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: role,
      action,
      fromStatus: currentStatus,
      toStatus: nextStatus,
      comments: comments.trim() || `Status updated to ${nextStatus}.`,
      versionNumber: updated.version,
    });

    res.json({ document: updated });
  } catch (err) {
    console.error('Workflow action failed:', err);
    res.status(500).json({ error: 'Failed to update workflow status.' });
  }
});

// Question Bank CRUD + Bulk CSV Import + OCR Extraction
app.get('/api/question-bank', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const { curriculum, grade, subject, questionType, difficulty, bloomLevel, search } = req.query;
    const rows = await db.select().from(questionBank).orderBy(desc(questionBank.createdAt));

    let filtered = rows;
    if (curriculum && curriculum !== 'all') filtered = filtered.filter((q) => q.curriculum === curriculum);
    if (grade && grade !== 'all') filtered = filtered.filter((q) => q.grade === grade);
    if (subject && subject !== 'all') filtered = filtered.filter((q) => q.subject === subject);
    if (questionType && questionType !== 'all') filtered = filtered.filter((q) => q.questionType === questionType);
    if (difficulty && difficulty !== 'all') filtered = filtered.filter((q) => q.difficulty === difficulty);
    if (bloomLevel && bloomLevel !== 'all') filtered = filtered.filter((q) => q.bloomLevel === bloomLevel);
    if (search && typeof search === 'string' && search.trim()) {
      const s = search.trim().toLowerCase();
      filtered = filtered.filter(
        (q) =>
          q.questionText.toLowerCase().includes(s) ||
          q.chapter.toLowerCase().includes(s) ||
          q.topic.toLowerCase().includes(s) ||
          q.questionCode.toLowerCase().includes(s),
      );
    }
    res.json({ questions: filtered });
  } catch (err) {
    console.error('Question bank list failed:', err);
    res.status(500).json({ error: 'Failed to load question bank.' });
  }
});

app.post('/api/question-bank', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const questionText = String(body.questionText ?? '').trim();
    const subject = String(body.subject ?? '').trim();
    if (!questionText || !subject) {
      res.status(400).json({ error: 'Question text and subject are required.' });
      return;
    }
    const code = await generateNextQuestionCode();
    const [created] = await db
      .insert(questionBank)
      .values({
        questionCode: code,
        curriculum: String(body.curriculum ?? 'CBSE'),
        grade: String(body.grade ?? 'Grade 10'),
        subject,
        chapter: String(body.chapter ?? ''),
        topic: String(body.topic ?? ''),
        subtopic: String(body.subtopic ?? ''),
        questionType: String(body.questionType ?? 'sa'),
        questionText,
        options: Array.isArray(body.options) ? body.options.map(String) : [],
        marks: Math.max(1, Number(body.marks) || 2),
        difficulty: ['easy', 'medium', 'difficult'].includes(String(body.difficulty))
          ? String(body.difficulty)
          : 'medium',
        bloomLevel: String(body.bloomLevel ?? 'Understand'),
        assessmentObjective: String(body.assessmentObjective ?? 'AO1: Knowledge and Understanding'),
        diagramDescription: String(body.diagramDescription ?? ''),
        answer: String(body.answer ?? ''),
        markingScheme: String(body.markingScheme ?? ''),
        sourceReference: String(body.sourceReference ?? 'School Bank'),
        createdBy: req.userProfile?.name ?? 'Faculty',
      })
      .returning();

    res.status(201).json({ question: created });
  } catch (err) {
    console.error('Add question failed:', err);
    res.status(500).json({ error: 'Failed to save question.' });
  }
});

app.post('/api/question-bank/bulk', requireAuth, async (req: AuthRequest, res) => {
  try {
    const items = Array.isArray(req.body?.questions) ? req.body.questions : [];
    if (!items.length) {
      res.status(400).json({ error: 'No questions supplied for import.' });
      return;
    }
    const inserted = [];
    for (const raw of items.slice(0, 100)) {
      const qText = String(raw.questionText ?? '').trim();
      if (!qText) continue;
      const code = await generateNextQuestionCode();
      const [row] = await db
        .insert(questionBank)
        .values({
          questionCode: code,
          curriculum: String(raw.curriculum ?? 'CBSE'),
          grade: String(raw.grade ?? 'Grade 10'),
          subject: String(raw.subject ?? 'Physics'),
          chapter: String(raw.chapter ?? ''),
          topic: String(raw.topic ?? ''),
          subtopic: String(raw.subtopic ?? ''),
          questionType: String(raw.questionType ?? 'sa'),
          questionText: qText,
          options: Array.isArray(raw.options) ? raw.options.map(String) : [],
          marks: Math.max(1, Number(raw.marks) || 2),
          difficulty: ['easy', 'medium', 'difficult'].includes(String(raw.difficulty))
            ? String(raw.difficulty)
            : 'medium',
          bloomLevel: String(raw.bloomLevel ?? 'Understand'),
          assessmentObjective: String(raw.assessmentObjective ?? 'AO1: Knowledge and Understanding'),
          diagramDescription: String(raw.diagramDescription ?? ''),
          answer: String(raw.answer ?? ''),
          markingScheme: String(raw.markingScheme ?? ''),
          sourceReference: String(raw.sourceReference ?? 'Imported'),
          createdBy: req.userProfile?.name ?? 'Faculty',
        })
        .returning();
      inserted.push(row);
    }
    res.status(201).json({ questions: inserted, count: inserted.length });
  } catch (err) {
    console.error('Bulk import failed:', err);
    res.status(500).json({ error: 'Failed to import questions.' });
  }
});

app.delete('/api/question-bank/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    await db.delete(questionBank).where(eq(questionBank.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete question failed:', err);
    res.status(500).json({ error: 'Failed to delete question.' });
  }
});

// AI Generation Endpoints
async function getAiContextGuidelines(curriculumCode: string, docType: string) {
  const settings = await loadSettings();
  const [currRows, tplRows] = await Promise.all([
    db.select().from(curricula).where(eq(curricula.code, curriculumCode)).limit(1),
    db.select().from(documentTemplates).where(eq(documentTemplates.docType, docType)),
  ]);
  const defaultTpl = tplRows.find((t) => t.isDefault) ?? tplRows[0];
  return {
    model: settings.defaultModel || 'gemini-helium',
    guidelines: [
      settings.aiGuidelines,
      currRows[0]?.guidelines ? `Curriculum (${curriculumCode}): ${currRows[0].guidelines}` : '',
      defaultTpl?.guidelines ? `School Template (${defaultTpl.name}): ${defaultTpl.guidelines}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

app.post('/api/ai/lesson-plan', requireAuth, async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const ctx = await getAiContextGuidelines(String(b.curriculum ?? 'CBSE'), 'lesson_plan');
    const prompt = `Generate a complete, school-standardised multi-period Lesson Plan in British English.
Academic Year: ${b.academicYear || '2026-27'}
Curriculum: ${b.curriculum || 'CBSE'}
Grade/Class: ${b.grade || 'Grade 10'}
Subject: ${b.subject || 'Physics'}
Term: ${b.term || 'Term 1'}
Chapter/Unit: ${b.chapter || ''}
Topic: ${b.topic || ''}
Subtopic: ${b.subtopic || ''}
Number of Teaching Periods: ${b.periodsCount || 3}
Duration per Period: ${b.periodDurationMinutes || 40} minutes
Learning Objectives: ${b.learningObjectives || 'Derived from the prescribed topic.'}
Teaching Methodology: ${b.teachingMethodology || 'Inquiry-based learning with guided practice'}
Resources: ${b.learningResources || 'Whiteboard, textbook, lab apparatus / visual aids'}

Ensure NEP 2020 alignment where CBSE applies, Bloom's Taxonomy tags, differentiated instruction, separate Teacher and Student activities, higher-order thinking questions, period-by-period timing breakdown, and teacher verification notes.`;

    const result = await generateStructuredAcademicContent({
      model: ctx.model,
      systemGuidelines: ctx.guidelines,
      prompt,
      schema: {
        type: 'object',
        properties: {
          lessonTitle: { type: 'string' },
          periodDurationMinutes: { type: 'integer' },
          learningOutcomes: { type: 'array', items: { type: 'string' } },
          previousKnowledge: { type: 'string' },
          teachingObjectives: { type: 'array', items: { type: 'string' } },
          starterActivity: { type: 'string' },
          teachingMethodology: { type: 'string' },
          teachingLearningActivities: { type: 'string' },
          teacherActivities: { type: 'string' },
          studentActivities: { type: 'string' },
          resourcesRequired: { type: 'array', items: { type: 'string' } },
          differentiatedInstruction: { type: 'string' },
          higherOrderQuestions: { type: 'array', items: { type: 'string' } },
          formativeAssessment: { type: 'string' },
          homeworkExtension: { type: 'string' },
          teacherReflection: { type: 'string' },
          expectedOutcomes: { type: 'string' },
          bloomAlignment: { type: 'array', items: { type: 'string' } },
          nepAlignment: { type: 'string' },
          periodBreakdown: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                period: { type: 'integer' },
                focus: { type: 'string' },
                activities: { type: 'string' },
                timing: { type: 'string' },
              },
              required: ['period', 'focus', 'activities', 'timing'],
            },
          },
          verificationNotes: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'lessonTitle',
          'learningOutcomes',
          'previousKnowledge',
          'teachingObjectives',
          'starterActivity',
          'teachingMethodology',
          'teacherActivities',
          'studentActivities',
          'differentiatedInstruction',
          'higherOrderQuestions',
          'formativeAssessment',
          'homeworkExtension',
          'expectedOutcomes',
          'periodBreakdown',
          'verificationNotes',
        ],
      },
    });
    res.json({ content: result });
  } catch (err) {
    console.error('AI lesson plan error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate lesson plan.' });
  }
});

app.post('/api/ai/lesson-notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const ctx = await getAiContextGuidelines(String(b.curriculum ?? 'CBSE'), 'lesson_notes');
    const prompt = `Generate comprehensive, age-appropriate, student-friendly Lesson Notes in British English.
Curriculum: ${b.curriculum || 'CBSE'}
Grade/Class: ${b.grade || 'Grade 10'}
Subject: ${b.subject || 'Physics'}
Chapter: ${b.chapter || ''}
Topic: ${b.topic || ''}
Subtopic: ${b.subtopic || ''}
Syllabus Reference Supplied by Teacher: ${b.syllabusReference || 'None supplied — do not invent reference numbers.'}
Learning Objectives: ${b.learningObjectives || ''}
Extra Teacher Guidance: ${b.extraInstruction || ''}

Subject-specific expectations:
- Mathematics: step-by-step solutions, worked examples, practice problems.
- Physics: formulae, SI units, labelled diagram guides, numerical problems.
- Chemistry: balanced equations with state symbols, reactions, examples.
- Biology: labelled diagram terminology and biological processes.
- Languages: vocabulary, grammar, comprehension, and writing exercises.`;

    const result = await generateStructuredAcademicContent({
      model: ctx.model,
      systemGuidelines: ctx.guidelines,
      prompt,
      schema: {
        type: 'object',
        properties: {
          topicIntroduction: { type: 'string' },
          conceptExplanation: { type: 'string' },
          keyTerminology: {
            type: 'array',
            items: {
              type: 'object',
              properties: { term: { type: 'string' }, definition: { type: 'string' } },
              required: ['term', 'definition'],
            },
          },
          detailedExplanations: { type: 'string' },
          examples: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                body: { type: 'string' },
                solution: { type: 'string' },
              },
              required: ['title', 'body'],
            },
          },
          derivationsOrEquations: { type: 'string' },
          diagramDescriptions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                labels: { type: 'array', items: { type: 'string' } },
                explanation: { type: 'string' },
              },
              required: ['title', 'labels', 'explanation'],
            },
          },
          realWorldApplications: { type: 'array', items: { type: 'string' } },
          importantPoints: { type: 'array', items: { type: 'string' } },
          summary: { type: 'string' },
          knowledgeCheckQuestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: { question: { type: 'string' }, answer: { type: 'string' } },
              required: ['question', 'answer'],
            },
          },
          practiceQuestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                marks: { type: 'integer' },
                type: { type: 'string' },
                answer: { type: 'string' },
              },
              required: ['question', 'marks', 'type', 'answer'],
            },
          },
          verificationNotes: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'topicIntroduction',
          'conceptExplanation',
          'keyTerminology',
          'detailedExplanations',
          'examples',
          'summary',
          'knowledgeCheckQuestions',
          'practiceQuestions',
          'verificationNotes',
        ],
      },
    });
    res.json({
      content: {
        ...(result as Record<string, unknown>),
        uploadedReferences: b.uploadedReferences ?? [],
      },
    });
  } catch (err) {
    console.error('AI lesson notes error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate lesson notes.' });
  }
});

app.post('/api/ai/worksheet', requireAuth, async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const ctx = await getAiContextGuidelines(String(b.curriculum ?? 'CBSE'), 'worksheet');
    const qTypes = Array.isArray(b.questionTypes) && b.questionTypes.length
      ? b.questionTypes.join(', ')
      : 'mcq, sa, application, hots';

    const prompt = `Generate a standardised academic Worksheet with a complete Teacher Answer Key and Marking Scheme in British English.
Curriculum: ${b.curriculum || 'CBSE'}
Grade: ${b.grade || 'Grade 10'}
Subject: ${b.subject || 'Physics'}
Chapter: ${b.chapter || ''}
Topic: ${b.topic || ''}
Learning Outcomes: ${b.learningOutcomes || ''}
Difficulty Level: ${b.difficulty || 'medium'}
Number of Questions: ${b.questionCount || 5}
Total Marks (must sum EXACTLY to this): ${b.totalMarks || 15}
Time Allocation: ${b.durationMinutes || 30} minutes
Requested Question Types: ${qTypes}

Make sure every question is unique, mapped to Bloom's Taxonomy, includes exact marks, and the sum of marks equals ${b.totalMarks || 15}.`;

    const result = await generateStructuredAcademicContent({
      model: ctx.model,
      systemGuidelines: ctx.guidelines,
      prompt,
      schema: {
        type: 'object',
        properties: {
          instructions: { type: 'string' },
          learningOutcomes: { type: 'array', items: { type: 'string' } },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                numberLabel: { type: 'string' },
                questionType: { type: 'string' },
                questionText: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                marks: { type: 'integer' },
                difficulty: { type: 'string' },
                bloomLevel: { type: 'string' },
                chapter: { type: 'string' },
                diagramNote: { type: 'string' },
                answer: { type: 'string' },
                markingScheme: { type: 'string' },
              },
              required: ['id', 'numberLabel', 'questionType', 'questionText', 'marks', 'difficulty', 'bloomLevel', 'answer', 'markingScheme'],
            },
          },
          examinerNotes: { type: 'string' },
          verificationNotes: { type: 'array', items: { type: 'string' } },
        },
        required: ['instructions', 'learningOutcomes', 'questions', 'examinerNotes', 'verificationNotes'],
      },
    });
    res.json({ content: result });
  } catch (err) {
    console.error('AI worksheet error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate worksheet.' });
  }
});

app.post('/api/ai/question-paper', requireAuth, async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const ctx = await getAiContextGuidelines(String(b.curriculum ?? 'CBSE'), 'question_paper');
    const prompt = `Generate a formal sectioned Examination Question Paper with complete Answer Key, step-by-step solutions, and Examiner Instructions in British English.
Examination Name: ${b.examName || 'Term Assessment'}
Curriculum: ${b.curriculum || 'CBSE'}
Grade: ${b.grade || 'Grade 10'}
Subject: ${b.subject || 'Physics'}
Term: ${b.term || 'Term 1'}
Duration: ${b.durationMinutes || 60} minutes
Maximum Marks (MUST SUM EXACTLY TO): ${b.totalMarks || 25}
Chapters / Syllabus Coverage: ${b.syllabusCoverage || b.chapter || ''}
Difficulty Distribution (%): Easy ${b.easyPct ?? 30}%, Medium ${b.mediumPct ?? 50}%, Difficult ${b.difficultPct ?? 20}%
Pattern Instructions: ${b.pattern || 'Section A (MCQ 1m), Section B (Short Answer 3m), Section C (Long Answer / Case Study / Numerical 5-6m with internal choice)'}

Number questions sequentially across ALL sections (1, 2, 3, ...). Avoid duplicate questions. Include alternative acceptable answers in marking schemes where relevant.`;

    const result = await generateStructuredAcademicContent<QuestionPaperContent>({
      model: ctx.model,
      systemGuidelines: ctx.guidelines,
      prompt,
      schema: {
        type: 'object',
        properties: {
          examName: { type: 'string' },
          generalInstructions: { type: 'array', items: { type: 'string' } },
          syllabusCoverage: { type: 'array', items: { type: 'string' } },
          examinerInstructions: { type: 'string' },
          difficultyTarget: {
            type: 'object',
            properties: {
              easy: { type: 'integer' },
              medium: { type: 'integer' },
              difficult: { type: 'integer' },
            },
            required: ['easy', 'medium', 'difficult'],
          },
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                title: { type: 'string' },
                instructions: { type: 'string' },
                questions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      numberLabel: { type: 'string' },
                      questionType: { type: 'string' },
                      questionText: { type: 'string' },
                      options: { type: 'array', items: { type: 'string' } },
                      internalChoice: { type: 'string' },
                      marks: { type: 'integer' },
                      difficulty: { type: 'string' },
                      bloomLevel: { type: 'string' },
                      assessmentObjective: { type: 'string' },
                      chapter: { type: 'string' },
                      answer: { type: 'string' },
                      markingScheme: { type: 'string' },
                      alternativeAnswers: { type: 'string' },
                    },
                    required: [
                      'id',
                      'numberLabel',
                      'questionType',
                      'questionText',
                      'marks',
                      'difficulty',
                      'bloomLevel',
                      'chapter',
                      'answer',
                      'markingScheme',
                    ],
                  },
                },
              },
              required: ['id', 'label', 'title', 'instructions', 'questions'],
            },
          },
          verificationNotes: { type: 'array', items: { type: 'string' } },
        },
        required: ['examName', 'generalInstructions', 'syllabusCoverage', 'examinerInstructions', 'sections', 'verificationNotes'],
      },
    });
    res.json({
      content: result,
      verification: verifyQuestionPaper(result, Number(b.totalMarks) || 25),
    });
  } catch (err) {
    console.error('AI question paper error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate question paper.' });
  }
});

app.post('/api/ai/regenerate-section', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { docType, sectionName, contextSummary, currentValue, instruction, curriculum } = req.body;
    const ctx = await getAiContextGuidelines(String(curriculum ?? 'CBSE'), String(docType ?? 'lesson_plan'));
    const out = await regenerateSingleSection({
      docType: String(docType ?? 'lesson_plan'),
      sectionName: String(sectionName ?? 'Section'),
      contextSummary: String(contextSummary ?? ''),
      currentValue: String(currentValue ?? ''),
      instruction: instruction ? String(instruction) : undefined,
      systemGuidelines: ctx.guidelines,
    });
    res.json(out);
  } catch (err) {
    console.error('Regenerate section failed:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to regenerate section.' });
  }
});

app.post('/api/ai/ocr-extract', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { base64Data, mimeType, curriculum, grade, subject } = req.body;
    if (!base64Data || !mimeType) {
      res.status(400).json({ error: 'Uploaded file data and MIME type are required.' });
      return;
    }
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(String(mimeType))) {
      res.status(400).json({ error: 'Supported OCR file types are PDF, PNG, JPEG, and WebP.' });
      return;
    }
    const out = await extractQuestionsFromUploadedFile({
      base64Data: String(base64Data),
      mimeType: String(mimeType),
      curriculum: String(curriculum ?? 'CBSE'),
      grade: String(grade ?? 'Grade 10'),
      subject: String(subject ?? 'Physics'),
    });
    res.json(out);
  } catch (err) {
    console.error('OCR extraction failed:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to extract questions from uploaded document.' });
  }
});

// Admin & Curriculum / Templates / Users / Settings Endpoints
app.get('/api/users', requireAuth, requireRole('admin', 'principal', 'academic_director', 'hod'), async (_req, res) => {
  try {
    const [uRows, dRows] = await Promise.all([
      db.select().from(users).orderBy(users.name),
      db.select().from(departments),
    ]);
    const deptById = new Map(dRows.map((d) => [d.id, d.name]));
    res.json({
      users: uRows.map((u) => ({
        ...u,
        departmentName: u.departmentId ? deptById.get(u.departmentId) ?? null : null,
      })),
    });
  } catch (err) {
    console.error('Users list failed:', err);
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

app.put('/api/users/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const body = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body.role === 'string' && isValidRole(body.role)) updates.role = body.role;
    if (typeof body.designation === 'string') updates.designation = body.designation;
    if (typeof body.active === 'boolean') updates.active = body.active;
    if (body.departmentId === null || typeof body.departmentId === 'number') {
      updates.departmentId = body.departmentId;
    }
    if (Array.isArray(body.assignedSubjects)) updates.assignedSubjects = body.assignedSubjects.map(String);
    if (Array.isArray(body.assignedGrades)) updates.assignedGrades = body.assignedGrades.map(String);

    const [updated] = await db.update(users).set(updates).where(eq(users.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated });
  } catch (err) {
    console.error('Update user failed:', err);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

app.post('/api/curricula', requireAuth, requireRole('admin', 'academic_director'), async (req, res) => {
  try {
    const { code, name, country, description, guidelines } = req.body;
    if (!code || !name) {
      res.status(400).json({ error: 'Curriculum code and name are required.' });
      return;
    }
    const [created] = await db
      .insert(curricula)
      .values({
        code: String(code).toUpperCase().trim(),
        name: String(name).trim(),
        country: String(country ?? 'International'),
        description: String(description ?? ''),
        guidelines: String(guidelines ?? ''),
      })
      .returning();
    res.status(201).json({ curriculum: created });
  } catch (err) {
    console.error('Create curriculum failed:', err);
    res.status(500).json({ error: 'Failed to create curriculum.' });
  }
});

app.post('/api/subjects', requireAuth, requireRole('admin', 'academic_director'), async (req, res) => {
  try {
    const { name, code, departmentId, curriculumId, grades, syllabusSummary } = req.body;
    if (!name || !code) {
      res.status(400).json({ error: 'Subject name and code are required.' });
      return;
    }
    const [created] = await db
      .insert(subjects)
      .values({
        name: String(name).trim(),
        code: String(code).toUpperCase().trim(),
        departmentId: departmentId ? Number(departmentId) : null,
        curriculumId: curriculumId ? Number(curriculumId) : null,
        grades: Array.isArray(grades) ? grades.map(String) : ['Grade 9', 'Grade 10'],
        syllabusSummary: String(syllabusSummary ?? ''),
      })
      .returning();
    res.status(201).json({ subject: created });
  } catch (err) {
    console.error('Create subject failed:', err);
    res.status(500).json({ error: 'Failed to create subject.' });
  }
});

app.post('/api/academic-years', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { label, startDate, endDate, isCurrent, terms } = req.body;
    if (!label || !startDate || !endDate) {
      res.status(400).json({ error: 'Academic year label and dates are required.' });
      return;
    }
    const [created] = await db
      .insert(academicYears)
      .values({
        label: String(label).trim(),
        startDate: String(startDate),
        endDate: String(endDate),
        isCurrent: Boolean(isCurrent),
        terms: Array.isArray(terms) ? terms : [],
      })
      .returning();
    res.status(201).json({ academicYear: created });
  } catch (err) {
    console.error('Create academic year failed:', err);
    res.status(500).json({ error: 'Failed to create academic year.' });
  }
});

app.post('/api/templates', requireAuth, requireRole('admin', 'academic_director', 'hod'), async (req: AuthRequest, res) => {
  try {
    const { name, docType, curriculumId, subjectId, description, guidelines, sectionsJson, isDefault } = req.body;
    if (!name || !docType) {
      res.status(400).json({ error: 'Template name and document type are required.' });
      return;
    }
    const [created] = await db
      .insert(documentTemplates)
      .values({
        name: String(name).trim(),
        docType: String(docType),
        curriculumId: curriculumId ? Number(curriculumId) : null,
        subjectId: subjectId ? Number(subjectId) : null,
        description: String(description ?? ''),
        guidelines: String(guidelines ?? ''),
        sectionsJson: Array.isArray(sectionsJson) ? sectionsJson.map(String) : [],
        isDefault: Boolean(isDefault),
        updatedBy: req.userProfile?.name ?? 'Academic Office',
      })
      .returning();
    res.status(201).json({ template: created });
  } catch (err) {
    console.error('Create template failed:', err);
    res.status(500).json({ error: 'Failed to save template.' });
  }
});

app.put('/api/templates/:id', requireAuth, requireRole('admin', 'academic_director', 'hod'), async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { name, description, guidelines, sectionsJson, isDefault } = req.body;
    const [updated] = await db
      .update(documentTemplates)
      .set({
        ...(name ? { name: String(name).trim() } : {}),
        ...(description !== undefined ? { description: String(description) } : {}),
        ...(guidelines !== undefined ? { guidelines: String(guidelines) } : {}),
        ...(Array.isArray(sectionsJson) ? { sectionsJson: sectionsJson.map(String) } : {}),
        ...(typeof isDefault === 'boolean' ? { isDefault } : {}),
        updatedBy: req.userProfile?.name ?? 'Academic Office',
        updatedAt: new Date(),
      })
      .where(eq(documentTemplates.id, id))
      .returning();
    res.json({ template: updated });
  } catch (err) {
    console.error('Update template failed:', err);
    res.status(500).json({ error: 'Failed to update template.' });
  }
});

app.put('/api/settings', requireAuth, requireRole('admin', 'principal'), async (req, res) => {
  try {
    const current = await loadSettings();
    const { schoolName, academicMotto, defaultLanguage, defaultCurriculum, defaultModel, workflowConfig, aiGuidelines } = req.body;
    const [updated] = await db
      .update(systemSettings)
      .set({
        schoolName: typeof schoolName === 'string' && schoolName.trim() ? schoolName.trim() : current.schoolName,
        academicMotto: typeof academicMotto === 'string' ? academicMotto : current.academicMotto,
        defaultLanguage: typeof defaultLanguage === 'string' ? defaultLanguage : current.defaultLanguage,
        defaultCurriculum: typeof defaultCurriculum === 'string' ? defaultCurriculum : current.defaultCurriculum,
        defaultModel: typeof defaultModel === 'string' ? defaultModel : current.defaultModel,
        workflowConfig: workflowConfig && typeof workflowConfig === 'object' ? workflowConfig : current.workflowConfig,
        aiGuidelines: typeof aiGuidelines === 'string' ? aiGuidelines : current.aiGuidelines,
        updatedAt: new Date(),
      })
      .where(eq(systemSettings.id, current.id))
      .returning();
    res.json({ settings: updated });
  } catch (err) {
    console.error('Update settings failed:', err);
    res.status(500).json({ error: 'Failed to save system settings.' });
  }
});

// Mount Vite in dev, serve static dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SyllabusDesk server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
