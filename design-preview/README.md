# Tutorama Design System v2 preview

PRD 5.0 is a visual approval checkpoint. The preview is a separate, static Next.js app with a different entry point from Tutorama. The main product build has no preview route. The examples use synthetic React state and the preview has no auth, payment, analytics, persistence or environment file dependency.

## Run locally

From the repository root, use its installed dependencies.

    node node_modules/next/dist/bin/next build design-preview --webpack
    python -m http.server 3195 --bind 127.0.0.1 --directory design-preview/out

Open http://127.0.0.1:3195/ in your browser. The export in the review ZIP can also be served directly with the same command using its preview directory. Keep the server on loopback for private review.

## Review the compositions

- Landing establishes the chapter-led, local tutoring proposition, available subjects and current prices.
- Onboarding shows student basics, progressively revealed preferences, Back, validation and a review.
- Booking demonstrates topic search and selection, available IST slots, tutor assignment, a hold and review. The simulated confirmation is a selectable review state.
- Parent home shows the first-class offer, an upcoming appointment, an awaiting-assignment state, a repeat-booking entry and class history.

Use **Preview · sample data** in the masthead to reach typography and scenario controls. Changing a scenario resets that example. Changing typography preserves the active example. Candidate A is the opening choice for comparison and remains subject to founder approval.

## Verify

From the repository root:

    npm run lint
    node_modules/.bin/tsc --noEmit
    npm run build
    node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/class-time.mjs tests/checkout-signatures.mjs
    node node_modules/next/dist/bin/next build design-preview --webpack
    python design-preview/checks/preview.py --output /tmp/tutorama-v2-review --axe /path/to/axe.min.js

The last command requires the loopback preview server, Python Playwright, system Chromium and axe-core. Set the test URL with --url if needed. The browser script can also try the Playwright WebKit engine with --engine webkit where its host libraries are installed.

See [Design system guide](design-system.md) and [migration and event map](migration.md).
