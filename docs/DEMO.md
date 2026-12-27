# Infera — Product Demonstration Guide

**Tagline:** Clarify before you commit.  
**Core philosophy:** *AI suggests. Evidence supports. Humans decide.*

This guide demonstrates the current Round 3 product: evidence-aware analysis, multilingual clarification, persistent project workspaces, version history, and client collaboration.

Use a dedicated demo account and synthetic project content. Do not use confidential client messages in a public demonstration.

## 1. Product introduction (30 seconds)

Freelancers and small teams often receive informal requests such as "Build a modern website quickly." Infera preserves the original request, separates confirmed details from ambiguity and missing decisions, and creates an editable brief and checklist with traceable evidence. Users can save the work as a persistent project, track versions, and invite clients to review a fixed snapshot and submit decisions.

## 2. Recommended demo flow (6–8 minutes)

### Step A — Landing page and Clarity Engine

1. Open the Infera landing page.
2. Show the Clarity Engine 3D preview and Raw Request / Structured Brief interaction.
3. Explain that the 3D effect is CSS-based and respects touch input and reduced-motion preferences.
4. Select the request-analysis experience.

### Step B — Analyse an English request

Use this sample:

~~~text
  We run a breakfast cafe and need a modern 3-page website with fast checkout soon.
~~~

Keep the two leading spaces. Analyse the request and show:
- Original Request Preservation.
- Confirmed details and exact source quotes.
- Unclear wording such as "modern" and "soon".
- Missing decisions and clarification questions.
- The difference between evidence-backed and unverified suggestions.

Point out that the word "fast" must not match inside "breakfast". Repeated identical quotations are ambiguous rather than guessed.

### Step C — Multilingual analysis

Change the input and output language selectors and run separate synthetic examples.

Hindi:

~~~text
मेरी कंपनी के लिए एक आधुनिक वेबसाइट बनाइए। वेबसाइट जल्दी तैयार होनी चाहिए और दिखने में अच्छी होनी चाहिए। इसमें संपर्क फ़ॉर्म और एक डैशबोर्ड शामिल करें।
~~~

Gujarati:

~~~text
મારી કંપની માટે આધુનિક વેબસાઇટ બનાવો. વેબસાઇટ ઝડપથી તૈયાર થવી જોઈએ અને દેખાવમાં સારી હોવી જોઈએ. તેમાં સંપર્ક ફોર્મ અને ડેશબોર્ડ સામેલ કરો.
~~~

Mixed Gujarati-English:

~~~text
મારી company માટે modern website બનાવો. Homepage clean રાખો અને contact form ઉમેરો.
~~~

Show that:
- The requested output language controls generated explanations and questions.
- The server returns language metadata.
- The source evidence remains in the original language/script.
- Any translation is displayed separately as **AI translation — not source evidence**.
- Latin-only input is not confidently labelled English or Romanized Hindi/Gujarati by the deterministic script detector.

### Step D — Save a persistent project

1. Sign in using the demo account.
2. Save the analysis as a project.
3. Open the Projects page and show the saved project.
4. Reload the browser and reopen the project to demonstrate database persistence.
5. Explain the distinction: an unsaved analysis is temporary; a saved project is persisted in Supabase PostgreSQL.

### Step E — Edit the workspace

1. Edit the project brief.
2. Edit or complete a checklist item.
3. Add or revise a client clarification question.
4. Save the workspace.
5. Show that user edits do not rewrite the immutable analysis baseline or convert an unverified statement into verified evidence.

### Step F — Version history

1. Open version history.
2. Compare two saved versions.
3. Restore an earlier version.
4. Explain that restoration creates a new current workspace state while retaining the restored version's association with its original analysis.

### Step G — Client collaboration

1. Open the Share control on a saved project.
2. Select the exact version to share.
3. Choose an expiry between 1 and 90 days and select view/comment/decision permissions.
4. Generate and copy the share link.
5. Open it in a private/incognito browser window without signing in.
6. Show the fixed snapshot and the self-declared reviewer identity notice.
7. Submit a comment and, when permitted, a decision such as Confirm, Defer, or Request change.
8. Return to the owner workspace and refresh Client Decision History.
9. Revoke the share link and refresh the public page to demonstrate that access is no longer available.

Explain that the share link is pinned to a saved version. It does not silently change when the owner edits the current project.

### Step H — Export

1. Copy or download the Markdown brief.
2. Open the project report and print/PDF flow.
3. Show the language summary, original evidence quote, and separate AI translation label.

## 3. Useful edge cases to mention

- **Repeated identical quotes:** marked ambiguous rather than selecting an arbitrary occurrence.
- **Hallucinated or paraphrased quotes:** not accepted as exact source evidence.
- **Emoji and surrogate pairs:** evidence offsets use UTF-16 positions against the original request.
- **Indic combining marks and join controls:** Hindi/Gujarati word boundaries account for Unicode marks, ZWJ, and ZWNJ.
- **Mixed-language messages:** the detector reports mixed scripts; it does not claim full semantic language identification.
- **Latin-only requests:** English, Romanized Hindi, and Romanized Gujarati are not reliably distinguishable by script alone and are reported as unknown.
- **Edited deliverables:** user-modified wording is not silently left marked as evidence-backed.
- **View-only shares:** clients can inspect the snapshot but cannot comment or decide.
- **Expired or revoked links:** no longer expose the shared snapshot.

## 4. Data and identity notes

- Analysing a request does not automatically create a durable project. The user must sign in and save it.
- Saved project data is persisted in Supabase PostgreSQL.
- Supabase Auth manages account authentication.
- Public reviewers do not need an account. Reviewer names and emails are self-declared and are not verified identities.
- Public links grant access to the specific snapshot until expiry or revocation. Treat them as confidential access links.

## 5. Current limitations

- Devanagari script is treated as likely Hindi among the supported languages, but Devanagari is also used by Marathi, Nepali, and other languages.
- Romanized Hindi/Gujarati in Latin script cannot be reliably detected by the deterministic script detector.
- AI-generated explanations and translations can vary. Evidence verification validates quotations, not the correctness of every AI interpretation.
- AI evidence translations can be absent, redundant, or imperfect. They must never be treated as source evidence.
