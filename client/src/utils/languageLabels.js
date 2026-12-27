export const AI_TRANSLATION_LABEL = 'AI translation — not source evidence';

export const INPUT_LANGUAGE_OPTIONS = [
  { value: 'auto', label: 'Auto detect' },
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi' },
  { value: 'gu', label: 'Gujarati' },
];

export const OUTPUT_LANGUAGE_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi' },
  { value: 'gu', label: 'Gujarati' },
];

const LANGUAGE_LABELS = {
  en: 'English',
  hi: 'Hindi',
  gu: 'Gujarati',
  mixed: 'Mixed-language input',
  auto: 'Auto',
  unknown: 'Not automatically identified',
};

/**
 * Returns a human-readable label for a language or detection code.
 * Never displays `'unknown'` as English.
 */
export function getLanguageLabel(code) {
  if (typeof code !== 'string') return LANGUAGE_LABELS.unknown;
  return LANGUAGE_LABELS[code] || LANGUAGE_LABELS.unknown;
}

/**
 * Safely normalizes language metadata for both new multilingual projects
 * and legacy records created before language metadata was stored.
 * Preserves `'auto'` and `'unknown'` without rewriting them to `'en'`.
 */
export function normalizeLanguageMetadata({
  sourceLanguage,
  outputLanguage,
  detectedLanguage,
} = {}) {
  const validSource =
    sourceLanguage === 'auto' ||
    sourceLanguage === 'en' ||
    sourceLanguage === 'hi' ||
    sourceLanguage === 'gu'
      ? sourceLanguage
      : 'en';

  const validOutput =
    outputLanguage === 'en' || outputLanguage === 'hi' || outputLanguage === 'gu'
      ? outputLanguage
      : 'en';

  const validDetected =
    detectedLanguage === 'hi' ||
    detectedLanguage === 'gu' ||
    detectedLanguage === 'mixed' ||
    detectedLanguage === 'unknown'
      ? detectedLanguage
      : 'unknown';

  return {
    sourceLanguage: validSource,
    outputLanguage: validOutput,
    detectedLanguage: validDetected,
  };
}

/**
 * Formats a concise human-readable language badge summary distinguishing
 * user preference from script detection.
 */
export function formatLanguageSummary(meta = {}) {
  const { sourceLanguage, outputLanguage, detectedLanguage } = normalizeLanguageMetadata(meta);
  const outputLabel = getLanguageLabel(outputLanguage);

  if (sourceLanguage === 'auto') {
    if (detectedLanguage === 'unknown') {
      return `Input: Auto · Language not automatically identified · Output: ${outputLabel}`;
    }
    return `Input: Auto · Detected: ${getLanguageLabel(detectedLanguage)} · Output: ${outputLabel}`;
  }

  return `Input: ${getLanguageLabel(sourceLanguage)} · Output: ${outputLabel}`;
}

/**
 * Returns a trimmed translation string or `null` when missing/empty.
 */
export function normalizeEvidenceTranslation(value) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}
