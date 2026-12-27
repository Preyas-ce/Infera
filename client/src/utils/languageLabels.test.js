import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_TRANSLATION_LABEL,
  INPUT_LANGUAGE_OPTIONS,
  OUTPUT_LANGUAGE_OPTIONS,
  formatLanguageSummary,
  getLanguageLabel,
  normalizeEvidenceTranslation,
  normalizeLanguageMetadata,
} from './languageLabels.js';
import {
  formatBriefAndQuestions,
  formatEvidenceTranslationsMarkdown,
} from './formatters.js';

test('Input and output language options include expected defaults and codes', () => {
  assert.deepEqual(
    INPUT_LANGUAGE_OPTIONS.map((o) => o.value),
    ['auto', 'en', 'hi', 'gu']
  );
  assert.deepEqual(
    OUTPUT_LANGUAGE_OPTIONS.map((o) => o.value),
    ['en', 'hi', 'gu']
  );
});

test('normalizeLanguageMetadata preserves auto/unknown and falls back safely for legacy records', () => {
  // Legacy project missing all language metadata
  assert.deepEqual(normalizeLanguageMetadata({}), {
    sourceLanguage: 'en',
    outputLanguage: 'en',
    detectedLanguage: 'unknown',
  });

  // Auto preference MUST remain auto (never replaced by en)
  assert.deepEqual(
    normalizeLanguageMetadata({
      sourceLanguage: 'auto',
      outputLanguage: 'en',
      detectedLanguage: 'unknown',
    }),
    {
      sourceLanguage: 'auto',
      outputLanguage: 'en',
      detectedLanguage: 'unknown',
    }
  );

  assert.deepEqual(
    normalizeLanguageMetadata({
      sourceLanguage: 'auto',
      outputLanguage: 'hi',
      detectedLanguage: 'gu',
    }),
    {
      sourceLanguage: 'auto',
      outputLanguage: 'hi',
      detectedLanguage: 'gu',
    }
  );
});

test('formatLanguageSummary produces clear labels and never labels unknown as English', () => {
  assert.equal(
    formatLanguageSummary({
      sourceLanguage: 'auto',
      outputLanguage: 'en',
      detectedLanguage: 'gu',
    }),
    'Input: Auto · Detected: Gujarati · Output: English'
  );

  assert.equal(
    formatLanguageSummary({
      sourceLanguage: 'hi',
      outputLanguage: 'gu',
      detectedLanguage: 'hi',
    }),
    'Input: Hindi · Output: Gujarati'
  );

  assert.equal(
    formatLanguageSummary({
      sourceLanguage: 'auto',
      outputLanguage: 'en',
      detectedLanguage: 'unknown',
    }),
    'Input: Auto · Language not automatically identified · Output: English'
  );

  assert.equal(
    formatLanguageSummary({
      sourceLanguage: 'auto',
      outputLanguage: 'en',
      detectedLanguage: 'mixed',
    }),
    'Input: Auto · Detected: Mixed-language input · Output: English'
  );

  assert.equal(getLanguageLabel('unknown'), 'Not automatically identified');
});

test('normalizeEvidenceTranslation hides null, missing, and blank values', () => {
  assert.equal(normalizeEvidenceTranslation(null), null);
  assert.equal(normalizeEvidenceTranslation(undefined), null);
  assert.equal(normalizeEvidenceTranslation('   '), null);
  assert.equal(normalizeEvidenceTranslation(123), null);
  assert.equal(normalizeEvidenceTranslation('  Build a website  '), 'Build a website');
});

test('Markdown export includes supplementary translations with explicit non-evidence label and keeps quotes unchanged', () => {
  const emptyBlock = formatEvidenceTranslationsMarkdown({
    confirmed: [{ evidence: 'Build a site', evidenceTranslation: null }],
    unclear: [{ term: 'fast', evidence: 'fast site', evidenceTranslation: '   ' }],
  });
  assert.equal(emptyBlock, '');

  const md = formatBriefAndQuestions(
    { overview: 'Build a website.', confirmedDeliverables: ['Website'], unresolvedNote: 'TBC.' },
    [{ priority: 1, question: 'When is launch?', category: 'Deadline' }],
    [{ id: 'chk-1', task: 'Build site', status: 'confirmed', completed: false }],
    {
      languageMeta: { sourceLanguage: 'auto', outputLanguage: 'en', detectedLanguage: 'gu' },
      confirmed: [
        { evidence: 'વેબસાઇટ બનાવો', evidenceTranslation: 'Build a website' },
      ],
      unclear: [
        { term: 'ઝડપથી', evidence: 'ઝડપથી વેબસાઇટ બનાવો', evidenceTranslation: 'Build quickly' },
      ],
    }
  );

  assert.match(md, /Input: Auto · Detected: Gujarati · Output: English/);
  assert.match(md, /વેબસાઇટ બનાવો/);
  assert.match(md, /ઝડપથી/);
  assert.ok(md.includes(AI_TRANSLATION_LABEL));
  assert.match(md, /Build a website/);
  assert.match(md, /Build quickly/);
});
