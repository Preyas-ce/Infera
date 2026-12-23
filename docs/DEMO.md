# Infera — Product Demonstration Guide

**Tagline:** Clarify before you commit.  
**Core philosophy:** *AI suggests. Evidence supports. Humans decide.*

---

## 1. Product Introduction (30 seconds)
Freelancers and small teams routinely receive vague client messages like *"Build a modern website quickly."* Infera preserves the exact client message, verifies every AI-extracted quote against exact UTF-16 character positions, flags vague wording and missing decisions, and turns confirmed facts into an editable brief, checklist, and prioritised client questions.

---

## 2. Recommended Demo Flow (3–4 minutes)

### Step A — Landing Page & The Clarity Engine
1. Open the landing page.
2. Move the cursor across **The Clarity Engine** 3D preview to show subtle depth tilt (automatically disabled on touch devices and when `prefers-reduced-motion` is enabled).
3. Toggle between **Raw Request** and **Structured Brief** to show how unstructured text transforms into verified findings.
4. Click **Review a project request**.

### Step B — Sample Client Request (Use This Exact Input)
Include **2 leading spaces** and the `"breakfast" / "fast"` word-boundary trap:

```text
  We run a breakfast cafe and need a modern 3-page website with fast checkout soon.
```

Highlight the **Paste**, **Clear**, and character-counter controls, then click **Analyse Request**.

### Step C — Evidence Verification & Cross-Referencing
1. Point out the live counts in the **Workspace Summary Bar**.
2. Show the **Request Preserved** card — the leading spaces and exact wording are untouched.
3. Notice that **`fast`** is highlighted in `fast checkout`, **not** inside `breakfast`.
4. Click **All / Unclear / Confirmed** filters.
5. Click a **Confirmed** card or **Unclear** card in the classification panel to focus the exact source span and open the inline detail panel.
6. Note the explicit disclaimer: *a highlighted match confirms wording exists, not that the AI interpretation is correct.*

### Step D — Brief Provenance & Editing
1. In **Project Brief**, show the `AI draft · verified quotes` badge and `Evidence-backed` deliverable buttons.
2. Click **Edit**, change the wording of an evidence-backed deliverable, and click **Save Changes**.
3. Show that the badge immediately updates to **`User-edited · review quote`** — modified wording is never silently left marked as evidence-backed.
4. Add a new deliverable to show **`User-added · unverified`**.
5. Click **Copy Brief** to show Markdown export with provenance labels (`[User-edited]`, `[User-added]`).
6. Click **Reset to AI Draft** → confirm to show the immutable AI baseline returns cleanly.

### Step E — Checklist & Independent Verification
1. Check off a task in **Deliverables Checklist** — show completion is independent of verification status.
2. Add a custom task (starts as `Needs clarification · user-added`) and change its status to `Confirmed (user-reviewed)` — never automatically labelled `quote-backed`.

### Step F — Prioritised Client Questions & Export
1. Show top-priority questions highlighted with Citrus (`P1`).
2. Reorder a question with **Up/Down**, edit its wording/category, and click **Copy Questions** and **Copy All**.

### Step G — Unsaved-Edits Safeguard
Click **New Request** in the header while edits exist to show the inline confirmation bar preventing accidental loss of work.

---

## 3. Useful Edge Cases to Mention
- **Repeated identical quotes:** Marked `ambiguous` (`start: null, end: null`) instead of guessing the first occurrence.
- **Hallucinated / paraphrased quotes:** Marked `not_found`, excluded from trusted `confirmedDeliverables`, and placed under **Unverified suggestions**.
- **Emoji / surrogate pairs:** UTF-16 offsets remain exact when emojis precede quotes.
- **Zero verified confirmed requirements:** Overview is replaced with `To be confirmed`, with the AI draft withheld separately for human review.
