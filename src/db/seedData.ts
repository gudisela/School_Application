import { sql } from 'drizzle-orm';
import { db } from './index.ts';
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
} from './schema.ts';

let seedPromise: Promise<void> | null = null;
let seededDone = false;

export async function ensureSeeded(): Promise<void> {
  if (seededDone) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const existingDepts = await db.select({ count: sql<number>`count(*)::int` }).from(departments);
      if ((existingDepts[0]?.count ?? 0) > 0) {
        seededDone = true;
        return;
      }

      const insertedDepts = await db
        .insert(departments)
        .values([
          {
            name: 'Science',
            code: 'SCI',
            headName: 'Dr. Meera Nair',
            description: 'Physics, Chemistry, Biology, and Integrated Laboratory Sciences.',
          },
          {
            name: 'Mathematics',
            code: 'MAT',
            headName: 'Mr. Rajesh Kulkarni',
            description: 'Pure Mathematics, Applied Algebra, Geometry, and Statistics.',
          },
          {
            name: 'English & Languages',
            code: 'ENG',
            headName: 'Ms. Hannah Clarke',
            description: 'English Language, Literature, Comprehension, and Modern Languages.',
          },
          {
            name: 'Humanities',
            code: 'HUM',
            headName: 'Mr. David Okafor',
            description: 'History, Geography, Economics, and Citizenship Studies.',
          },
        ])
        .returning();

      const deptMap = Object.fromEntries(insertedDepts.map((d) => [d.code, d.id]));

      const insertedYears = await db
        .insert(academicYears)
        .values([
          {
            label: '2026-27',
            startDate: '2026-04-01',
            endDate: '2027-03-31',
            isCurrent: true,
            terms: [
              { name: 'Term 1', startDate: '2026-04-01', endDate: '2026-09-30' },
              { name: 'Term 2', startDate: '2026-10-01', endDate: '2027-03-31' },
            ],
          },
          {
            label: '2025-26',
            startDate: '2025-04-01',
            endDate: '2026-03-31',
            isCurrent: false,
            terms: [
              { name: 'Term 1', startDate: '2025-04-01', endDate: '2025-09-30' },
              { name: 'Term 2', startDate: '2025-10-01', endDate: '2026-03-31' },
            ],
          },
        ])
        .returning();

      const currentYearId = insertedYears[0].id;

      const insertedCurricula = await db
        .insert(curricula)
        .values([
          {
            code: 'CBSE',
            name: 'Central Board of Secondary Education',
            country: 'India',
            description: 'Competency-focused national curriculum aligned with NEP 2020 principles.',
            guidelines: 'Include assertion-reasoning, case-study questions, and competency-based outcomes aligned with NEP 2020.',
          },
          {
            code: 'ICSE',
            name: 'Indian Certificate of Secondary Education',
            country: 'India',
            description: 'Comprehensive analytical framework emphasising depth of understanding and language clarity.',
            guidelines: 'Emphasise structured answers, derivations, accurate scientific terminology, and balanced essay writing.',
          },
          {
            code: 'IGCSE',
            name: 'Cambridge IGCSE',
            country: 'International',
            description: 'Internationally recognised qualification fostering inquiry, analysis, and problem-solving.',
            guidelines: 'Map questions to AO1 Knowledge, AO2 Handling Information, and AO3 Experimental/Investigation skills.',
          },
          {
            code: 'CAMBRIDGE_LS',
            name: 'Cambridge Lower Secondary',
            country: 'International',
            description: 'Foundational secondary framework supporting progression into Cambridge Upper Secondary.',
            guidelines: 'Use enquiry-led starter activities, visual explanations, and age-appropriate formative checkpoints.',
          },
        ])
        .returning();

      const currMap = Object.fromEntries(insertedCurricula.map((c) => [c.code, c.id]));

      const insertedSubjects = await db
        .insert(subjects)
        .values([
          {
            name: 'Physics',
            code: 'PHY',
            departmentId: deptMap['SCI'],
            curriculumId: currMap['CBSE'],
            grades: ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
            syllabusSummary: 'Optics, Electricity, Magnetism, Motion, Force and Laws of Motion, Energy.',
          },
          {
            name: 'Chemistry',
            code: 'CHE',
            departmentId: deptMap['SCI'],
            curriculumId: currMap['IGCSE'],
            grades: ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
            syllabusSummary: 'Stoichiometry, Chemical Reactions, Acids Bases and Salts, Organic Chemistry.',
          },
          {
            name: 'Biology',
            code: 'BIO',
            departmentId: deptMap['SCI'],
            curriculumId: currMap['ICSE'],
            grades: ['Grade 8', 'Grade 9', 'Grade 10'],
            syllabusSummary: 'Cell Structure, Life Processes, Genetics, Human Physiology, Ecology.',
          },
          {
            name: 'Mathematics',
            code: 'MATH',
            departmentId: deptMap['MAT'],
            curriculumId: currMap['CBSE'],
            grades: ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10'],
            syllabusSummary: 'Real Numbers, Quadratic Equations, Trigonometry, Coordinate Geometry, Statistics.',
          },
          {
            name: 'English Language',
            code: 'ENGL',
            departmentId: deptMap['ENG'],
            curriculumId: currMap['CAMBRIDGE_LS'],
            grades: ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10'],
            syllabusSummary: 'Reading Comprehension, Grammar, Argumentative Writing, Literary Analysis.',
          },
          {
            name: 'History',
            code: 'HIST',
            departmentId: deptMap['HUM'],
            curriculumId: currMap['ICSE'],
            grades: ['Grade 8', 'Grade 9', 'Grade 10'],
            syllabusSummary: 'Modern World History, Industrialisation, Nationalism, Civic Institutions.',
          },
        ])
        .returning();

      const subjMap = Object.fromEntries(insertedSubjects.map((s) => [s.code, s.id]));

      await db.insert(classes).values([
        { name: 'Grade 7-A', grade: 'Grade 7', section: 'A', curriculumId: currMap['CAMBRIDGE_LS'], academicYearId: currentYearId, studentCount: 26 },
        { name: 'Grade 8-A', grade: 'Grade 8', section: 'A', curriculumId: currMap['CAMBRIDGE_LS'], academicYearId: currentYearId, studentCount: 28 },
        { name: 'Grade 9-A', grade: 'Grade 9', section: 'A', curriculumId: currMap['CBSE'], academicYearId: currentYearId, studentCount: 30 },
        { name: 'Grade 10-A', grade: 'Grade 10', section: 'A', curriculumId: currMap['CBSE'], academicYearId: currentYearId, studentCount: 32 },
        { name: 'Grade 10-B', grade: 'Grade 10', section: 'B', curriculumId: currMap['IGCSE'], academicYearId: currentYearId, studentCount: 24 },
      ]);

      await db.insert(documentTemplates).values([
        {
          name: 'Standard School Lesson Plan',
          docType: 'lesson_plan',
          curriculumId: currMap['CBSE'],
          subjectId: null,
          description: 'Institutional multi-period lesson plan incorporating Bloom’s Taxonomy, differentiation, and NEP 2020 alignment.',
          guidelines: 'Specify concrete timing per period, separate teacher and student actions, and include at least two higher-order thinking questions.',
          sectionsJson: [
            'Lesson Title & Metadata',
            'Learning Outcomes & Previous Knowledge',
            'Introduction / Starter Activity',
            'Teaching-Learning Activities (Teacher & Student)',
            'Differentiated Instruction',
            'Higher-Order Thinking Questions',
            'Formative Assessment & Homework',
            'Reflection & Remarks',
          ],
          isDefault: true,
          updatedBy: 'Academic Office',
        },
        {
          name: 'Student-Friendly Lesson Notes',
          docType: 'lesson_notes',
          curriculumId: currMap['IGCSE'],
          subjectId: subjMap['PHY'],
          description: 'Structured student handout covering definitions, derivations, worked examples, diagrams, and practice questions.',
          guidelines: 'Always include SI units, step-by-step worked solutions for numericals, and clearly labelled diagram descriptions.',
          sectionsJson: [
            'Topic Introduction',
            'Concepts & Key Terminology',
            'Derivations / Equations',
            'Worked Examples',
            'Labelled Diagram Guides',
            'Real-World Applications & Summary',
            'Knowledge-Check & Practice Questions',
          ],
          isDefault: true,
          updatedBy: 'Science Department',
        },
        {
          name: 'Competency Worksheet Template',
          docType: 'worksheet',
          curriculumId: currMap['CBSE'],
          subjectId: null,
          description: 'Dual-version worksheet (Student sheet & Teacher marking key) with Bloom’s Taxonomy and mark balance.',
          guidelines: 'Balance objective, short-answer, application, and HOTS items. Ensure mark totals match header specification.',
          sectionsJson: [
            'Student Instructions & Outcomes',
            'Objective Questions',
            'Short & Application Questions',
            'HOTS / Case-Study Item',
            'Answer Key & Marking Scheme',
          ],
          isDefault: true,
          updatedBy: 'Academic Director',
        },
        {
          name: 'Formal Examination Paper Pattern',
          docType: 'question_paper',
          curriculumId: currMap['CBSE'],
          subjectId: null,
          description: 'Three-stage approved examination template with sectioned layout, internal choices, and examiner instructions.',
          guidelines: 'Check total marks, sequential numbering, internal choices, difficulty split (30/50/20), and zero duplicated prompts.',
          sectionsJson: [
            'Examination Header & General Instructions',
            'Section A: Objective / MCQ',
            'Section B: Very Short & Short Answer',
            'Section C: Long Answer & Numericals',
            'Section D: Case-Study / Competency',
            'Complete Answer Key & Marking Scheme',
          ],
          isDefault: true,
          updatedBy: 'Principal Office',
        },
      ]);

      await db.insert(systemSettings).values({
        schoolName: 'Oakridge International Academy',
        academicMotto: 'Consistent Standards, Thoughtful Teaching',
        defaultLanguage: 'en-GB',
        defaultCurriculum: 'CBSE',
        defaultModel: 'gemini-helium',
        workflowConfig: {
          lesson_plan: { requireHod: true, requireDirector: false, requirePrincipal: false },
          lesson_notes: { requireHod: true, requireDirector: false, requirePrincipal: false },
          worksheet: { requireHod: true, requireDirector: true, requirePrincipal: false },
          question_paper: { requireHod: true, requireDirector: true, requirePrincipal: true },
        },
        aiGuidelines:
          'Use British English throughout (standardise, organise, analyse, colour, behaviour, programme). Stay strictly within the prescribed syllabus and never invent official syllabus reference codes. Mark derivations, figures, and numerical keys for teacher verification.',
      });

      const seedUsers = await db
        .insert(users)
        .values([
          {
            uid: 'seed-hod-science',
            email: 'meera.nair@oakridge.edu',
            name: 'Dr. Meera Nair',
            role: 'hod',
            departmentId: deptMap['SCI'],
            designation: 'Head of Science Department',
            assignedSubjects: ['Physics', 'Chemistry', 'Biology'],
            assignedGrades: ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
          },
          {
            uid: 'seed-teacher-phy',
            email: 'arjun.menon@oakridge.edu',
            name: 'Mr. Arjun Menon',
            role: 'teacher',
            departmentId: deptMap['SCI'],
            designation: 'Senior Physics Teacher',
            assignedSubjects: ['Physics'],
            assignedGrades: ['Grade 9', 'Grade 10'],
          },
          {
            uid: 'seed-teacher-math',
            email: 'priya.sharma@oakridge.edu',
            name: 'Ms. Priya Sharma',
            role: 'teacher',
            departmentId: deptMap['MAT'],
            designation: 'Mathematics Teacher',
            assignedSubjects: ['Mathematics'],
            assignedGrades: ['Grade 9', 'Grade 10'],
          },
          {
            uid: 'seed-director',
            email: 'elena.roberts@oakridge.edu',
            name: 'Mrs. Elena Roberts',
            role: 'academic_director',
            departmentId: null,
            designation: 'Academic Director',
            assignedSubjects: [],
            assignedGrades: ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
          },
          {
            uid: 'seed-principal',
            email: 'arthur.desai@oakridge.edu',
            name: 'Dr. Arthur Desai',
            role: 'principal',
            departmentId: null,
            designation: 'Principal',
            assignedSubjects: [],
            assignedGrades: ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
          },
        ])
        .returning();

      const userMap = Object.fromEntries(seedUsers.map((u) => [u.uid, u]));

      const insertedDocs = await db
        .insert(documents)
        .values([
          {
            docCode: 'LP-2026-001',
            docType: 'lesson_plan',
            title: 'Reflection of Light by Spherical Mirrors',
            status: 'submitted',
            academicYear: '2026-27',
            term: 'Term 1',
            curriculum: 'CBSE',
            grade: 'Grade 10',
            departmentId: deptMap['SCI'],
            subject: 'Physics',
            chapter: 'Light – Reflection and Refraction',
            topic: 'Spherical Mirrors',
            subtopic: 'Concave and Convex Ray Diagrams',
            authorId: userMap['seed-teacher-phy'].id,
            authorUid: 'seed-teacher-phy',
            authorName: 'Mr. Arjun Menon',
            version: 2,
            periodsCount: 4,
            durationMinutes: 40,
            syllabusReference: 'CBSE Class X Science — Chapter 9 (Teacher verified)',
            needsVerification: true,
            dueDate: '2027-01-10',
            content: {
              lessonTitle: 'Reflection of Light by Spherical Mirrors',
              periodDurationMinutes: 40,
              learningOutcomes: [
                'Distinguish between concave and convex mirrors using aperture, pole, focus, and centre of curvature.',
                'Construct accurate ray diagrams for object placements beyond C, at C, between C and F, and between F and P.',
                'Apply the mirror formula and magnification equation to solve real-world numerical problems.',
              ],
              previousKnowledge: 'Laws of reflection at a plane mirror surface, lateral inversion, and rectilinear propagation of light.',
              teachingObjectives: [
                'Introduce curved surface geometry and principal axis vocabulary.',
                'Demonstrate standard ray tracing rules with an optical bench and spoon demonstrations.',
                'Build fluency with New Cartesian Sign Convention in numericals.',
              ],
              starterActivity: 'Students inspect both faces of a polished stainless-steel soup spoon and record how image size and orientation change with distance (5 minutes).',
              teachingMethodology: 'Inquiry-based demonstration combined with guided ray-diagram drawing and collaborative numerical workshops.',
              teachingLearningActivities: 'Structured mini-lecture followed by hands-on mirror lab using candle, screen, and optical bench; peer review of ray diagrams.',
              teacherActivities: 'Model neat ray diagrams with colour-coded rays; probe misconceptions regarding virtual vs real images; circulate during numerical practice.',
              studentActivities: 'Measure focal length of a concave mirror on the optical bench; complete six standard ray diagrams; peer-mark sign convention steps.',
              resourcesRequired: ['Concave and convex mirrors', 'Optical bench & screen', 'Graph-ruled ray diagram handouts', 'Geometric compass and ruler'],
              differentiatedInstruction: 'Provide pre-drawn principal axes and dashed construction lines for learners needing scaffolding; extend advanced learners with automotive side-mirror design analysis.',
              higherOrderQuestions: [
                'Why does a convex mirror always form an upright diminished image regardless of object position?',
                'If the lower half of a concave mirror is painted black, how does the image of a distant tree change?',
              ],
              formativeAssessment: 'Exit ticket requiring one labelled ray diagram and sign identification for u, v, and f.',
              homeworkExtension: 'Complete five textbook sign-convention numericals and list three domestic devices using spherical mirrors.',
              teacherReflection: 'Ensure students use sharp pencils and arrowheads on every incident and reflected ray.',
              expectedOutcomes: 'At least 85% of students accurately predict image nature and apply 1/f = 1/v + 1/u without sign errors.',
              bloomAlignment: ['Understand', 'Apply', 'Analyse'],
              nepAlignment: 'Experiential optical bench enquiry paired with competency-based diagnostic questioning.',
              periodBreakdown: [
                { period: 1, focus: 'Spherical Mirror Geometry', activities: 'Spoon hook + key term definitions', timing: '40 min' },
                { period: 2, focus: 'Ray Rules & Concave Cases', activities: 'Guided board work + student drawing', timing: '40 min' },
                { period: 3, focus: 'Convex Mirrors & Applications', activities: 'Vehicle mirror comparison + lab activity', timing: '40 min' },
                { period: 4, focus: 'Mirror Formula & Numericals', activities: 'Worked examples + exit quiz', timing: '40 min' },
              ],
              verificationNotes: ['Verify exact CBSE chapter numbering for the 2026-27 rationalised syllabus.'],
            },
          },
          {
            docCode: 'LN-2026-002',
            docType: 'lesson_notes',
            title: 'Quadratic Equations — Discriminant and Nature of Roots',
            status: 'finalised',
            academicYear: '2026-27',
            term: 'Term 1',
            curriculum: 'CBSE',
            grade: 'Grade 10',
            departmentId: deptMap['MAT'],
            subject: 'Mathematics',
            chapter: 'Quadratic Equations',
            topic: 'Nature of Roots',
            subtopic: 'Discriminant Analysis',
            authorId: userMap['seed-teacher-math'].id,
            authorUid: 'seed-teacher-math',
            authorName: 'Ms. Priya Sharma',
            version: 1,
            periodsCount: 3,
            durationMinutes: 45,
            syllabusReference: 'CBSE Grade 10 Mathematics — Quadratic Equations',
            needsVerification: false,
            dueDate: '2026-12-20',
            content: {
              topicIntroduction: 'Every quadratic equation ax² + bx + c = 0 (with a ≠ 0) can be solved algebraically, and the expression under the square root sign reveals how many real solutions exist before fully solving it.',
              conceptExplanation: 'The discriminant Δ = b² − 4ac classifies the roots into three distinct cases: two distinct real roots (Δ > 0), two equal real roots (Δ = 0), or no real roots (Δ < 0).',
              keyTerminology: [
                { term: 'Quadratic Equation', definition: 'A polynomial equation of degree 2 in the standard form ax² + bx + c = 0 where a ≠ 0.' },
                { term: 'Discriminant (Δ)', definition: 'The value b² − 4ac determining the nature and multiplicity of roots.' },
                { term: 'Real Roots', definition: 'Values of x on the real number line where the parabola intersects or touches the x-axis.' },
              ],
              detailedExplanations: 'When graphing y = ax² + bx + c, Δ > 0 corresponds to two x-intercepts, Δ = 0 corresponds to the vertex touching the x-axis tangentially, and Δ < 0 means the parabola lies entirely above or below the x-axis.',
              examples: [
                {
                  title: 'Worked Example 1: Finding the Nature of Roots',
                  body: 'Determine the nature of roots for 2x² − 4x + 3 = 0.',
                  solution: 'Here a = 2, b = −4, c = 3. Δ = (−4)² − 4(2)(3) = 16 − 24 = −8 < 0. Therefore, the equation has no real roots.',
                },
                {
                  title: 'Worked Example 2: Finding an Unknown Coefficient',
                  body: 'Find k if kx(x − 2) + 6 = 0 has two equal real roots.',
                  solution: 'Expand: kx² − 2kx + 6 = 0. Set Δ = 0: (−2k)² − 4(k)(6) = 0 ⇒ 4k² − 24k = 0 ⇒ 4k(k − 6) = 0. Since k ≠ 0, k = 6.',
                },
              ],
              derivationsOrEquations: 'x = (−b ± √(b² − 4ac)) / 2a, derived by completing the square on ax² + bx + c = 0.',
              diagramDescriptions: [
                {
                  title: 'Graphical Meaning of the Discriminant',
                  labels: ['Parabola A (Δ > 0): 2 intercepts', 'Parabola B (Δ = 0): 1 tangent point', 'Parabola C (Δ < 0): 0 intercepts'],
                  explanation: 'Three side-by-side upward-opening parabolas positioned relative to the horizontal x-axis.',
                },
              ],
              realWorldApplications: ['Projectile motion height limits', 'Optimising rectangular garden fencing area', 'Break-even revenue modelling in economics'],
              importantPoints: [
                'Always rewrite the equation in standard form ax² + bx + c = 0 before reading a, b, and c.',
                'Remember that (−b)² = +b², never negative.',
                'Reject k = 0 when k is the leading coefficient of a quadratic equation.',
              ],
              summary: 'Checking Δ = b² − 4ac first saves time and confirms whether real solutions exist.',
              knowledgeCheckQuestions: [
                { question: 'What is the discriminant of x² + 6x + 9 = 0?', answer: 'Δ = 36 − 36 = 0 (two equal real roots).' },
                { question: 'True or False: If Δ > 0, the graph crosses the x-axis twice.', answer: 'True.' },
              ],
              practiceQuestions: [
                { question: 'Find the values of p so that 2x² + px + 3 = 0 has equal real roots.', marks: 3, type: 'Short Answer', answer: 'p = ±2√6' },
                { question: 'Prove that x² + x + 1 = 0 has no real roots.', marks: 2, type: 'Application', answer: 'Δ = 1 − 4 = −3 < 0, hence no real roots.' },
              ],
              uploadedReferences: [],
              verificationNotes: ['Check whether teachers prefer D or Δ notation consistently across Grade 10 sections.'],
            },
          },
          {
            docCode: 'WS-2026-003',
            docType: 'worksheet',
            title: 'Acids, Bases and Chemical Indicators Practice Sheet',
            status: 'hod_approved',
            academicYear: '2026-27',
            term: 'Term 1',
            curriculum: 'IGCSE',
            grade: 'Grade 10',
            departmentId: deptMap['SCI'],
            subject: 'Chemistry',
            chapter: 'Acids, Bases and Salts',
            topic: 'Indicators & pH Scale',
            subtopic: 'Neutralisation Reactions',
            authorId: userMap['seed-teacher-phy'].id,
            authorUid: 'seed-teacher-phy',
            authorName: 'Mr. Arjun Menon',
            version: 1,
            totalMarks: 15,
            durationMinutes: 30,
            difficulty: 'medium',
            syllabusReference: 'Cambridge IGCSE Chemistry — Acids and Bases',
            needsVerification: false,
            dueDate: '2027-01-15',
            content: {
              instructions: 'Answer all questions cleanly in British English. Include balanced symbol equations with state symbols where requested.',
              learningOutcomes: [
                'Interpret pH values and universal indicator colour shifts.',
                'Write balanced neutralisation equations.',
              ],
              questions: [
                {
                  id: 'ws-q1',
                  numberLabel: '1',
                  questionType: 'mcq',
                  questionText: 'Which colour does methyl orange turn in an alkaline solution of pH 10?',
                  options: ['Red', 'Yellow', 'Blue', 'Colourless'],
                  marks: 1,
                  difficulty: 'easy',
                  bloomLevel: 'Remember',
                  chapter: 'Acids, Bases and Salts',
                  answer: 'Yellow',
                  markingScheme: '1 mark for selecting Yellow.',
                },
                {
                  id: 'ws-q2',
                  numberLabel: '2',
                  questionType: 'sa',
                  questionText: 'Write a balanced symbol equation, including state symbols, for the reaction between dilute hydrochloric acid and aqueous sodium hydroxide.',
                  marks: 3,
                  difficulty: 'medium',
                  bloomLevel: 'Apply',
                  chapter: 'Acids, Bases and Salts',
                  answer: 'HCl(aq) + NaOH(aq) → NaCl(aq) + H2O(l)',
                  markingScheme: '1 mark correct formulae, 1 mark balanced, 1 mark state symbols.',
                },
                {
                  id: 'ws-q3',
                  numberLabel: '3',
                  questionType: 'application',
                  questionText: 'A farmer discovers the soil pH is 4.8. Explain why powdered calcium hydroxide is added before planting barley, and write an ionic equation for the reaction.',
                  marks: 5,
                  difficulty: 'medium',
                  bloomLevel: 'Analyse',
                  chapter: 'Acids, Bases and Salts',
                  answer: 'Calcium hydroxide neutralises excess acidity (H+ ions). H+(aq) + OH−(aq) → H2O(l).',
                  markingScheme: '2 marks soil acidity explanation, 1 mark naming base, 2 marks ionic equation.',
                },
                {
                  id: 'ws-q4',
                  numberLabel: '4',
                  questionType: 'hots',
                  questionText: 'Compare the reaction rate of equal masses of ethanoic acid and hydrochloric acid of the same concentration (0.1 mol/dm³) with magnesium ribbon. Account for the difference using ionisation.',
                  marks: 6,
                  difficulty: 'difficult',
                  bloomLevel: 'Evaluate',
                  chapter: 'Acids, Bases and Salts',
                  answer: 'HCl is a strong acid (fully dissociated), yielding higher [H+] and faster effervescence than weak ethanoic acid (partially dissociated).',
                  markingScheme: '2 marks comparing rate, 2 marks strong vs weak dissociation, 2 marks linking [H+] to collision frequency.',
                },
              ],
              examinerNotes: 'Accept full name "hydrochloric acid" or formula where text prompt permits.',
              verificationNotes: [],
            },
          },
          {
            docCode: 'QP-2026-004',
            docType: 'question_paper',
            title: 'Term 1 Mid-Year Examination — Grade 10 Physics',
            status: 'director_approved',
            academicYear: '2026-27',
            term: 'Term 1',
            curriculum: 'CBSE',
            grade: 'Grade 10',
            departmentId: deptMap['SCI'],
            subject: 'Physics',
            chapter: 'Light & Electricity',
            topic: 'Term 1 Assessment',
            subtopic: 'Combined Units 1–2',
            authorId: userMap['seed-teacher-phy'].id,
            authorUid: 'seed-teacher-phy',
            authorName: 'Mr. Arjun Menon',
            version: 3,
            totalMarks: 25,
            durationMinutes: 60,
            difficulty: 'mixed',
            syllabusReference: 'CBSE Grade 10 Term 1 Blueprint',
            needsVerification: false,
            dueDate: '2027-01-20',
            content: {
              examName: 'Term 1 Mid-Year Examination',
              generalInstructions: [
                'All questions are compulsory unless an internal choice is specified.',
                'Write answers clearly with proper SI units.',
                'Draw neat, labelled ray and circuit diagrams using a pencil.',
              ],
              syllabusCoverage: ['Light – Reflection and Refraction', 'Electricity'],
              examinerInstructions: 'Award step marks for correct formula and substitution even if final arithmetic contains a minor slip.',
              difficultyTarget: { easy: 30, medium: 50, difficult: 20 },
              verificationNotes: ['Ready for Principal final release before printing.'],
              sections: [
                {
                  id: 'sec-a',
                  label: 'Section A',
                  title: 'Objective Questions',
                  instructions: 'Each question carries 1 mark.',
                  questions: [
                    {
                      id: 'qp-1',
                      numberLabel: '1',
                      questionType: 'mcq',
                      questionText: 'What is the SI unit of electrical resistivity?',
                      options: ['Ohm (Ω)', 'Ohm-metre (Ω·m)', 'Ampere (A)', 'Volt (V)'],
                      marks: 1,
                      difficulty: 'easy',
                      bloomLevel: 'Remember',
                      assessmentObjective: 'AO1: Knowledge and Understanding',
                      chapter: 'Electricity',
                      answer: 'Ohm-metre (Ω·m)',
                      markingScheme: '1 mark for selecting Ohm-metre (Ω·m).',
                    },
                    {
                      id: 'qp-2',
                      numberLabel: '2',
                      questionType: 'mcq',
                      questionText: 'The focal length of a plane mirror is:',
                      options: ['Zero', 'Infinity', '25 cm', '−1 m'],
                      marks: 1,
                      difficulty: 'easy',
                      bloomLevel: 'Remember',
                      assessmentObjective: 'AO1: Knowledge and Understanding',
                      chapter: 'Light – Reflection and Refraction',
                      answer: 'Infinity',
                      markingScheme: '1 mark for Infinity.',
                    },
                  ],
                },
                {
                  id: 'sec-b',
                  label: 'Section B',
                  title: 'Short Answer Questions',
                  instructions: 'Each question carries 3 marks.',
                  questions: [
                    {
                      id: 'qp-3',
                      numberLabel: '3',
                      questionType: 'sa',
                      questionText: 'State Ohm’s law. Draw a neatly labelled circuit diagram to verify it experimentally.',
                      marks: 3,
                      difficulty: 'medium',
                      bloomLevel: 'Understand',
                      assessmentObjective: 'AO1: Knowledge and Understanding',
                      chapter: 'Electricity',
                      answer: 'At constant temperature, current through a conductor is directly proportional to potential difference (V = IR).',
                      markingScheme: '1 mark statement, 2 marks labelled circuit diagram with ammeter in series and voltmeter in parallel.',
                    },
                    {
                      id: 'qp-4',
                      numberLabel: '4',
                      questionType: 'numerical',
                      questionText: 'A concave mirror of focal length 15 cm forms a real image at a distance of 30 cm from the pole. Find the object distance and magnification.',
                      marks: 3,
                      difficulty: 'medium',
                      bloomLevel: 'Apply',
                      assessmentObjective: 'AO2: Problem Solving',
                      chapter: 'Light – Reflection and Refraction',
                      answer: 'Using 1/f = 1/v + 1/u: 1/−15 = 1/−30 + 1/u ⇒ u = −30 cm; m = −v/u = −1.',
                      markingScheme: '1 mark sign convention, 1 mark u = −30 cm, 1 mark m = −1.',
                    },
                  ],
                },
                {
                  id: 'sec-c',
                  label: 'Section C',
                  title: 'Long Answer & Case Study',
                  instructions: 'Answer all questions. Internal choice is provided in Q5.',
                  questions: [
                    {
                      id: 'qp-5',
                      numberLabel: '5',
                      questionType: 'la',
                      questionText: 'Derive the expression for the equivalent resistance of three resistors R₁, R₂, and R₃ connected in parallel.',
                      internalChoice: 'OR: Explain three household advantages of parallel circuits over series circuits and calculate total current drawn by two 60 W lamps connected across 220 V.',
                      marks: 5,
                      difficulty: 'difficult',
                      bloomLevel: 'Analyse',
                      assessmentObjective: 'AO3: Analytical & Experimental',
                      chapter: 'Electricity',
                      answer: 'I = I1 + I2 + I3; since V is constant, 1/Rp = 1/R1 + 1/R2 + 1/R3.',
                      markingScheme: '1 mark diagram, 2 marks current division derivation, 2 marks final formula and conditions.',
                    },
                    {
                      id: 'qp-6',
                      numberLabel: '6',
                      questionType: 'case_study',
                      questionText: 'A dentist uses a curved mirror to observe an enlarged, upright image of a molar placed 2 cm from the mirror pole. Identify the mirror type, state where the focus must lie, and justify with a ray diagram.',
                      marks: 6,
                      difficulty: 'medium',
                      bloomLevel: 'Evaluate',
                      assessmentObjective: 'AO2: Problem Solving',
                      chapter: 'Light – Reflection and Refraction',
                      answer: 'Concave mirror; focus must be > 2 cm away so the object lies between P and F.',
                      markingScheme: '1 mark mirror type, 2 marks focal length reasoning, 3 marks ray diagram.',
                    },
                    {
                      id: 'qp-7',
                      numberLabel: '7',
                      questionType: 'numerical',
                      questionText: 'Two resistors of 6 Ω and 12 Ω are connected in parallel across a 12 V battery. Calculate (a) equivalent resistance, (b) total current, and (c) power dissipated in the 6 Ω resistor.',
                      marks: 6,
                      difficulty: 'difficult',
                      bloomLevel: 'Apply',
                      assessmentObjective: 'AO2: Problem Solving',
                      chapter: 'Electricity',
                      answer: '(a) Rp = 4 Ω, (b) I = 3 A, (c) P = V²/R = 144/6 = 24 W.',
                      markingScheme: '2 marks per subpart with correct units.',
                    },
                  ],
                },
              ],
            },
          },
          {
            docCode: 'LP-2026-005',
            docType: 'lesson_plan',
            title: 'Persuasive Rhetoric & Argumentative Essays',
            status: 'revision_required',
            academicYear: '2026-27',
            term: 'Term 1',
            curriculum: 'CAMBRIDGE_LS',
            grade: 'Grade 8',
            departmentId: deptMap['ENG'],
            subject: 'English Language',
            chapter: 'Non-Fiction Writing',
            topic: 'Persuasive Techniques',
            subtopic: 'Ethos, Pathos, Logos',
            authorId: userMap['seed-teacher-math'].id,
            authorUid: 'seed-teacher-math',
            authorName: 'Ms. Hannah Clarke',
            version: 1,
            periodsCount: 3,
            durationMinutes: 45,
            syllabusReference: 'Cambridge Lower Secondary English Stage 8',
            needsVerification: true,
            dueDate: '2027-01-08',
            content: {
              lessonTitle: 'Persuasive Rhetoric & Argumentative Essays',
              periodDurationMinutes: 45,
              learningOutcomes: ['Identify rhetorical devices in short speeches', 'Draft a persuasive opening paragraph'],
              previousKnowledge: 'Basic essay structure: introduction, body paragraphs, conclusion.',
              teachingObjectives: ['Analyse persuasive tone', 'Practise counter-arguments'],
              starterActivity: 'Read two short headlines about school uniforms and discuss which is more convincing.',
              teachingMethodology: 'Close reading and paired drafting workshop.',
              teachingLearningActivities: 'Group annotation of a short editorial followed by guided paragraph construction.',
              teacherActivities: 'Model annotation of emotive language and statistics.',
              studentActivities: 'Highlight persuasive devices and present one argument aloud.',
              resourcesRequired: ['Printed editorial extracts', 'Highlighter pens'],
              differentiatedInstruction: 'Sentence starters provided for reluctant writers.',
              higherOrderQuestions: ['When does emotional appeal undermine logical credibility?'],
              formativeAssessment: 'Peer rubric feedback on thesis clarity.',
              homeworkExtension: 'Write a 180-word persuasive letter to the school council.',
              teacherReflection: 'Pending revision to include explicit grammar focus.',
              expectedOutcomes: 'Students apply at least three rhetorical devices coherently.',
              bloomAlignment: ['Understand', 'Analyse', 'Create'],
              nepAlignment: 'Communication and critical literacy focus.',
              periodBreakdown: [
                { period: 1, focus: 'Identifying Rhetoric', activities: 'Headlines hook + annotation', timing: '45 min' },
                { period: 2, focus: 'Planning Counter-Arguments', activities: 'Structured debate pairs', timing: '45 min' },
                { period: 3, focus: 'Drafting & Peer Review', activities: 'Timed paragraph writing', timing: '45 min' },
              ],
              verificationNotes: ['HOD requested explicit grammar learning outcome before approval.'],
            },
          },
        ])
        .returning();

      for (const doc of insertedDocs) {
        await db.insert(documentVersions).values({
          documentId: doc.id,
          versionNumber: doc.version,
          title: doc.title,
          content: doc.content,
          changeSummary: doc.version > 1 ? 'Updated after departmental review' : 'Initial creation',
          createdBy: doc.authorName,
        });

        await db.insert(documentAuditLogs).values({
          documentId: doc.id,
          actorId: doc.authorId,
          actorName: doc.authorName,
          actorRole: 'teacher',
          action: 'created',
          fromStatus: null,
          toStatus: 'draft',
          comments: 'Initial draft prepared in SyllabusDesk.',
          versionNumber: 1,
        });

        if (doc.status !== 'draft') {
          await db.insert(documentAuditLogs).values({
            documentId: doc.id,
            actorId: doc.authorId,
            actorName: doc.authorName,
            actorRole: 'teacher',
            action: 'submitted',
            fromStatus: 'draft',
            toStatus: 'submitted',
            comments: 'Submitted for Head of Department review.',
            versionNumber: doc.version,
          });
        }

        if (doc.status === 'revision_required') {
          await db.insert(documentAuditLogs).values({
            documentId: doc.id,
            actorId: userMap['seed-hod-science'].id,
            actorName: 'Ms. Hannah Clarke',
            actorRole: 'hod',
            action: 'revision_required',
            fromStatus: 'submitted',
            toStatus: 'revision_required',
            comments: 'Please add explicit grammar/punctuation objectives and a sample marking rubric for Period 3.',
            versionNumber: doc.version,
          });
        }

        if (doc.status === 'hod_approved' || doc.status === 'director_approved' || doc.status === 'finalised') {
          await db.insert(documentAuditLogs).values({
            documentId: doc.id,
            actorId: userMap['seed-hod-science'].id,
            actorName: 'Dr. Meera Nair',
            actorRole: 'hod',
            action: 'hod_approved',
            fromStatus: 'submitted',
            toStatus: doc.docType === 'lesson_notes' ? 'finalised' : 'hod_approved',
            comments: 'Syllabus coverage and British English terminology verified.',
            versionNumber: doc.version,
          });
        }

        if (doc.status === 'director_approved') {
          await db.insert(documentAuditLogs).values({
            documentId: doc.id,
            actorId: userMap['seed-director'].id,
            actorName: 'Mrs. Elena Roberts',
            actorRole: 'academic_director',
            action: 'director_approved',
            fromStatus: 'hod_approved',
            toStatus: 'director_approved',
            comments: 'Formatting, mark totals, and difficulty split match school policy. Forwarded to Principal.',
            versionNumber: doc.version,
          });
        }
      }

      await db.insert(questionBank).values([
        {
          questionCode: 'QB-001',
          curriculum: 'CBSE',
          grade: 'Grade 10',
          departmentId: deptMap['SCI'],
          subject: 'Physics',
          chapter: 'Light – Reflection and Refraction',
          topic: 'Refraction',
          subtopic: 'Snell’s Law',
          questionType: 'sa',
          questionText: 'State Snell’s law of refraction. Why does a light ray bend towards the normal when passing from air into glass?',
          options: [],
          marks: 3,
          difficulty: 'medium',
          bloomLevel: 'Understand',
          assessmentObjective: 'AO1: Knowledge and Understanding',
          diagramDescription: 'Incident ray entering rectangular glass slab from air.',
          answer: 'sin i / sin r = constant (n21). Glass has a higher optical density, so light slows down and bends towards the normal.',
          markingScheme: '1 mark law statement, 1 mark speed reduction, 1 mark bending direction.',
          sourceReference: 'NCERT Exemplar Adapted',
          createdBy: 'Mr. Arjun Menon',
        },
        {
          questionCode: 'QB-002',
          curriculum: 'CBSE',
          grade: 'Grade 10',
          departmentId: deptMap['SCI'],
          subject: 'Physics',
          chapter: 'Electricity',
          topic: 'Power & Energy',
          subtopic: 'Commercial Unit',
          questionType: 'mcq',
          questionText: 'One kilowatt-hour (1 kWh) of electrical energy is equal to:',
          options: ['3.6 × 10⁵ J', '3.6 × 10⁶ J', '3.6 × 10⁴ J', '360 J'],
          marks: 1,
          difficulty: 'easy',
          bloomLevel: 'Remember',
          assessmentObjective: 'AO1: Knowledge and Understanding',
          diagramDescription: '',
          answer: '3.6 × 10⁶ J',
          markingScheme: '1 mark for correct selection.',
          sourceReference: 'School Question Bank',
          createdBy: 'Mr. Arjun Menon',
        },
        {
          questionCode: 'QB-003',
          curriculum: 'CBSE',
          grade: 'Grade 10',
          departmentId: deptMap['MAT'],
          subject: 'Mathematics',
          chapter: 'Quadratic Equations',
          topic: 'Word Problems',
          subtopic: 'Area & Speed',
          questionType: 'la',
          questionText: 'A rectangular park has a perimeter of 80 m and an area of 400 m². Form a quadratic equation to determine whether it is possible to design such a park, and find its length and breadth.',
          options: [],
          marks: 5,
          difficulty: 'medium',
          bloomLevel: 'Apply',
          assessmentObjective: 'AO2: Problem Solving',
          diagramDescription: '',
          answer: 'l + b = 40, b(40 − b) = 400 ⇒ b² − 40b + 400 = 0 ⇒ (b − 20)² = 0. Yes, a square park of 20 m × 20 m.',
          markingScheme: '2 marks equation setup, 1 mark discriminant check (Δ = 0), 2 marks dimensions.',
          sourceReference: 'Department Archive',
          createdBy: 'Ms. Priya Sharma',
        },
        {
          questionCode: 'QB-004',
          curriculum: 'IGCSE',
          grade: 'Grade 10',
          departmentId: deptMap['SCI'],
          subject: 'Chemistry',
          chapter: 'Acids, Bases and Salts',
          topic: 'Salt Preparation',
          subtopic: 'Titration',
          questionType: 'application',
          questionText: 'Explain why titration is used to prepare sodium chloride crystals instead of adding excess insoluble base to hydrochloric acid.',
          options: [],
          marks: 4,
          difficulty: 'medium',
          bloomLevel: 'Analyse',
          assessmentObjective: 'AO3: Experimental Skills',
          diagramDescription: '',
          answer: 'All Group 1 bases (like NaOH) are soluble in water, so excess cannot be separated by filtration. Titration ensures exact neutralisation.',
          markingScheme: '2 marks solubility reason, 2 marks neutralisation precision.',
          sourceReference: 'IGCSE Paper Practice',
          createdBy: 'Dr. Meera Nair',
        },
        {
          questionCode: 'QB-005',
          curriculum: 'ICSE',
          grade: 'Grade 9',
          departmentId: deptMap['SCI'],
          subject: 'Biology',
          chapter: 'Cell Structure',
          topic: 'Organelles',
          subtopic: 'Mitochondria & Chloroplasts',
          questionType: 'hots',
          questionText: 'Why are mitochondria and chloroplasts described as semi-autonomous organelles?',
          options: [],
          marks: 3,
          difficulty: 'difficult',
          bloomLevel: 'Evaluate',
          assessmentObjective: 'AO1: Knowledge and Understanding',
          diagramDescription: '',
          answer: 'Both contain their own circular DNA and 70S ribosomes, enabling them to synthesise some of their own proteins independently.',
          markingScheme: '1 mark DNA, 1 mark ribosomes, 1 mark partial protein synthesis.',
          sourceReference: 'ICSE Biology Bank',
          createdBy: 'Dr. Meera Nair',
        },
        {
          questionCode: 'QB-006',
          curriculum: 'CAMBRIDGE_LS',
          grade: 'Grade 8',
          departmentId: deptMap['ENG'],
          subject: 'English Language',
          chapter: 'Non-Fiction Writing',
          topic: 'Rhetoric',
          subtopic: 'Persuasive Devices',
          questionType: 'case_study',
          questionText: 'Read the short extract arguing for car-free school zones. Identify two rhetorical techniques used by the writer and evaluate their likely effect on parent readers.',
          options: [],
          marks: 4,
          difficulty: 'medium',
          bloomLevel: 'Analyse',
          assessmentObjective: 'AO2: Analysis & Language',
          diagramDescription: '',
          answer: 'Credit valid identification (e.g. rhetorical question, emotive diction, statistical evidence) with concrete audience impact.',
          markingScheme: '2 marks identifying techniques, 2 marks evaluating reader impact.',
          sourceReference: 'English Department Bank',
          createdBy: 'Ms. Hannah Clarke',
        },
      ]);

      seededDone = true;
    } catch (err) {
      console.error('Database seed error:', err);
      seedPromise = null;
    }
  })();

  return seedPromise;
}
