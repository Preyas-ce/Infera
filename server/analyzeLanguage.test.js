import test from 'node:test';
import assert from 'node:assert/strict';
import { detectRequestScript } from './utils/languageDetection.js';
import { buildLanguageMeta, buildSystemInstruction } from './analyzeService.js';
import {
  analyzeRequestSchema,
  analysisResponseSchema,
  geminiAnalysisResponseSchema,
} from './schema.js';
import { resolveAnalysisEvidence } from './evidenceResolver.js';

test('1. English Latin-only input returns unknown with Latin script metadata', () => {
  assert.deepEqual(detectRequestScript('Please build a 5-page marketing website.'), {
    detectedLanguage: 'unknown',
    detectedScripts: ['Latin'],
    isMixed: false,
  });
});

test('2. Hindi Devanagari-only input returns hi', () => {
  assert.deepEqual(detectRequestScript('हमें एक आधुनिक वेबसाइट चाहिए।'), {
    detectedLanguage: 'hi',
    detectedScripts: ['Devanagari'],
    isMixed: false,
  });
});

test('3. Gujarati-only input returns gu', () => {
  assert.deepEqual(detectRequestScript('અમને એક સરળ વેબસાઇટ જોઈએ છે.'), {
    detectedLanguage: 'gu',
    detectedScripts: ['Gujarati'],
    isMixed: false,
  });
});

test('4. Mixed Latin + Devanagari input returns mixed', () => {
  assert.deepEqual(detectRequestScript('हमें ecommerce website चाहिए with UPI।'), {
    detectedLanguage: 'mixed',
    detectedScripts: ['Devanagari', 'Latin'],
    isMixed: true,
  });
});

test('5. Mixed Latin + Gujarati input returns mixed', () => {
  assert.deepEqual(detectRequestScript('અમને booking portal જોઈએ છે with SMS.'), {
    detectedLanguage: 'mixed',
    detectedScripts: ['Gujarati', 'Latin'],
    isMixed: true,
  });
});

test('6. Mixed Devanagari + Gujarati input returns mixed', () => {
  assert.deepEqual(detectRequestScript('हमें वेबसाइट और એક પોર્ટલ જોઈએ છે.'), {
    detectedLanguage: 'mixed',
    detectedScripts: ['Devanagari', 'Gujarati'],
    isMixed: true,
  });
});

test('7. Romanized Hindi (Latin-only) returns unknown with Latin script metadata', () => {
  assert.deepEqual(detectRequestScript('Hume ek modern website chahiye next month tak.'), {
    detectedLanguage: 'unknown',
    detectedScripts: ['Latin'],
    isMixed: false,
  });
});

test('8. Romanized Gujarati (Latin-only) returns unknown with Latin script metadata', () => {
  assert.deepEqual(detectRequestScript('Amne ek simple website joie che payment sathe.'), {
    detectedLanguage: 'unknown',
    detectedScripts: ['Latin'],
    isMixed: false,
  });
});

test('9. Empty or whitespace-only string returns unknown with empty scripts', () => {
  assert.deepEqual(detectRequestScript(''), {
    detectedLanguage: 'unknown',
    detectedScripts: [],
    isMixed: false,
  });
  assert.deepEqual(detectRequestScript('   \n\t  '), {
    detectedLanguage: 'unknown',
    detectedScripts: [],
    isMixed: false,
  });
});

test('10. null, undefined, and non-string inputs return unknown safely', () => {
  for (const input of [null, undefined, 12345, {}, []]) {
    assert.deepEqual(detectRequestScript(input), {
      detectedLanguage: 'unknown',
      detectedScripts: [],
      isMixed: false,
    });
  }
});

test('11. Punctuation, digits, and emoji-only input returns unknown', () => {
  assert.deepEqual(detectRequestScript('12345 !?.,।॥ 🚀🎉'), {
    detectedLanguage: 'unknown',
    detectedScripts: [],
    isMixed: false,
  });
});

test('12. Input string is never mutated and unsupported scripts do not misclassify', () => {
  const sample = '  अમને 2026 🚀 website  ';
  const before = sample;
  const result = detectRequestScript(sample);
  assert.equal(sample, before);
  assert.deepEqual(result, {
    detectedLanguage: 'mixed',
    detectedScripts: ['Devanagari', 'Gujarati', 'Latin'],
    isMixed: true,
  });

  // Unsupported scripts (e.g., Arabic/Cyrillic) return unknown rather than guessing hi/gu
  assert.deepEqual(detectRequestScript('مرحبا بالعالم'), {
    detectedLanguage: 'unknown',
    detectedScripts: [],
    isMixed: false,
  });
});

test('13. analyzeRequestSchema applies language defaults and rejects invalid codes', () => {
  const legacy = analyzeRequestSchema.safeParse({
    requestText: 'Build a website for my company.',
  });
  assert.equal(legacy.success, true);
  assert.equal(legacy.data.sourceLanguage, 'auto');
  assert.equal(legacy.data.outputLanguage, 'en');

  for (const sourceLanguage of ['auto', 'en', 'hi', 'gu']) {
    for (const outputLanguage of ['en', 'hi', 'gu']) {
      const ok = analyzeRequestSchema.safeParse({
        requestText: 'Build a website for my company.',
        sourceLanguage,
        outputLanguage,
      });
      assert.equal(ok.success, true);
    }
  }

  assert.equal(
    analyzeRequestSchema.safeParse({
      requestText: 'Build a website for my company.',
      sourceLanguage: 'mr',
    }).success,
    false
  );
  assert.equal(
    analyzeRequestSchema.safeParse({
      requestText: 'Build a website for my company.',
      outputLanguage: 'es',
    }).success,
    false
  );
});

test('14. buildSystemInstruction respects precedence, mixed/unknown rules, and ambiguity examples', () => {
  // Explicit override takes precedence over detected language
  const overridePrompt = buildSystemInstruction({
    sourceLanguage: 'gu',
    outputLanguage: 'hi',
    detectedLanguage: 'hi',
    isMixed: false,
  });
  assert.match(overridePrompt, /explicitly selected Gujarati \(gu\)/i);
  assert.match(overridePrompt, /Hindi \(hi\)/i);

  // Auto + Devanagari
  const hiAuto = buildSystemInstruction({
    sourceLanguage: 'auto',
    outputLanguage: 'en',
    detectedLanguage: 'hi',
    isMixed: false,
  });
  assert.match(hiAuto, /Devanagari script.*likely uses Hindi/i);
  assert.match(hiAuto, /English \(en\)/i);

  // Auto + Gujarati
  const guAuto = buildSystemInstruction({
    sourceLanguage: 'auto',
    outputLanguage: 'en',
    detectedLanguage: 'gu',
    isMixed: false,
  });
  assert.match(guAuto, /Gujarati script/i);

  // Mixed script
  const mixedPrompt = buildSystemInstruction({
    sourceLanguage: 'auto',
    outputLanguage: 'gu',
    detectedLanguage: 'mixed',
    isMixed: true,
  });
  assert.match(mixedPrompt, /mixed-script content/i);
  assert.match(mixedPrompt, /Gujarati \(gu\)/i);

  // Unknown (Latin-only) must not claim English was confirmed
  const unknownPrompt = buildSystemInstruction({
    sourceLanguage: 'auto',
    outputLanguage: 'en',
    detectedLanguage: 'unknown',
    isMixed: false,
  });
  assert.match(unknownPrompt, /do not assume the detector confirmed English/i);

  // Evidence preservation & representative ambiguity examples
  assert.match(unknownPrompt, /जल्दी/);
  assert.match(unknownPrompt, /अच्छा/);
  assert.match(unknownPrompt, /आधुनिक/);
  assert.match(unknownPrompt, /ઝડપથી/);
  assert.match(unknownPrompt, /સારું/);
  assert.match(unknownPrompt, /આધુનિક/);
  assert.match(unknownPrompt, /quickly/);
  assert.match(unknownPrompt, /good/);
  assert.match(unknownPrompt, /modern/);
  assert.match(unknownPrompt, /evidenceTranslation/);
});

test('15. evidenceTranslation is optional/nullable, validated, and never affects evidence verification', () => {
  const guRaw = 'ઝડપથી વેબસાઇટ બનાવો.';
  const validGemini = {
    confirmed: [
      {
        item: 'Build a website',
        evidence: 'વેબસાઇટ બનાવો',
        evidenceTranslation: 'Build a website',
        reason: 'Explicitly requested.',
      },
      {
        item: 'Translated quote attempt',
        evidence: 'Build the website quickly',
        evidenceTranslation: null,
        reason: 'Should fail server-side verification.',
      },
    ],
    unclear: [
      {
        term: 'ઝડપથી',
        evidence: 'ઝડપથી વેબસાઇટ બનાવો',
        // omitted evidenceTranslation must also be valid
        reason: 'No concrete timeline specified.',
      },
    ],
    missing: [{ category: 'Deadline', reason: 'Exact launch date is missing.' }],
    brief: {
      overview: 'Build a website.',
      confirmedDeliverables: [
        { text: 'Website', evidence: 'વેબસાઇટ બનાવો' },
      ],
      unresolvedNote: 'Timeline to be confirmed.',
    },
    checklist: [
      { id: 'chk-1', task: 'Build website', status: 'confirmed', evidence: 'વેબસાઇટ બનાવો' },
    ],
    clientQuestions: [
      { priority: 1, question: 'What is the target launch date?', category: 'Deadline' },
    ],
  };

  assert.equal(geminiAnalysisResponseSchema.safeParse(validGemini).success, true);

  const enriched = resolveAnalysisEvidence(guRaw, validGemini);
  const languageMeta = buildLanguageMeta({
    sourceLanguage: 'auto',
    outputLanguage: 'en',
    detected: detectRequestScript(guRaw),
  });
  const finalPayload = { ...enriched, languageMeta };
  assert.equal(analysisResponseSchema.safeParse(finalPayload).success, true);

  // Verbatim Gujarati evidence stays untouched and verified
  assert.equal(enriched.confirmed[0].evidence, 'વેબસાઇટ બનાવો');
  assert.equal(enriched.confirmed[0].evidenceTranslation, 'Build a website');
  assert.equal(enriched.confirmed[0].evidenceSpan.verified, true);
  assert.equal(
    guRaw.slice(
      enriched.confirmed[0].evidenceSpan.start,
      enriched.confirmed[0].evidenceSpan.end
    ),
    'વેબસાઇટ બનાવો'
  );

  // Translated evidence is rejected even if evidenceTranslation is present/null
  assert.equal(enriched.confirmed[1].evidenceSpan.verified, false);
  assert.equal(enriched.confirmed[1].evidenceSpan.status, 'not_found');

  // Unclear Gujarati term with omitted evidenceTranslation resolves accurately
  assert.equal(enriched.unclear[0].termSpan.verified, true);
  assert.equal(
    guRaw.slice(enriched.unclear[0].termSpan.start, enriched.unclear[0].termSpan.end),
    'ઝડપથી'
  );

  // Malformed evidenceTranslation values fail validation
  const badTranslation = {
    ...validGemini,
    confirmed: [
      { ...validGemini.confirmed[0], evidenceTranslation: 12345 },
    ],
  };
  assert.equal(geminiAnalysisResponseSchema.safeParse(badTranslation).success, false);
});
