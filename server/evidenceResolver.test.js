import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveExactSpan,
  resolveTermSpanInEvidence,
  resolveAnalysisEvidence,
} from './evidenceResolver.js';
import { analyzeRequestSchema, analysisResponseSchema } from './schema.js';
import { buildHighlightedSegments } from '../client/src/utils/highlights.js';

function makeBaseAnalysis(overrides = {}) {
  return {
    confirmed: [],
    unclear: [],
    missing: [],
    brief: {
      overview: 'Build a website.',
      confirmedDeliverables: ['Website'],
      unresolvedNote: 'Timeline to be confirmed.',
    },
    checklist: [],
    clientQuestions: [],
    ...overrides,
  };
}

test('1. Unique exact quote with leading whitespace preserves exact offsets', () => {
  const raw = '   Build a 5-page marketing site.';
  const parsed = analyzeRequestSchema.safeParse({ requestText: raw });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.requestText, raw); // not trimmed

  const span = resolveExactSpan(raw, '5-page marketing site');
  assert.deepEqual(span, {
    start: 11,
    end: 32,
    verified: true,
    status: 'verified',
  });
  assert.equal(raw.slice(span.start, span.end), '5-page marketing site');
});

test('2. Trailing whitespace and multi-line requests preserve exact offsets', () => {
  const raw = '  Hi team,\n\nWe need a booking portal\nby June 15.   \n';
  const parsed = analyzeRequestSchema.safeParse({ requestText: raw });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.requestText, raw);

  const span = resolveExactSpan(raw, 'booking portal\nby June 15.');
  assert.equal(span.verified, true);
  assert.equal(raw.slice(span.start, span.end), 'booking portal\nby June 15.');
});

test('3. Repeated identical evidence quotes are marked ambiguous (never guessed)', () => {
  const raw = 'We need it soon. Really, We need it soon.';
  const span = resolveExactSpan(raw, 'We need it soon');
  assert.deepEqual(span, {
    start: null,
    end: null,
    verified: false,
    status: 'ambiguous',
  });
});

test('4. Missing or paraphrased evidence quote is marked not_found', () => {
  const raw = 'Please build a website for our bakery.';
  const span = resolveExactSpan(raw, 'create a bakery web app');
  assert.deepEqual(span, {
    start: null,
    end: null,
    verified: false,
    status: 'not_found',
  });

  // Case alteration must not silently match
  const caseSpan = resolveExactSpan(raw, 'Bakery');
  assert.equal(caseSpan.verified, false);
  assert.equal(caseSpan.status, 'not_found');
});

test('5. "fast" inside "breakfast" does not match as a boundary-aware unclear term', () => {
  const raw = 'We run a breakfast cafe and need a fast checkout.';
  const evSpan = resolveExactSpan(raw, 'We run a breakfast cafe');
  assert.equal(evSpan.verified, true);

  const falseTermSpan = resolveTermSpanInEvidence(raw, evSpan, 'fast');
  assert.deepEqual(falseTermSpan, {
    start: null,
    end: null,
    verified: false,
    status: 'not_found',
  });

  const trueEvSpan = resolveExactSpan(raw, 'need a fast checkout');
  const trueTermSpan = resolveTermSpanInEvidence(raw, trueEvSpan, 'fast');
  assert.equal(trueTermSpan.verified, true);
  assert.equal(raw.slice(trueTermSpan.start, trueTermSpan.end), 'fast');
});

test('6. Repeated unclear terms in different locations resolve only inside verified evidence', () => {
  const raw = 'Our modern office needs a modern landing page by Friday.';
  const evSpan = resolveExactSpan(raw, 'modern landing page');
  const termSpan = resolveTermSpanInEvidence(raw, evSpan, 'modern');

  assert.equal(termSpan.verified, true);
  assert.equal(termSpan.start, raw.indexOf('modern landing page'));
  assert.equal(raw.slice(termSpan.start, termSpan.end), 'modern');
});

test('7. Term occurring more than once inside the same evidence span is marked ambiguous', () => {
  const raw = 'Make it simple and keep the layout simple.';
  const evSpan = resolveExactSpan(raw, 'Make it simple and keep the layout simple.');
  assert.equal(evSpan.verified, true);

  const termSpan = resolveTermSpanInEvidence(raw, evSpan, 'simple');
  assert.deepEqual(termSpan, {
    start: null,
    end: null,
    verified: false,
    status: 'ambiguous',
  });
});

test('8. Punctuation and special characters match literally (no regex interpretation)', () => {
  const raw = 'Budget is ~$500 (or maybe $1,000+?) for v2.0 [draft].';
  const evSpan = resolveExactSpan(raw, '~$500 (or maybe $1,000+?)');
  assert.equal(evSpan.verified, true);
  assert.equal(raw.slice(evSpan.start, evSpan.end), '~$500 (or maybe $1,000+?)');

  const termSpan = resolveTermSpanInEvidence(raw, evSpan, '$1,000+?');
  assert.equal(termSpan.verified, true);
  assert.equal(raw.slice(termSpan.start, termSpan.end), '$1,000+?');
});

test('9. Emoji / surrogate-pair characters before evidence keep UTF-16 indices accurate', () => {
  const raw = '🚀🎉 Launching a new bakery site next month!';
  const quote = 'bakery site';
  const evSpan = resolveExactSpan(raw, quote);

  assert.equal(evSpan.verified, true);
  assert.equal(raw.slice(evSpan.start, evSpan.end), quote);

  const segments = buildHighlightedSegments(raw, {
    confirmed: [
      {
        id: 'confirmed-1',
        item: 'Bakery website',
        evidence: quote,
        reason: 'Explicitly requested.',
        evidenceSpan: evSpan,
      },
    ],
    unclear: [],
  });
  assert.equal(segments.map((s) => s.content).join(''), raw);
  assert.equal(segments.find((s) => s.type === 'highlight')?.content, quote);
});

test('10. Invalid, negative, or out-of-range offsets are ignored by highlight builder', () => {
  const raw = 'Build a portfolio site.';
  const segments = buildHighlightedSegments(raw, {
    confirmed: [
      {
        id: 'confirmed-1',
        item: 'Neg',
        evidence: 'Build',
        evidenceSpan: { start: -1, end: 5, verified: true },
      },
      {
        id: 'confirmed-2',
        item: 'OOR',
        evidence: 'site',
        evidenceSpan: { start: 10, end: 999, verified: true },
      },
      {
        id: 'confirmed-3',
        item: 'Reversed',
        evidence: 'site',
        evidenceSpan: { start: 10, end: 5, verified: true },
      },
      {
        id: 'confirmed-4',
        item: 'Unverified',
        evidence: 'Build',
        evidenceSpan: { start: 0, end: 5, verified: false },
      },
    ],
    unclear: [],
  });

  assert.equal(segments.length, 1);
  assert.equal(segments[0].type, 'text');
  assert.equal(segments[0].content, raw);
});

test('11. Overlapping confirmed and unclear spans preserve every underlying record', () => {
  const raw = 'Build a modern portfolio website.';
  const confirmedSpan = resolveExactSpan(raw, 'Build a modern portfolio website');
  const unclearEvSpan = resolveExactSpan(raw, 'a modern portfolio');
  const unclearTermSpan = resolveTermSpanInEvidence(raw, unclearEvSpan, 'modern');

  const segments = buildHighlightedSegments(raw, {
    confirmed: [
      {
        id: 'confirmed-1',
        item: 'Portfolio website',
        evidence: 'Build a modern portfolio website',
        reason: 'Explicitly stated.',
        evidenceSpan: confirmedSpan,
      },
    ],
    unclear: [
      {
        id: 'unclear-1',
        term: 'modern',
        evidence: 'a modern portfolio',
        reason: 'Subjective design term.',
        evidenceSpan: unclearEvSpan,
        termSpan: unclearTermSpan,
      },
    ],
  });

  // Exact reconstruction invariant
  assert.equal(segments.map((s) => s.content).join(''), raw);

  const modernSeg = segments.find((s) => s.content === 'modern');
  assert.ok(modernSeg);
  assert.equal(modernSeg.type, 'highlight');
  assert.equal(modernSeg.primaryKind, 'unclear');
  assert.equal(modernSeg.hasOverlap, true);
  assert.deepEqual(
    modernSeg.spans.map((s) => s.id),
    ['unclear-1', 'confirmed-1']
  );
});

test('12. Unverified confirmed items do not populate trusted brief deliverables', () => {
  const raw = 'Need help with a project soon.';
  const analysis = makeBaseAnalysis({
    confirmed: [
      {
        item: 'Mobile app',
        evidence: 'iOS and Android app',
        reason: 'Hallucinated quote.',
      },
    ],
    brief: {
      overview: 'Build a mobile app.',
      confirmedDeliverables: ['iOS app', 'Android app'],
      unresolvedNote: 'Dates unclear.',
    },
  });

  const enriched = resolveAnalysisEvidence(raw, analysis);
  const schemaCheck = analysisResponseSchema.safeParse(enriched);
  assert.equal(schemaCheck.success, true);

  // Record is preserved with unverified status (not silently dropped)
  assert.equal(enriched.confirmed.length, 1);
  assert.equal(enriched.confirmed[0].verificationStatus, 'unverified_quote');
  assert.equal(enriched.confirmed[0].evidenceSpan.verified, false);

  // Trusted confirmed deliverables cleared, suggestions preserved distinctly
  assert.deepEqual(enriched.brief.confirmedDeliverables, []);
  assert.deepEqual(enriched.brief.unverifiedSuggestions, ['iOS app', 'Android app']);
  assert.match(enriched.brief.unresolvedNote, /to be confirmed/i);
  assert.equal(enriched.meta.verifiedConfirmedCount, 0);
  assert.equal(enriched.meta.unverifiedConfirmedCount, 1);
});

test('13. Request validation rejects <5 trimmed chars and >5000 raw chars', () => {
  assert.equal(analyzeRequestSchema.safeParse({ requestText: '    ' }).success, false);
  assert.equal(analyzeRequestSchema.safeParse({ requestText: '  ab  ' }).success, false);
  assert.equal(analyzeRequestSchema.safeParse({ requestText: 'a'.repeat(5001) }).success, false);
  assert.equal(analyzeRequestSchema.safeParse({ requestText: 'a'.repeat(5000) }).success, true);
});

test('14. All confirmed requirements verified keeps linked deliverables, checklist, and overview status', () => {
  const raw = '  Build a 5-page bakery website with a contact form.  ';
  const analysis = makeBaseAnalysis({
    confirmed: [
      { item: '5-page bakery website', evidence: '5-page bakery website', reason: 'Explicit.' },
      { item: 'Contact form', evidence: 'a contact form', reason: 'Explicit.' },
    ],
    brief: {
      overview: 'Client requested a 5-page bakery website with a contact form.',
      confirmedDeliverables: [
        { text: '5-page bakery website', evidence: '5-page bakery website' },
        { text: 'Contact form', evidence: 'a contact form' },
      ],
      unresolvedNote: 'Timeline to be confirmed.',
    },
    checklist: [
      { id: 'chk-1', task: 'Build 5-page website', status: 'confirmed', evidence: '5-page bakery website' },
      { id: 'chk-2', task: 'Implement contact form', status: 'confirmed', evidence: 'a contact form' },
    ],
  });

  const enriched = resolveAnalysisEvidence(raw, analysis);
  assert.equal(analysisResponseSchema.safeParse(enriched).success, true);

  assert.equal(enriched.meta.verifiedConfirmedCount, 2);
  assert.equal(enriched.meta.verifiedDeliverableCount, 2);
  assert.equal(enriched.meta.unverifiedDeliverableCount, 0);
  assert.equal(enriched.meta.downgradedChecklistCount, 0);

  assert.deepEqual(enriched.brief.confirmedDeliverables, ['5-page bakery website', 'Contact form']);
  assert.deepEqual(enriched.brief.unverifiedSuggestions, []);
  assert.equal(enriched.brief.overviewStatus, 'ai_draft_from_verified_quotes');
  assert.equal(enriched.brief.overviewDraft, null);
  assert.deepEqual(enriched.brief.confirmedDeliverableItems[0].linkedConfirmedIds, ['confirmed-1']);
  assert.deepEqual(enriched.brief.confirmedDeliverableItems[1].linkedConfirmedIds, ['confirmed-2']);
  assert.equal(enriched.checklist[0].status, 'confirmed');
  assert.equal(enriched.checklist[0].provenanceStatus, 'evidence_backed');
  assert.equal(raw.slice(enriched.confirmed[0].evidenceSpan.start, enriched.confirmed[0].evidenceSpan.end), '5-page bakery website');
});

test('15. No confirmed requirements verified withholds AI overview and isolates suggestions', () => {
  const raw = 'Please make something nice for our launch.';
  const analysis = makeBaseAnalysis({
    confirmed: [
      { item: 'E-commerce store', evidence: 'online shop with Stripe', reason: 'Hallucinated.' },
    ],
    brief: {
      overview: 'Build an online shop with Stripe checkout.',
      confirmedDeliverables: [
        { text: 'Online shop', evidence: 'online shop with Stripe' },
      ],
      unresolvedNote: 'Scope unclear.',
    },
    checklist: [
      { id: 'chk-1', task: 'Integrate Stripe', status: 'confirmed', evidence: 'online shop with Stripe' },
    ],
  });

  const enriched = resolveAnalysisEvidence(raw, analysis);
  assert.equal(analysisResponseSchema.safeParse(enriched).success, true);

  assert.equal(enriched.meta.verifiedConfirmedCount, 0);
  assert.deepEqual(enriched.brief.confirmedDeliverables, []);
  assert.deepEqual(enriched.brief.unverifiedSuggestions, ['Online shop']);
  assert.equal(enriched.brief.overviewStatus, 'unverified_no_confirmed_evidence');
  assert.match(enriched.brief.overview, /to be confirmed/i);
  assert.equal(enriched.brief.overviewDraft, 'Build an online shop with Stripe checkout.');
  assert.equal(enriched.checklist[0].status, 'needs_clarification');
  assert.equal(enriched.checklist[0].provenanceStatus, 'unverified_downgraded');
  assert.equal(enriched.checklist[0].unverifiedReason, 'quote_not_found');
});

test('16. Mixed verified and unverified requirements include only verified-linked deliverables', () => {
  const raw = 'We need a landing page for our studio.';
  const analysis = makeBaseAnalysis({
    confirmed: [
      { item: 'Landing page', evidence: 'a landing page for our studio', reason: 'Explicit.' },
      { item: 'Blog CMS', evidence: 'built-in WordPress blog', reason: 'Unsupported.' },
    ],
    brief: {
      overview: 'Build a studio landing page and blog CMS.',
      confirmedDeliverables: [
        { text: 'Studio landing page', evidence: 'a landing page for our studio' },
        { text: 'WordPress blog CMS', evidence: 'built-in WordPress blog' },
        { text: 'Analytics setup', evidence: '' },
      ],
      unresolvedNote: 'Hosting to be confirmed.',
    },
    checklist: [
      { id: 'chk-1', task: 'Build studio landing page', status: 'confirmed', evidence: 'a landing page for our studio' },
      { id: 'chk-2', task: 'Set up WordPress blog', status: 'confirmed', evidence: 'built-in WordPress blog' },
      { id: 'chk-3', task: 'Confirm hosting', status: 'needs_clarification', evidence: null },
    ],
  });

  const enriched = resolveAnalysisEvidence(raw, analysis);
  assert.equal(analysisResponseSchema.safeParse(enriched).success, true);

  assert.equal(enriched.meta.verifiedConfirmedCount, 1);
  assert.equal(enriched.meta.unverifiedConfirmedCount, 1);
  assert.equal(enriched.meta.verifiedDeliverableCount, 1);
  assert.equal(enriched.meta.unverifiedDeliverableCount, 2);
  assert.equal(enriched.meta.downgradedChecklistCount, 1);

  assert.deepEqual(enriched.brief.confirmedDeliverables, ['Studio landing page']);
  assert.deepEqual(enriched.brief.unverifiedSuggestions, ['WordPress blog CMS', 'Analytics setup']);
  assert.equal(enriched.brief.unverifiedDeliverableItems[0].unverifiedReason, 'quote_not_found');
  assert.equal(enriched.brief.unverifiedDeliverableItems[1].unverifiedReason, 'no_supporting_evidence');
  assert.equal(enriched.brief.overviewStatus, 'ai_draft_needs_review');

  assert.equal(enriched.checklist[0].status, 'confirmed');
  assert.equal(enriched.checklist[0].provenanceStatus, 'evidence_backed');
  assert.equal(enriched.checklist[1].status, 'needs_clarification');
  assert.equal(enriched.checklist[1].originalStatus, 'confirmed');
  assert.equal(enriched.checklist[1].provenanceStatus, 'unverified_downgraded');
  assert.equal(enriched.checklist[2].status, 'needs_clarification');
  assert.equal(enriched.checklist[2].provenanceStatus, 'needs_clarification');
});

test('17. Checklist item and deliverable with no supporting evidence are never labelled confirmed/backed', () => {
  const raw = 'Create a portfolio site for a photographer.';
  const analysis = makeBaseAnalysis({
    confirmed: [
      { item: 'Portfolio site', evidence: 'a portfolio site', reason: 'Explicit.' },
    ],
    brief: {
      overview: 'Create a portfolio site.',
      confirmedDeliverables: [
        { text: 'Portfolio site', evidence: 'a portfolio site' },
        { text: 'SEO optimization', evidence: '   ' },
      ],
      unresolvedNote: 'Timeline to be confirmed.',
    },
    checklist: [
      { id: 'chk-1', task: 'Build portfolio', status: 'confirmed', evidence: 'a portfolio site' },
      { id: 'chk-2', task: 'Run SEO audit', status: 'confirmed', evidence: null },
      { id: 'chk-3', task: 'Add photographer bio', status: 'confirmed', evidence: 'for a photographer' },
    ],
  });

  const enriched = resolveAnalysisEvidence(raw, analysis);
  assert.equal(analysisResponseSchema.safeParse(enriched).success, true);

  // SEO deliverable has blank evidence -> unverified_suggestion
  assert.deepEqual(enriched.brief.confirmedDeliverables, ['Portfolio site']);
  assert.equal(enriched.brief.unverifiedDeliverableItems[0].unverifiedReason, 'no_supporting_evidence');

  // chk-2 has null evidence -> downgraded
  assert.equal(enriched.checklist[1].status, 'needs_clarification');
  assert.equal(enriched.checklist[1].provenanceStatus, 'unverified_downgraded');
  assert.equal(enriched.checklist[1].unverifiedReason, 'no_supporting_evidence');

  // chk-3 quotes valid text not linked to any verified confirmed item -> downgraded
  assert.equal(enriched.checklist[2].status, 'needs_clarification');
  assert.equal(enriched.checklist[2].provenanceStatus, 'unverified_downgraded');
  assert.equal(enriched.checklist[2].unverifiedReason, 'not_linked_to_confirmed');
});

test('18. Hindi (Devanagari) exact quote preserves UTF-16 offsets and matra word boundaries', () => {
  const raw = 'हमें एक आधुनिक वेबसाइट चाहिए।';
  const quote = 'एक आधुनिक वेबसाइट चाहिए';
  const evSpan = resolveExactSpan(raw, quote);

  assert.equal(evSpan.verified, true);
  assert.equal(raw.slice(evSpan.start, evSpan.end), quote);

  // Danda (।) is punctuation so it acts as a clean right word boundary
  const endTermSpan = resolveTermSpanInEvidence(raw, evSpan, 'चाहिए');
  assert.equal(endTermSpan.verified, true);
  assert.equal(raw.slice(endTermSpan.start, endTermSpan.end), 'चाहिए');

  const segments = buildHighlightedSegments(raw, {
    confirmed: [
      {
        id: 'confirmed-1',
        item: 'Modern website',
        evidence: quote,
        reason: 'Explicitly requested in Hindi.',
        evidenceSpan: evSpan,
      },
    ],
    unclear: [],
  });
  assert.equal(segments.map((s) => s.content).join(''), raw);
  assert.equal(segments.find((s) => s.type === 'highlight')?.content, quote);
});

test('19. Gujarati exact quote preserves UTF-16 offsets and punctuation boundaries', () => {
  const raw = 'અમને એક સરળ વેબસાઇટ જોઈએ છે, જે ઝડપી હોય.';
  const quote = 'સરળ વેબસાઇટ જોઈએ છે';
  const evSpan = resolveExactSpan(raw, quote);

  assert.equal(evSpan.verified, true);
  assert.equal(raw.slice(evSpan.start, evSpan.end), quote);

  const termSpan = resolveTermSpanInEvidence(raw, evSpan, 'સરળ');
  assert.equal(termSpan.verified, true);
  assert.equal(raw.slice(termSpan.start, termSpan.end), 'સરળ');

  const segments = buildHighlightedSegments(raw, {
    confirmed: [
      {
        id: 'confirmed-1',
        item: 'Simple website',
        evidence: quote,
        reason: 'Explicitly requested in Gujarati.',
        evidenceSpan: evSpan,
      },
    ],
    unclear: [],
  });
  assert.equal(segments.map((s) => s.content).join(''), raw);
});

test('20. Combining mark (matra/virama) prevents partial-word term matches in Hindi and Gujarati', () => {
  // Hindi: "काम" must NOT match inside "कामा" (next code point is matra U+093E \p{M})
  const hiRaw = 'हमें कामा के लिए पोर्टल और काम चाहिए।';
  const hiFirstEv = resolveExactSpan(hiRaw, 'हमें कामा के लिए');
  assert.equal(hiFirstEv.verified, true);
  assert.deepEqual(resolveTermSpanInEvidence(hiRaw, hiFirstEv, 'काम'), {
    start: null,
    end: null,
    verified: false,
    status: 'not_found',
  });

  const hiSecondEv = resolveExactSpan(hiRaw, 'और काम चाहिए');
  assert.equal(hiSecondEv.verified, true);
  const hiValid = resolveTermSpanInEvidence(hiRaw, hiSecondEv, 'काम');
  assert.equal(hiValid.verified, true);
  assert.equal(hiRaw.slice(hiValid.start, hiValid.end), 'काम');

  // Gujarati: "કામ" must NOT match inside "કામા" (next code point is matra U+0ABE \p{M})
  const guRaw = 'અમને કામા માટે પોર્ટલ અને કામ જોઈએ છે.';
  const guFirstEv = resolveExactSpan(guRaw, 'અમને કામા માટે');
  assert.equal(guFirstEv.verified, true);
  assert.deepEqual(resolveTermSpanInEvidence(guRaw, guFirstEv, 'કામ'), {
    start: null,
    end: null,
    verified: false,
    status: 'not_found',
  });

  const guSecondEv = resolveExactSpan(guRaw, 'અને કામ જોઈએ છે');
  assert.equal(guSecondEv.verified, true);
  const guValid = resolveTermSpanInEvidence(guRaw, guSecondEv, 'કામ');
  assert.equal(guValid.verified, true);
  assert.equal(guRaw.slice(guValid.start, guValid.end), 'કામ');

  // Virama (halant \p{M}) prevents partial match inside conjunct/inflected token
  const viramaRaw = 'हमें प्र का उदाहरण चाहिए।';
  const viramaEv = resolveExactSpan(viramaRaw, 'हमें प्र का');
  assert.equal(viramaEv.verified, true);
  assert.deepEqual(resolveTermSpanInEvidence(viramaRaw, viramaEv, 'प'), {
    start: null,
    end: null,
    verified: false,
    status: 'not_found',
  });
});

test('21. Indic join controls ZWJ (U+200D) and ZWNJ (U+200C) act as word characters', () => {
  const zwjRaw = 'प\u200Dर वाला शब्द';
  const zwjEv = resolveExactSpan(zwjRaw, 'प\u200Dर वाला');
  assert.equal(zwjEv.verified, true);
  assert.deepEqual(resolveTermSpanInEvidence(zwjRaw, zwjEv, 'प'), {
    start: null,
    end: null,
    verified: false,
    status: 'not_found',
  });
  assert.equal(resolveTermSpanInEvidence(zwjRaw, zwjEv, 'प\u200Dर').verified, true);

  const zwnjRaw = 'ક\u200Cર માટે શબ્દ';
  const zwnjEv = resolveExactSpan(zwnjRaw, 'ક\u200Cર માટે');
  assert.equal(zwnjEv.verified, true);
  assert.deepEqual(resolveTermSpanInEvidence(zwnjRaw, zwnjEv, 'ક'), {
    start: null,
    end: null,
    verified: false,
    status: 'not_found',
  });
  assert.equal(resolveTermSpanInEvidence(zwnjRaw, zwnjEv, 'ક\u200Cર').verified, true);
});

test('22. Mixed Hindi-English and Gujarati-English requests match untouched source accurately', () => {
  const hiEnRaw = 'हमें ecommerce website चाहिए with UPI payment।';
  const hiEnEv = resolveExactSpan(hiEnRaw, 'ecommerce website चाहिए');
  assert.equal(hiEnEv.verified, true);
  assert.equal(hiEnRaw.slice(hiEnEv.start, hiEnEv.end), 'ecommerce website चाहिए');

  const guEnRaw = 'અમને booking portal જોઈએ છે with SMS alerts.';
  const guEnEv = resolveExactSpan(guEnRaw, 'booking portal જોઈએ છે');
  assert.equal(guEnEv.verified, true);
  assert.equal(guEnRaw.slice(guEnEv.start, guEnEv.end), 'booking portal જોઈએ છે');

  const segments = buildHighlightedSegments(guEnRaw, {
    confirmed: [
      {
        id: 'confirmed-1',
        item: 'Booking portal',
        evidence: 'booking portal જોઈએ છે',
        reason: 'Mixed Gujarati-English request.',
        evidenceSpan: guEnEv,
      },
    ],
    unclear: [],
  });
  assert.equal(segments.map((s) => s.content).join(''), guEnRaw);
});

test('23. Repeated Hindi and Gujarati evidence quotes are marked ambiguous', () => {
  const hiRaw = 'जल्दी चाहिए। सच में जल्दी चाहिए।';
  assert.deepEqual(resolveExactSpan(hiRaw, 'जल्दी चाहिए'), {
    start: null,
    end: null,
    verified: false,
    status: 'ambiguous',
  });

  const guRaw = 'ઝડપી જોઈએ છે. ખરેખર ઝડપી જોઈએ છે.';
  assert.deepEqual(resolveExactSpan(guRaw, 'ઝડપી જોઈએ છે'), {
    start: null,
    end: null,
    verified: false,
    status: 'ambiguous',
  });
});

test('24. Translated paraphrases are unverified and forged model verified/offsets are ignored', () => {
  const raw = 'हमें एक नई वेबसाइट चाहिए।';
  const analysis = makeBaseAnalysis({
    confirmed: [
      {
        item: 'New website',
        evidence: 'We need a new website.',
        reason: 'Translated instead of verbatim quote.',
        verified: true,
        evidenceSpan: { start: 0, end: 10, verified: true, status: 'verified' },
      },
    ],
    brief: {
      overview: 'Build a new website.',
      confirmedDeliverables: [
        { text: 'New website', evidence: 'We need a new website.' },
      ],
      unresolvedNote: 'Timeline to be confirmed.',
    },
  });

  const enriched = resolveAnalysisEvidence(raw, analysis);
  assert.equal(enriched.confirmed[0].evidenceSpan.verified, false);
  assert.equal(enriched.confirmed[0].evidenceSpan.status, 'not_found');
  assert.equal(enriched.confirmed[0].verificationStatus, 'unverified_quote');
  assert.deepEqual(enriched.brief.confirmedDeliverables, []);
  assert.deepEqual(enriched.brief.unverifiedSuggestions, ['New website']);
  assert.equal(enriched.meta.verifiedConfirmedCount, 0);
  assert.equal(enriched.meta.unverifiedConfirmedCount, 1);
});

test('25. Danda (।) acts as a boundary for Hindi unclear terms in evidence', () => {
  const raw = 'वेबसाइट आधुनिक।';
  const evSpan = resolveExactSpan(raw, 'वेबसाइट आधुनिक।');
  assert.equal(evSpan.verified, true);
  const termSpan = resolveTermSpanInEvidence(raw, evSpan, 'आधुनिक');
  assert.equal(termSpan.verified, true);
  assert.equal(raw.slice(termSpan.start, termSpan.end), 'आधुनिक');
});
