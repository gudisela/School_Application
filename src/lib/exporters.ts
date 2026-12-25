import { Document, HeadingLevel, Packer, Paragraph, TextRun, BorderStyle } from 'docx';
import { jsPDF } from 'jspdf';
import type {
  DocumentRecord,
  LessonNotesContent,
  LessonPlanContent,
  QuestionPaperContent,
  WorksheetContent,
} from '../shared/types.ts';
import { DOC_TYPE_LABELS, STATUS_LABELS } from '../shared/academicLogic.ts';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildTextLines(doc: DocumentRecord, includeAnswers: boolean): Array<{ heading?: boolean; text: string }> {
  const lines: Array<{ heading?: boolean; text: string }> = [
    { heading: true, text: doc.title },
    {
      text: `${DOC_TYPE_LABELS[doc.docType]} | ${doc.docCode} | Status: ${STATUS_LABELS[doc.status]} | Version ${doc.version}`,
    },
    {
      text: `${doc.curriculum} | ${doc.grade} | ${doc.subject} | ${doc.academicYear} ${doc.term}`,
    },
    { text: `Author: ${doc.authorName}${doc.syllabusReference ? ` | Ref: ${doc.syllabusReference}` : ''}` },
  ];

  if (doc.docType === 'lesson_plan') {
    const c = doc.content as unknown as LessonPlanContent;
    lines.push({ heading: true, text: 'Learning Outcomes' });
    (c.learningOutcomes ?? []).forEach((item) => lines.push({ text: `• ${item}` }));
    lines.push({ heading: true, text: 'Previous Knowledge' });
    lines.push({ text: c.previousKnowledge || '' });
    lines.push({ heading: true, text: 'Teaching & Learning Objectives' });
    (c.teachingObjectives ?? []).forEach((item) => lines.push({ text: `• ${item}` }));
    lines.push({ heading: true, text: 'Introduction / Starter Activity' });
    lines.push({ text: c.starterActivity || '' });
    lines.push({ heading: true, text: 'Teaching Methodology' });
    lines.push({ text: c.teachingMethodology || '' });
    lines.push({ heading: true, text: 'Teacher Activities' });
    lines.push({ text: c.teacherActivities || '' });
    lines.push({ heading: true, text: 'Student Activities' });
    lines.push({ text: c.studentActivities || '' });
    lines.push({ heading: true, text: 'Differentiated Instruction' });
    lines.push({ text: c.differentiatedInstruction || '' });
    lines.push({ heading: true, text: 'Higher-Order Thinking Questions' });
    (c.higherOrderQuestions ?? []).forEach((item, i) => lines.push({ text: `${i + 1}. ${item}` }));
    lines.push({ heading: true, text: 'Formative Assessment' });
    lines.push({ text: c.formativeAssessment || '' });
    lines.push({ heading: true, text: 'Homework / Extension Activity' });
    lines.push({ text: c.homeworkExtension || '' });
    lines.push({ heading: true, text: 'Expected Outcomes & Reflection' });
    lines.push({ text: c.expectedOutcomes || '' });
    if (c.teacherReflection) lines.push({ text: `Reflection: ${c.teacherReflection}` });
    if (c.periodBreakdown?.length) {
      lines.push({ heading: true, text: 'Period Breakdown' });
      c.periodBreakdown.forEach((p) =>
        lines.push({ text: `Period ${p.period} (${p.timing}) — ${p.focus}: ${p.activities}` }),
      );
    }
  } else if (doc.docType === 'lesson_notes') {
    const c = doc.content as unknown as LessonNotesContent;
    lines.push({ heading: true, text: '1. Topic Introduction' });
    lines.push({ text: c.topicIntroduction || '' });
    lines.push({ heading: true, text: '2. Concept Explanation' });
    lines.push({ text: c.conceptExplanation || '' });
    if (c.keyTerminology?.length) {
      lines.push({ heading: true, text: '3. Key Terminology' });
      c.keyTerminology.forEach((k) => lines.push({ text: `• ${k.term}: ${k.definition}` }));
    }
    lines.push({ heading: true, text: '4. Detailed Explanations' });
    lines.push({ text: c.detailedExplanations || '' });
    if (c.derivationsOrEquations) {
      lines.push({ heading: true, text: '5. Formulae / Equations / Derivations' });
      lines.push({ text: c.derivationsOrEquations });
    }
    if (c.examples?.length) {
      lines.push({ heading: true, text: '6. Worked Examples' });
      c.examples.forEach((ex) => {
        lines.push({ text: `${ex.title}: ${ex.body}` });
        if (ex.solution) lines.push({ text: `Solution: ${ex.solution}` });
      });
    }
    if (c.realWorldApplications?.length) {
      lines.push({ heading: true, text: '7. Real-World Applications' });
      c.realWorldApplications.forEach((a) => lines.push({ text: `• ${a}` }));
    }
    lines.push({ heading: true, text: '8. Summary' });
    lines.push({ text: c.summary || '' });
    if (c.practiceQuestions?.length) {
      lines.push({ heading: true, text: '9. Practice Questions' });
      c.practiceQuestions.forEach((q, i) => {
        lines.push({ text: `${i + 1}. [${q.marks}m] ${q.question}` });
        if (includeAnswers && q.answer) lines.push({ text: `Answer: ${q.answer}` });
      });
    }
  } else if (doc.docType === 'worksheet') {
    const c = doc.content as unknown as WorksheetContent;
    lines.push({
      text: `Total Marks: ${doc.totalMarks ?? 0} | Duration: ${doc.durationMinutes ?? 30} min | Version: ${includeAnswers ? 'Teacher Marking Key' : 'Student Copy'}`,
    });
    lines.push({ heading: true, text: 'Instructions' });
    lines.push({ text: c.instructions || '' });
    lines.push({ heading: true, text: 'Questions' });
    (c.questions ?? []).forEach((q) => {
      lines.push({ text: `Q${q.numberLabel}. ${q.questionText}  [${q.marks} marks]` });
      if (q.options?.length) {
        q.options.forEach((opt, i) => lines.push({ text: `   (${String.fromCharCode(65 + i)}) ${opt}` }));
      }
      if (includeAnswers) {
        lines.push({ text: `   Answer: ${q.answer}` });
        if (q.markingScheme) lines.push({ text: `   Marking Scheme: ${q.markingScheme}` });
      }
    });
  } else if (doc.docType === 'question_paper') {
    const c = doc.content as unknown as QuestionPaperContent;
    lines.push({
      text: `Maximum Marks: ${doc.totalMarks ?? 0} | Duration: ${doc.durationMinutes ?? 60} min | Copy: ${includeAnswers ? 'Answer Key & Marking Scheme' : 'Examination Paper'}`,
    });
    lines.push({ heading: true, text: 'General Instructions' });
    (c.generalInstructions ?? []).forEach((inst, i) => lines.push({ text: `${i + 1}. ${inst}` }));
    (c.sections ?? []).forEach((sec) => {
      lines.push({ heading: true, text: `${sec.label}: ${sec.title}` });
      if (sec.instructions) lines.push({ text: sec.instructions });
      sec.questions.forEach((q) => {
        lines.push({ text: `Q${q.numberLabel}. ${q.questionText}  [${q.marks} marks]` });
        if (q.options?.length) {
          q.options.forEach((opt, i) => lines.push({ text: `   (${String.fromCharCode(65 + i)}) ${opt}` }));
        }
        if (q.internalChoice) {
          lines.push({ text: `   ${q.internalChoice}` });
        }
        if (includeAnswers) {
          lines.push({ text: `   Answer: ${q.answer}` });
          lines.push({ text: `   Marking Scheme: ${q.markingScheme}` });
          if (q.alternativeAnswers) lines.push({ text: `   Acceptable Alternatives: ${q.alternativeAnswers}` });
        }
      });
    });
    if (includeAnswers && c.examinerInstructions) {
      lines.push({ heading: true, text: 'Examiner Instructions' });
      lines.push({ text: c.examinerInstructions });
    }
  }

  return lines;
}

export async function exportDocumentToDocx(doc: DocumentRecord, includeAnswers = true) {
  const lines = buildTextLines(doc, includeAnswers);
  const children: Paragraph[] = lines.map((line, index) => {
    if (index === 0) {
      return new Paragraph({
        text: line.text,
        heading: HeadingLevel.TITLE,
        spacing: { after: 160 },
      });
    }
    if (line.heading) {
      return new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 220, after: 80 },
        border: {
          bottom: { color: 'DCE4DE', space: 4, style: BorderStyle.SINGLE, size: 6 },
        },
        children: [new TextRun({ text: line.text, bold: true, color: '1F6E43' })],
      });
    }
    return new Paragraph({
      spacing: { after: 80 },
      children: [new TextRun({ text: line.text, size: 21 })],
    });
  });

  const wordDoc = new Document({
    sections: [{ properties: {}, children }],
  });
  const blob = await Packer.toBlob(wordDoc);
  const suffix = includeAnswers ? 'full' : 'student';
  downloadBlob(blob, `${doc.docCode}-${suffix}.docx`);
}

export function exportDocumentToPdf(doc: DocumentRecord, includeAnswers = true) {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const lines = buildTextLines(doc, includeAnswers);

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 44) {
      pdf.addPage();
      y = 48;
    }
  };

  lines.forEach((line, idx) => {
    if (idx === 0) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(17);
      pdf.setTextColor(22, 33, 25);
      const wrapped = pdf.splitTextToSize(line.text, maxWidth);
      ensureSpace(wrapped.length * 22);
      pdf.text(wrapped, margin, y);
      y += wrapped.length * 22 + 4;
      return;
    }

    if (line.heading) {
      y += 10;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11.5);
      pdf.setTextColor(31, 110, 67);
      ensureSpace(22);
      pdf.text(line.text, margin, y);
      pdf.setDrawColor(220, 228, 222);
      pdf.line(margin, y + 4, pageWidth - margin, y + 4);
      y += 16;
      return;
    }

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(40, 52, 44);
    const wrapped = pdf.splitTextToSize(line.text || ' ', maxWidth);
    ensureSpace(wrapped.length * 14 + 4);
    pdf.text(wrapped, margin, y);
    y += wrapped.length * 14 + 3;
  });

  const suffix = includeAnswers ? 'full' : 'student';
  pdf.save(`${doc.docCode}-${suffix}.pdf`);
}
