# Design System v2

## Identity

Modern Academic Editorial combines generous serif headlines, ink actions, blue selection, ruled lists and square records. Use the worksheet figure only when it explains the service. In the preview it shows a worked linear equation with an accessible text equivalent. Use the current Tutorama wordmark and its navy/cyan accent. Treat typographic treatments, step count and composition choices as candidates for approval.

## Ownership

- **Tokens.** src/components/design-v2/tokens.css defines typography, color, spacing, shape, touch and motion roles inside .v2. Its Tailwind 4 aliases map to the scoped semantic properties. Existing global app tokens are outside this layer.
- **Primitives.** src/components/design-v2/primitives.tsx uses the current shared Button busy behavior and the existing class join helper. Document, form, navigation and record treatments are opt-in. The preview uses the existing LandingWordmark and allowed read-only subject, grade, board and learning configuration.
- **Composition.** design-preview/app contains the navigation, typography selector, synthetic fixture state and sample screens. Business rules, events and transactions remain owned by the existing live code.
- **Build.** The separate Next.js static export uses next/font/local and the repository’s PostCSS configuration. Preview styles and fixtures are outside src/app.

## Token roles and contrast

| Role | Value | Guidance |
| --- | --- | --- |
| Paper, surface, soft | #FAFAF8, #FFFFFF, #F4F4F5 | Page field, documents, quiet grouping |
| Ink, pen | #09090B, #1E40AF | Primary actions and text, then editable or selected data |
| Muted | #62626D | Adjusted from the reference #71717A for small text |
| Decorative rule | #E4E4E7 | Separates records and sections |
| Essential boundary | #85858D | Form and secondary-action outlines |
| Inverse | #18181B | Local emphasis for the first-class offer |
| Danger, warning, success | #C62828, #795116, #15803D | Pair the text with explicit status words |
| Pen, danger, warning, success tints | #EDF2FC, #FFF1EF, #FBF2DF, #ECF7EF | Backgrounds for state labels and notices |

Computed sRGB examples are ink on white 19.90:1, muted on paper 5.76:1 and on soft 5.48:1, pen on its tint 7.77:1, error on its tint 5.11:1, warning on its tint 6.29:1, and success on its tint 4.57:1. Essential outlines are 3.66:1 on white and 3.50:1 on paper. Inverted light metadata is 13.96:1. Decorative hairlines carry no required state or affordance.

Type is 44/48px mobile and 72/72px desktop for hero, 32/40px and 40/48px for section/flow headings, 24/32px compact, 16/24px body, 14/20px supporting and 12/16px short meta. Use tabular numbers for prices, dates and times. The scale is rem-based for user settings and reflow.

Spacing follows 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96px. Phone gutters are 16px, tablet 32px and wide screens 48px. Use 20–24px document padding, rare elevation, 1px rules, square documents, 8px controls and 4px marks. The target minimum is 44px. Local feedback uses 180ms and resolves immediately under reduced motion. Font-candidate changes preserve state.

## Component recipes

| Component | API and example | States |
| --- | --- | --- |
| Action | look primary, secondary, text or icon. An icon-only control requires icon and aria-label. Use isLoading and loadingText with the existing handler. | Focus, hover, pressed, busy, retry, disabled. Busy disables repeated input. |
| TextField, SelectField, TextArea | label, hint, error, native control props. Give deterministic IDs if a form must move focus to its first error. | Label association, helper/error descriptions, invalid and disabled. |
| Choice | mode checkbox or radio, appearance chip, row or tile. Give radios a shared name and a fieldset legend. | Native checked semantics and visible mark, tinted selection and disabled. |
| Document, RuledList | Document accepts title, label, metadata, action and children. Use one heading per record and place related facts in a ruled list. | Empty or populated examples across forms and history. |
| StepHeader, DateStrip, ActionBar | StepHeader receives zero-based current and ordered labels. DateStrip receives typed dates, current value and selection handler. Use ActionBar sticky only where there is reserved room beneath controls. | Current step, selected date, compact Back, safe-area padding and short-viewport fallback. |
| AppointmentHeader, TutorEvidence, Status | Use date, time, subject and verified state. TutorEvidence has an initials fallback. | Assigned, awaiting assignment, completed, cancelled and rescheduled. |
| Receipt | Read-only line items, total, optional reference and status. Pass values from the server when later adopted in live routes. | Eligible and regular quotes, pending, failed, unavailable and confirmed samples. |
| Notice, Empty, Skeleton | Group a short title and the next action. Use error alerts sparingly and use a status region for asynchronous loading. | Invalid, loading, retry, empty, success and hold expiry. |

## Typography candidates

| Candidate | Display | Text | Meta |
| --- | --- | --- | --- |
| A, opening direction | Source Serif 4 | Inter | IBM Plex Mono |
| B, softer display | Newsreader | Manrope | IBM Plex Mono |

All fonts load locally. U+20B9 and ASCII digits were verified in the six font files, including Poppins for the wordmark. Both candidates use the same CSS role scale. Candidate B is loaded on demand. Source Serif 4, Inter, IBM Plex Mono and Newsreader binaries and SIL Open Font License 1.1 files come from Google Fonts at revision 97b86ff6f36da243cc5de16185f9e82eebec2970. The app’s existing Manrope and Poppins files retain their repository OFL notices. Keep notices with any redistribution.

## Asset register

- **Existing identity asset.** Tutorama LandingWordmark and the repository’s Poppins Bold. Use as supplied in the preview.
- **Original illustration and icons.** CSS graph-paper lesson, plain arithmetic worked example and local SVG line icons authored for this branch. The example is generic educational content, separate from any delivered learning report.
- **Candidate fonts.** Licensed for use in this review. Choice of final pairing remains a founder decision.
- **Comparison assets.** Prior audit screenshots and designer-reference screenshots are for evidence in the review package. Reuse approval is still needed for any designer-provided art in production.

Sources are the designer reference and design reference audit for visual direction, and the PRD 4.4 product and pre-redesign audit for business constraints. The prototype’s QR, vetting claims, review counts and roles are outside the preview.
