import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPerformWorkflowAction,
  DEFAULT_WORKFLOW_CONFIG,
  getNextStatusOnApprove,
  getRequiredApprovalStages,
  parseCsvQuestions,
  verifyQuestionPaper,
} from './academicLogic';
import type { QuestionPaperContent } from './types';

test('workflow transitions for lesson plan finish after HOD approval', () => {
  const next = getNextStatusOnApprove('submitted', 'lesson_plan', 'hod', DEFAULT_WORKFLOW_CONFIG);
  assert.equal(next, 'finalised');
  assert.equal(
    getRequiredApprovalStages('lesson_plan', DEFAULT_WORKFLOW_CONFIG).includes('Principal'),
    false,
  );
});

test('workflow transitions for question paper require HOD -> Academic Director -> Principal', () => {
  assert.equal(
    getNextStatusOnApprove('submitted', 'question_paper', 'hod', DEFAULT_WORKFLOW_CONFIG),
    'hod_approved',
  );
  assert.equal(
    getNextStatusOnApprove('hod_approved', 'question_paper', 'teacher', DEFAULT_WORKFLOW_CONFIG),
    null,
  );
  assert.equal(
    getNextStatusOnApprove('hod_approved', 'question_paper', 'academic_director', DEFAULT_WORKFLOW_CONFIG),
    'director_approved',
  );
  assert.equal(
    getNextStatusOnApprove('director_approved', 'question_paper', 'principal', DEFAULT_WORKFLOW_CONFIG),
    'finalised',
  );
});

test('canPerformWorkflowAction blocks invalid role transitions', () => {
  assert.equal(canPerformWorkflowAction('draft', 'worksheet', 'teacher', 'submit'), true);
  assert.equal(canPerformWorkflowAction('submitted', 'worksheet', 'teacher', 'approve'), false);
  assert.equal(canPerformWorkflowAction('submitted', 'worksheet', 'hod', 'request_revision'), true);
  assert.equal(canPerformWorkflowAction('revision_required', 'worksheet', 'teacher', 'resubmit'), true);
});

test('verifyQuestionPaper validates total marks, numbering, and detects duplicates', () => {
  const samplePaper: QuestionPaperContent = {
    examName: 'Mid-Term Physics',
    generalInstructions: ['Answer all questions.'],
    syllabusCoverage: ['Light – Reflection and Refraction'],
    examinerInstructions: 'Award method marks.',
    difficultyTarget: { easy: 30, medium: 50, difficult: 20 },
    verificationNotes: [],
    sections: [
      {
        id: 'sec-a',
        label: 'Section A',
        title: 'Multiple Choice',
        instructions: '1 mark each',
        questions: [
          {
            id: 'q1',
            numberLabel: '1',
            questionType: 'mcq',
            questionText: 'What is the SI unit of refractive index?',
            marks: 2,
            difficulty: 'easy',
            bloomLevel: 'Remember',
            chapter: 'Light',
            answer: 'No unit',
            markingScheme: '2 marks for stating dimensionless quantity',
          },
          {
            id: 'q2',
            numberLabel: '2',
            questionType: 'sa',
            questionText: 'State Snell’s law of refraction with formula.',
            marks: 3,
            difficulty: 'medium',
            bloomLevel: 'Understand',
            chapter: 'Light',
            answer: 'n1 sin i = n2 sin r',
            markingScheme: '1 mark statement, 2 marks formula',
          },
        ],
      },
    ],
  };

  const okReport = verifyQuestionPaper(samplePaper, 5);
  assert.equal(okReport.isValid, true);
  assert.equal(okReport.totalMarksCalculated, 5);
  assert.equal(okReport.numberingSequential, true);
  assert.equal(okReport.duplicateQuestions.length, 0);

  const dupPaper: QuestionPaperContent = {
    ...samplePaper,
    sections: [
      {
        ...samplePaper.sections[0],
        questions: [
          samplePaper.sections[0].questions[0],
          {
            ...samplePaper.sections[0].questions[0],
            id: 'q3',
            numberLabel: '4',
            marks: 2,
          },
        ],
      },
    ],
  };

  const badReport = verifyQuestionPaper(dupPaper, 10);
  assert.equal(badReport.isValid, false);
  assert.equal(badReport.marksMatch, false);
  assert.equal(badReport.numberingSequential, false);
  assert.equal(badReport.duplicateQuestions.length, 1);
});

test('parseCsvQuestions parses quoted CSV rows with defaults', () => {
  const csv = [
    'question_text,marks,difficulty,bloom_level,question_type,options,answer',
    '"Define Ohm\'s law, and state its unit.",3,medium,Understand,sa,,V = IR; Ohm',
    '"Which particle carries negative charge?",1,easy,Remember,mcq,"Proton|Electron|Neutron|Positron",Electron',
  ].join('\n');

  const parsed = parseCsvQuestions(csv, {
    curriculum: 'CBSE',
    grade: 'Grade 10',
    subject: 'Physics',
  });

  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].marks, 3);
  assert.equal(parsed[0].curriculum, 'CBSE');
  assert.equal(parsed[1].options.length, 4);
  assert.equal(parsed[1].bloomLevel, 'Remember');
});
