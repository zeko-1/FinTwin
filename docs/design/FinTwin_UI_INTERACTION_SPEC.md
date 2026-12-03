# FinTwin | UI & Interaction Handoff

**For the implementation agent** · Arabic-first RTL · NMKKN MVP

## Start here

Build the four approved FinTwin screens as a responsive, interactive product. The images define the visual direction, not the data, the implementation or the entire behavior. **The dashboard must feel as responsive as the Cash Lab.** The goal is immediate, meaningful feedback when the user explores data, changes a scenario or saves a decision. The dashboard is reactive to user actions and data updates, not a live bank feed.

Read [PRD.md](../PRD.md) for product requirements and [ARCHITECTURE.md](../ARCHITECTURE.md) for calculation, storage and deployment boundaries. This document defines UI behavior. Preserve the existing release scope. Do not turn a mockup artifact, mislabeled value or extra icon into a new feature.

### How to use the attached references

| Reference | What to take from it |
|---|---|
| **[Latest four-screen board with a medium taupe background](FinTwin_UI.png)** | The approved UI direction. Company Data is top-right, Dashboard top-left, Cash Lab bottom-right, and Saved Decisions bottom-left. Use this for layout and color balance. Do not revert to the cream-heavy or all-dark iterations. |
| **Original standalone Cash Lab screenshot** | The structure and appearance of the 3D hero: two equal clear glass tanks, transparent liquid, visible bubbles, inlet/outlet pipes, and one shared reserve marker. Use the approved palette, not the old turquoise theme. |
| **User-supplied swatch sheet** | Java Brown `#231815`, Cerulean Blue `#A5BCD6`, Transparent Yellow `#F5EFC6`, Sceptre Red `#4D0E12`, and Potting Soil `#4A2E27`. Mid-tone taupe surfaces are derived from these tones. |
| **FinTwin_CashLab_Motion.html, if supplied** | A preview of the pointer ripples, rising bubbles and level transitions. Use it for interaction direction, not as the final renderer. |

## 1. Shared design and writing

- **Color balance:** medium warm taupe shell (starting point `#B6A596`), slightly lighter cards (starting point `#CBBBAB`), dark Java Brown ink. Reserve the deepest brown for the navigation rail and the inset 3D stage. Blue for selection, charts and the primary action. Use burgundy for warnings, cream yellow for the reserve and small accents, and Potting Soil as a supporting material tone. No turquoise, large ivory surfaces or all-dark shell.
- **Use the workshop identity approach:** keep a reusable grid, typography, button, card and motion system. Use a six-column desktop grid with generous gutters. Use Thmanyah Sans Medium/Regular if available to the team, otherwise one readable Arabic sans with those two weights. Use compact type and lower card heights where practical, but keep captions readable and touch targets comfortable.
- **Arabic first:** true RTL layout, stable navigation labels and accessible icon names. Format SAR and dates consistently. Use plain Arabic and specific action verbs. Keep a title, one helpful line where needed and one dominant action per screen or state. Hide optional explanations behind a clearly labeled detail control.
- **Useful motion only:** about 150 ms for control feedback, 300 ms for panel transitions, and up to 500 ms for a meaningful confirmation or level change. An interactive element should show hover, keyboard focus and a response. Static labels should not look clickable. No continuous pulsing KPI cards, auto-rotating charts, or animation that blocks input.
- **Input and access:** direct actions work by mouse, touch and keyboard. Respect reduced motion. Do not communicate risk by color alone. Keep a single-column mobile reading order, tap-friendly charts and a usable 2D lab fallback.

## 2. Required behavior by screen

### 1 · بيانات الشركة

- Offer `جرّب بيانات نموذجية`, `رفع Excel` and `إدخال يدوي`. The upload control supports both drop and a normal file picker. Do not make drag the only option.
- Reveal the relevant form or preview in place. Show concise inline validation and highlight a row with an issue. A user can correct or remove it before confirming. Keep entered values if validation fails.
- `تأكيد البيانات` commits the reviewed snapshot and leads to the dashboard. Show a clear success state. Cancel leaves the previous snapshot intact.

### 2 · الداشبورد

Use the current company baseline only. Do not show a lab scenario's numbers as the current plan.

| Component | Interaction and feedback |
|---|---|
| **Cash forecast** | Hover, focus or tap a month to show the exact projected month-end balance and reserve. Selecting a month highlights that point and updates a detail area with the selected month's receipts and payments. Keep the reserve line visible and distinguish “below reserve” from “out of cash”. |
| **Expense donut** | Hover/focus shows a category and value. Tap/click a slice or legend entry to show its transaction detail, with an obvious clear/reset action. It is a view filter, not a change to balances or the baseline. Use fixture categories and totals rather than numbers inferred from images. |
| **Cash in vs. cash out** | Compare receipts and payments for the selected month. Selecting a bar reveals its source items for that month without navigating away or editing the records. |
| **Upcoming movements** | Selecting a row shows amount, due and expected dates, and confirmed/assumed status. If relevant, an action opens the Cash Lab with that item selected. It does not silently apply a scenario. |

- Month selection is shared where the widgets show that month. Keep an explicit label for the current selection. Category filters must have a clear scope and reset.
- Make `اختبر قرار` the primary action. Handle no data and no breach with short, useful messages.

### 3 · مختبر السيولة

- Keep the **two matching glass tanks with liquid, small rising bubbles and inlet/outlet pipes** as the main visual. Use one scale, a fixed camera, and one shared reserve marker. Place before on the right and after on the left. Keep exact SAR numbers in readable HTML labels, outside the rendered scene.
- **Pointer response:** moving across either tank adds a gentle, damped ripple to that tank's liquid surface. Bubbles keep rising subtly during normal motion. Changing a month or selecting a tested alternative visibly changes the liquid level. The mouse changes appearance only, never balances, the reserve or the scenario.
- Use lightweight surface animation or a shader, not fluid physics. Avoid mandatory orbit controls, exaggerated splashes or camera motion. With reduced motion, keep stable levels and still bubbles or omit them entirely. Without 3D, the same controls update a 2D comparison and table.
- Keep six-month playback with play/pause and a clear selected-month state. Use the month dates in the expandable balances table or the 2D chart for direct selection instead of a separate row of month buttons. Scrubbing moves **both** tanks to the same selected month. In minimum mode, explicitly label the values as the lowest projected month-end balances across the six months.
- Show the tanks first when a comparison is ready. Reserve the tank area while WebGL initializes and show the 2D chart only when a compact view or a failed or unavailable 3D scene requires it. Place the purchase-month cards immediately below the tanks to preview flexible equipment alternatives. Keep locked hiring and other protected commitments visibly fixed. To apply an alternative, review it in the manual form and confirm before running a new simulation.
- Keep the selected alternative status, review link and replay controls compact. Place the balances table and reserve details in closed disclosures. Keep the first below-reserve month or a clear status for each plan visible in the reserve summary. Selecting a risky date in the chart or table reveals its receipts, payments and source movements without changing the run.
- Center Fin above the wider text composer and keep the supporting copy short. Voice and text share the same confirmation flow. Show a short listening state, one clarification at a time, the proposed change and a confirmation button. Keep the entire manual form collapsed by default, with collapsible categories inside. Links to a manual input open the relevant panel.
- After the run, place equal compact disclosure headers for `وش الخطوة التالية؟` and the report side by side when space permits. Show the recommended action in the closed summary and put a centered Save Decision action below both cards. Keep the reason, trade-off, assumptions, rerun condition, and report actions inside the disclosures. The action, trade-off, assumptions and trigger must remain available in the saved run and PDF. If no option passes, show the hold outcome and its gap in the next-step details.

### 4 · القرارات المحفوظة

- Selecting a scenario updates its detail panel without a full page reload. Show the saved date, next step, compact before/after comparison and the assumptions used.
- `حمّل PDF` exports the selected saved run. `أعد المحاكاة` opens the scenario on the latest snapshot for review, then saves a new run. The older result and report stay unchanged. In the demo, reopening works in the same browser.
- Show a helpful empty state and a clear path back to the lab. The result is a state of the current screen. The PDF is a download, not a fifth screen.

## 3. Implementation guardrails

- Bind the dashboard charts to the selected snapshot's baseline projection. Bind the lab, Twin explanation, next-step card and saved PDF to the correct `RunResult`. Do not implement arithmetic in chart components, canvas animation or prompts.
- Make all colors, spacing and motion timings reusable. Avoid using a screenshot as an interface background. Draw the visuals, labels and interactions as components. Use model values for chart series and tank height.
- Build the manual 2D input-to-PDF flow first, then dashboard interactions, then lab 3D motion and Twin voice. These share the same result path and can be tested separately.

## 4. Acceptance checks

- [ ] All four pages are navigable. Main actions, filters and states are usable by keyboard and on mobile.
- [ ] Dashboard month and category controls reveal the right detail and do not change the current plan. Charts and transaction detail agree.
- [ ] Mouse movement creates a visible ripple, then settles. It does not change either SAR label. Replay, scrub and 2D fallback use the same selected month for both plans.
- [ ] The command `أجّل المعدات، بس لا تغيّر التوظيف`, or the equivalent manual interaction, keeps hiring fixed. The tested minimum is **SAR 58,000** and the recommended minimum is **SAR 108,000** against a **SAR 100,000** reserve. The dashboard baseline is not the before-tank value.
- [ ] Saving, reloading and downloading preserve the same next step, assumptions and figures. Reduced-motion mode and AI/Mic/WebGL failure still allow completion.
