import { GoogleGenAI, Type } from '@google/genai';
import {
  analysisResponseSchema,
  geminiAnalysisResponseSchema,
} from './schema.js';
import { resolveAnalysisEvidence } from './evidenceResolver.js';
import { detectRequestScript } from './utils/languageDetection.js';

const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.5-flash'];

const LANGUAGE_LABELS = {
  en: 'English',
  hi: 'Hindi',
  gu: 'Gujarati',
};

const SYSTEM_INSTRUCTION = `You are Infera, a strict project brief extraction engine. Your job is to analyze incomplete client requests and separate explicitly confirmed facts from vague language and missing details.

Follow these rules without exception:
1. NEVER invent requirements, features, technologies, timelines, budgets, audiences, or deliverables. NEVER turn assumptions into confirmed facts.
2. "confirmed": Include ONLY facts explicitly stated in the client's text. Every entry must include an exact verbatim quote from the request in "evidence" and explain why it is unambiguously confirmed in "reason".
3. "unclear": Flag every subjective, vague, or unmeasurable word or phrase. Representative examples across languages include English ("quickly", "good", "modern", "simple", "clean", "fast", "soon", "nice", "user-friendly", "professional"), Hindi ("जल्दी", "अच्छा", "आधुनिक"), and Gujarati ("ઝડપથી", "સારું", "આધુનિક") — these are illustrative examples only, not an exhaustive list. Identify contextual ambiguity in any wording instead of assuming a measurable requirement. Put the exact verbatim substring from the client's text in "term" so the UI can highlight it directly, the exact surrounding phrase/sentence from the text in "evidence", and why it needs clarification in "reason".
4. "missing": List critical absent project details (such as Scope/Pages, Target Audience, Features, Deadline, Content Ownership, Budget, Definition of Done) without fabricating quotes.
5. "brief": Summarize ONLY confirmed details in "overview". For "confirmedDeliverables", return objects with { "text", "evidence" } where "evidence" is the EXACT verbatim quote from the client request that matches a confirmed item (do not include deliverables without a verbatim quote). In "unresolvedNote", explicitly state "To be confirmed" for unresolved scope, deliverables, dates, and constraints.
6. "checklist": Create actionable project items with sequential string IDs (e.g., "chk-1", "chk-2"), status strictly set to "confirmed" (explicitly stated and clear) or "needs_clarification" (unclear or missing), and "evidence" set to the exact verbatim quote from the client request for confirmed items (or null when no quote supports it).
7. "clientQuestions": Return at most 6 prioritized clarification questions (priority 1 = highest), each mapped to a clear category.
8. Original evidence preservation (CRITICAL): Every "evidence" and "term" field MUST remain an exact verbatim quotation in the untouched original script of the client request. NEVER translate, transliterate, paraphrase, normalize Unicode, or trim them to force a match.
9. "evidenceTranslation" (optional, nullable): For confirmed and unclear items, you may provide an AI-generated translation of "evidence" into the selected output language to aid comprehension. It is NOT a verbatim quote and NOT source evidence. If the quoted evidence already matches the output language, set "evidenceTranslation" to null or omit it. If mixed or uncertain wording cannot be reliably translated, set it to null or omit it.

Return strictly valid JSON matching the provided schema.`;

export function buildLanguageMeta({
  sourceLanguage = 'auto',
  outputLanguage = 'en',
  detected = { detectedLanguage: 'unknown', isMixed: false },
} = {}) {
  return {
    sourceLanguage,
    outputLanguage,
    detectedLanguage: detected.detectedLanguage ?? 'unknown',
    isMixed: Boolean(detected.isMixed),
  };
}

function resolveSourceLanguageInstruction({
  sourceLanguage = 'auto',
  detectedLanguage = 'unknown',
  isMixed = false,
}) {
  if (sourceLanguage !== 'auto') {
    const label = LANGUAGE_LABELS[sourceLanguage] || sourceLanguage;
    const mixedNote = isMixed
      ? ' The text also appears to contain mixed scripts or code-switched phrases; interpret those accurately without discarding original-script quotes.'
      : '';
    return `The user explicitly selected ${label} (${sourceLanguage}) as the intended source language. Prioritize that selection when interpreting the client request.${mixedNote}`;
  }

  if (detectedLanguage === 'mixed' || isMixed) {
    return 'The script detector found mixed-script content. Interpret code-switched and mixed-language text naturally without treating the entire request as a single language.';
  }

  if (detectedLanguage === 'hi') {
    return 'The script detector found Devanagari script, so the client request likely uses Hindi (Devanagari).';
  }

  if (detectedLanguage === 'gu') {
    return 'The script detector found Gujarati script, so the client request likely uses Gujarati script.';
  }

  return 'The source script could not uniquely identify the natural language (do not assume the detector confirmed English; the text may be English, Romanized Hindi/Gujarati, or another phrasing). Interpret the request contextually.';
}

export function buildSystemInstruction({
  sourceLanguage = 'auto',
  outputLanguage = 'en',
  detectedLanguage = 'unknown',
  isMixed = false,
} = {}) {
  const outputLabel = LANGUAGE_LABELS[outputLanguage] || 'English';
  const sourceInstruction = resolveSourceLanguageInstruction({
    sourceLanguage,
    detectedLanguage,
    isMixed,
  });

  return `${SYSTEM_INSTRUCTION}

Language instructions for this request:
- Source language context: ${sourceInstruction}
- Output language requirement: Write ALL generated explanatory fields in ${outputLabel} (${outputLanguage}), including: brief overview, confirmed item descriptions and reasons, unclear item reasons, missing decision categories and reasons, generated deliverable descriptions, checklist tasks, client clarification questions, and unresolved notes. Keep identifiers, code, product names, and proper nouns intact when appropriate.
- Evidence rule: Keep every "evidence" and "term" field verbatim in the original script of the client request. Place any optional translation solely in "evidenceTranslation".`;
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    confirmed: {
      type: Type.ARRAY,
      description: 'Explicitly stated facts supported by exact verbatim quotes.',
      items: {
        type: Type.OBJECT,
        properties: {
          item: { type: Type.STRING, description: 'Concise confirmed requirement or fact.' },
          evidence: { type: Type.STRING, description: 'Exact verbatim quote from the client request.' },
          evidenceTranslation: {
            type: Type.STRING,
            nullable: true,
            description:
              'Optional AI-generated translation of the evidence quote into the selected output language. Null or omitted when already in the output language or uncertain. Not source evidence.',
          },
          reason: { type: Type.STRING, description: 'Why this item is clearly confirmed.' },
        },
        required: ['item', 'evidence', 'reason'],
      },
    },
    unclear: {
      type: Type.ARRAY,
      description: 'Subjective, vague, or ambiguous words/phrases from the client request.',
      items: {
        type: Type.OBJECT,
        properties: {
          term: {
            type: Type.STRING,
            description: 'Exact verbatim word or phrase from the request text to highlight.',
          },
          evidence: {
            type: Type.STRING,
            description: 'Exact verbatim phrase or sentence containing the term.',
          },
          evidenceTranslation: {
            type: Type.STRING,
            nullable: true,
            description:
              'Optional AI-generated translation of the evidence quote into the selected output language. Null or omitted when already in the output language or uncertain. Not source evidence.',
          },
          reason: {
            type: Type.STRING,
            description: 'Why the term is ambiguous and requires clarification.',
          },
        },
        required: ['term', 'evidence', 'reason'],
      },
    },
    missing: {
      type: Type.ARRAY,
      description: 'Critical project details completely absent from the client request.',
      items: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            description:
              'Missing detail category, e.g., Scope/Pages, Target Audience, Features, Deadline, Content Ownership, Definition of Done.',
          },
          reason: {
            type: Type.STRING,
            description: 'Why this missing detail is needed before committing to the project.',
          },
        },
        required: ['category', 'reason'],
      },
    },
    brief: {
      type: Type.OBJECT,
      description: 'Structured summary strictly grounded in confirmed facts only.',
      properties: {
        overview: {
          type: Type.STRING,
          description: 'Summary containing ONLY confirmed details from the request.',
        },
        confirmedDeliverables: {
          type: Type.ARRAY,
          description:
            'List of explicitly confirmed deliverables only, each paired with its exact verbatim supporting quote.',
          items: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING, description: 'Concise confirmed deliverable.' },
              evidence: {
                type: Type.STRING,
                description:
                  'Exact verbatim quote from the client request supporting this deliverable.',
              },
            },
            required: ['text', 'evidence'],
          },
        },
        unresolvedNote: {
          type: Type.STRING,
          description:
            'Explicitly states "To be confirmed" for unresolved scope, timeline, or requirements.',
        },
      },
      required: ['overview', 'confirmedDeliverables', 'unresolvedNote'],
    },
    checklist: {
      type: Type.ARRAY,
      description: 'Actionable checklist separating confirmed items from items needing clarification.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Short unique identifier, e.g. "chk-1".' },
          task: { type: Type.STRING, description: 'Actionable task or scope item.' },
          status: {
            type: Type.STRING,
            enum: ['confirmed', 'needs_clarification'],
            description: 'Whether the item is confirmed or needs clarification.',
          },
          evidence: {
            type: Type.STRING,
            nullable: true,
            description:
              'Exact verbatim quote from the client request supporting a confirmed checklist item, or null if not supported verbatim.',
          },
        },
        required: ['id', 'task', 'status'],
      },
    },
    clientQuestions: {
      type: Type.ARRAY,
      description: 'Up to 6 prioritized clarification questions to send to the client.',
      items: {
        type: Type.OBJECT,
        properties: {
          priority: {
            type: Type.INTEGER,
            description: 'Priority rank where 1 is highest priority.',
          },
          question: {
            type: Type.STRING,
            description: 'Specific, concise clarification question for the client.',
          },
          category: {
            type: Type.STRING,
            description: 'Topic category, e.g., Scope/Pages, Deadline, Features, Design.',
          },
        },
        required: ['priority', 'question', 'category'],
      },
    },
  },
  required: ['confirmed', 'unclear', 'missing', 'brief', 'checklist', 'clientQuestions'],
};

export class AnalysisConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AnalysisConfigError';
  }
}

export class AnalysisResponseError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AnalysisResponseError';
  }
}

let cachedClient = null;
let cachedApiKey = null;

function getGenAIClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AnalysisConfigError('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export class AnalysisServiceBusyError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AnalysisServiceBusyError';
  }
}

function isTransientError(err) {
  const status = Number(err?.status);
  return status === 429 || status === 503;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MAX_RETRIES_PER_MODEL = 1;

export async function analyzeClientRequest(requestText, options = {}) {
  const sourceLanguage = options.sourceLanguage ?? 'auto';
  const outputLanguage = options.outputLanguage ?? 'en';
  const detected = options.detected ?? detectRequestScript(requestText);
  const languageMeta = buildLanguageMeta({ sourceLanguage, outputLanguage, detected });
  const systemInstruction = buildSystemInstruction(languageMeta);

  const ai = getGenAIClient();
  const explicitModel = process.env.GEMINI_MODEL?.trim();
  const modelsToTry = explicitModel ? [explicitModel] : FALLBACK_MODELS;

  let response;
  let lastTransientError = null;

  for (const model of modelsToTry) {
    for (let attempt = 0; attempt <= MAX_RETRIES_PER_MODEL; attempt += 1) {
      try {
        response = await ai.models.generateContent({
          model,
          contents: `Analyze the following client request and extract the structured brief strictly following the rules:\n\n"""\n${requestText}\n"""`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
            temperature: 0.1,
          },
        });
        lastTransientError = null;
        break;
      } catch (err) {
        if (isTransientError(err)) {
          lastTransientError = err;
          if (attempt < MAX_RETRIES_PER_MODEL) {
            await delay(700);
            continue;
          }
          break;
        }
        throw err;
      }
    }
    if (!lastTransientError) {
      break;
    }
  }

  if (lastTransientError || !response) {
    throw new AnalysisServiceBusyError(
      'The AI analysis service is temporarily experiencing high demand. Please try again in a few seconds.'
    );
  }

  const rawText = response?.text;
  if (!rawText || typeof rawText !== 'string') {
    throw new AnalysisResponseError('Model returned an empty response.');
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new AnalysisResponseError('Model returned invalid JSON.');
  }

  const validation = geminiAnalysisResponseSchema.safeParse(parsedJson);
  if (!validation.success) {
    throw new AnalysisResponseError('Model output did not match the expected analysis schema.');
  }

  const enriched = resolveAnalysisEvidence(requestText, validation.data);
  const withLanguageMeta = {
    ...enriched,
    languageMeta,
  };
  const enrichedValidation = analysisResponseSchema.safeParse(withLanguageMeta);
  if (!enrichedValidation.success) {
    throw new AnalysisResponseError('Resolved analysis output failed schema validation.');
  }

  return enrichedValidation.data;
}
