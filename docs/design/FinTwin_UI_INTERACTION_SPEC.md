# FinTwin | UI & Interaction Handoff

**For the implementation agent** · Arabic-first RTL · NMKKN MVP

## Start here

Build the four approved FinTwin screens as a responsive, interactive product. The images define the visual direction, not the data, the implementation or the entire behavior. **The dashboard must feel as responsive as the Cash Lab.** The goal is immediate, meaningful feedback when the user explores data, changes a scenario or saves a decision. The dashboard is reactive to user actions and data updates, not a live bank feed.

Read [PRD.md](../PRD.md) for product requirements and [ARCHITECTURE.md](../ARCHITECTURE.md) for calculation, storage and deployment boundaries. This document defines UI behavior. Preserve the existing release scope. Do not turn a mockup artifact, mislabeled value or extra icon into a new feature.

### How to use the attached references

| Reference | What to take from it |
|---|---|
| **User recording and [Liquid Glass Dashboard v2](https://preview.21st.dev/%40automateflows/components/liquid-glass-dashboard-v2)** | Current visual direction per D-042. Use the blue backdrop, translucent outer slab and nested cards, pill navigation, refraction/frost treatment, light/dark appearance and responsive motion. Use only FinTwin data, destinations, and financial features. |
| **[Original four-screen board with a medium taupe background](FinTwin_UI.png)** | Earlier reference for screen responsibilities and information order. The color palette, navigation treatment, and card system are superseded by D-042. |
| **Original standalone Cash Lab screenshot** | Keep the structure of the 3D hero: two equal clear glass tanks, transparent liquid, visible bubbles, inlet/outlet pipes, and one shared reserve marker. Adapt its materials to the current palette. |
| **Latest Cash Lab neon glass reference (D-046)** | Use the rounded glass vessels, saturated highlights and luminous pipework for the 3D scene only. Use the selected app appearance for the studio, and keep FinTwin's own labels, projections and controls. |
| **FinTwin_CashLab_Motion.html, if supplied** | A preview of the pointer ripples, rising bubbles and level transitions. Use it for interaction direction, not as the final renderer. |

## 1. Shared design and writing

- **Color and materials:** pale blue shell (`#CFE5F8`), ink (`#0E1F2A`), blue selection and forecast, mint for alternatives and coral for warnings. Use bright rims, blue shadows and a translucent blue-white slab with quieter inset cards. The 3D studio follows the current app's light sage or dark forest appearance, with its own neon accents in both themes (D-046).
- **Use a shared visual system:** Manrope for Latin type and Noto Sans Arabic for RTL. Keep the pill navigation on its own row below the appearance controls. On phones with enough height, dock it at the bottom and leave scroll space clear for it. Keep compact type and comfortable touch targets. Glass frost affects appearance only and never changes a projection or scenario.
- **Arabic first:** true RTL layout, stable navigation labels and accessible icon names. Format SAR and dates consistently. Use plain Arabic and specific action verbs. Keep a title, one helpful line where needed and one dominant action per screen or state. Hide optional explanations behind a clearly labeled detail control.
- **Useful motion only:** about 150 ms for control feedback, 300 ms for panel transitions, and up to 500 ms for a meaningful confirmation or level change. An interactive element should show hover, keyboard focus and a response. Static labels should not look clickable. No continuous pulsing KPI cards, auto-rotating charts, or animation that blocks input.
- **Page arrivals:** extend the welcome and sign-in fade to other screen destinations. On Overview, Company Data, Cash Lab and Saved Decisions, leave the shell and heading in place. As placeholders resolve, fade the real card contents in with a short downward motion, staggered by the visible rows from top to bottom. Do not delay links, move keyboard focus, cover the dock or replay the movement on same-page filters. Skip the movement for reduced-motion and print.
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
- In the 3D comparison, use coral for the tested plan, cyan for the alternative, and gold for the shared dashed reserve marker. Use the selected app appearance rather than the reference's brown studio (D-046). The 2D comparison keeps its existing theme palette. The glass panes stay clear at the center with a reflective rim. Changing appearance should not reset the composition, level, or selected month.
- Use the supplied Cash Lab before-and-after reference for near-square vessel faces, visible sidewalls and open tops, separate rounded plinths and curved pipes that meet the vessel sides. Give both vessels the same three-quarter turn rather than changing their relative scale. Keep the fixed shared view and do not copy the reference's sample months or balances.
- **Pointer response:** moving across either tank sends a visible, broad ripple across the liquid surface. Waves propagate and fade even during a continuous mouse sweep. With normal motion, gentle surface movement, rising bubbles and light traveling through the pipes are visual cues. Changing a month or selecting a tested alternative visibly changes the liquid level. Pointer and pipe motion never change the modeled level, balances, reserve or scenario.
- Use lightweight surface animation or a shader, not fluid physics. Avoid mandatory orbit controls, exaggerated splashes or camera motion. With reduced motion, keep stable levels and still bubbles or omit them entirely. Without 3D, the same controls update a 2D comparison and table.
- Keep six-month playback with play/pause and a clear selected-month state. Use the month dates in the expandable balances table or the 2D chart for direct selection instead of a separate row of month buttons. Scrubbing moves **both** tanks to the same selected month. In minimum mode, explicitly label the values as the lowest projected month-end balances across the six months.
- Show the tanks first when a comparison is ready. Reserve the tank area while WebGL initializes and show the 2D chart only when a compact view or a failed or unavailable 3D scene requires it. Place the purchase-month cards immediately below the tanks to preview flexible equipment alternatives. Keep locked hiring and other protected commitments visibly fixed. To apply an alternative, review it in the manual form and confirm before running a new simulation.
- Keep the selected alternative status, review link and replay controls compact. Place the balances table and reserve details in closed disclosures. Keep the first below-reserve month or a clear status for each plan visible in the reserve summary. Selecting a risky date in the chart or table reveals its receipts, payments and source movements without changing the run.
- Center Fin, a responsive translucent 3D character with saturated pink and cyan glass, above the wider text composer and keep the supporting copy short. Its outline continuously flows and reforms, and a local ripple spreads from the point under the pointer. Click or tap Fin to start the microphone, dictate across pauses, and press again to stop and place the finished text in the editable field. Use a short placeholder directed by locale. Keep the native microphone button accessible and independent of the renderer. Reserve the art space while the 3D scene starts, reveal it after the first complete frame, and use the matching SVG only if WebGL is unavailable or fails. Freeze decorative movement with reduced motion. Voice and text share the same confirmation flow. Show a listening state, one clarification at a time, the proposed change and a confirmation button. Keep the entire manual form collapsed by default, with collapsible categories inside. Links to a manual input open the relevant panel.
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
