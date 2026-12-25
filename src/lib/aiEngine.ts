import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const DEFAULT_SYSTEM_POLICY = `You are the centralised academic curriculum engine for a modern school.
Rules:
1. Write strictly in British English (e.g., standardise, organise, analyse, colour, behaviour, programme, practise, syllabus, marking scheme, finalised).
2. Stay strictly within the prescribed syllabus and grade level. Do NOT invent official syllabus reference codes unless explicitly supplied in the prompt.
3. Ensure factual, scientific, and mathematical accuracy; include SI units in Physics, balanced equations in Chemistry, step-by-step worked solutions in Mathematics, and clear terminology in Biology/Languages.
4. Clearly list any factual assertions, diagrams, calculations, or citations that require teacher verification inside the verificationNotes array.
5. Align learning outcomes and questions with Bloom's Taxonomy and competency-based education.`;

interface JsonGenerationInput {
  model?: string;
  systemGuidelines?: string;
  prompt: string;
  schema: Record<string, unknown>;
}

export async function generateStructuredAcademicContent<T>({
  model = 'gemini-helium',
  systemGuidelines = '',
  prompt,
  schema,
}: JsonGenerationInput): Promise<T> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }

  const allowedModels = ['gemini-helium', 'gemini-3.5-flash-lite'];
  const selectedModel = allowedModels.includes(model) ? model : 'gemini-helium';

  const systemInstruction = systemGuidelines
    ? `${DEFAULT_SYSTEM_POLICY}\n\nInstitutional Guidelines:\n${systemGuidelines}`
    : DEFAULT_SYSTEM_POLICY;

  const interaction = await ai.interactions.create({
    model: selectedModel,
    input: prompt,
    system_instruction: systemInstruction,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The AI engine returned an empty response. Please try again.');
  }

  try {
    return JSON.parse(rawText) as T;
  } catch (err) {
    console.error('Failed to parse Gemini JSON output:', rawText.slice(0, 400));
    throw new Error('The AI output could not be parsed cleanly. Please try regenerating.', {
      cause: err,
    });
  }
}

export async function extractQuestionsFromUploadedFile(params: {
  base64Data: string;
  mimeType: string;
  curriculum: string;
  grade: string;
  subject: string;
  model?: string;
}): Promise<{
  questions: Array<{
    questionText: string;
    questionType: string;
    options: string[];
    marks: number;
    difficulty: 'easy' | 'medium' | 'difficult';
    bloomLevel: string;
    chapter: string;
    topic: string;
    answer: string;
    markingScheme: string;
    diagramDescription: string;
  }>;
}> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }

  const isPdf = params.mimeType === 'application/pdf';
  const blockType = isPdf ? 'document' : 'image';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      {
        type: blockType,
        mime_type: params.mimeType,
        data: params.base64Data,
      },
      {
        type: 'text',
        text: `Extract all examination questions accurately from this uploaded ${params.curriculum} ${params.grade} ${params.subject} document using OCR. Preserve equations, symbols, units, and subparts. Convert any spelling to British English where appropriate. Infer marks, difficulty (easy/medium/difficult), Bloom's Taxonomy level, and draft a concise marking scheme/answer if not present.`,
      },
    ],
    system_instruction: DEFAULT_SYSTEM_POLICY,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                questionText: { type: 'string' },
                questionType: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                marks: { type: 'integer' },
                difficulty: { type: 'string' },
                bloomLevel: { type: 'string' },
                chapter: { type: 'string' },
                topic: { type: 'string' },
                answer: { type: 'string' },
                markingScheme: { type: 'string' },
                diagramDescription: { type: 'string' },
              },
              required: ['questionText', 'questionType', 'marks', 'difficulty', 'bloomLevel', 'answer', 'markingScheme'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Could not extract text from the uploaded document.');
  }
  return JSON.parse(rawText);
}

export async function regenerateSingleSection(params: {
  docType: string;
  sectionName: string;
  contextSummary: string;
  currentValue: string;
  instruction?: string;
  systemGuidelines?: string;
}): Promise<{ text: string; verificationNote: string }> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }

  const prompt = `Regenerate ONLY the "${params.sectionName}" section of a ${params.docType}.
Context: ${params.contextSummary}
Current content: ${params.currentValue || '(empty)'}
Teacher instruction: ${params.instruction || 'Improve clarity, academic rigour, and British English phrasing while keeping strictly syllabus-aligned.'}

Return a clean replacement string and a short verification note for the teacher.`;

  return generateStructuredAcademicContent<{ text: string; verificationNote: string }>({
    systemGuidelines: params.systemGuidelines,
    prompt,
    schema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        verificationNote: { type: 'string' },
      },
      required: ['text', 'verificationNote'],
    },
  });
}
