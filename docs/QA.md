# Verification

Validated the single generated `index.html` from a local `file://` URL on Linux. The test data, including the built-in Waypost Registry, are synthetic.

| Check | Observed result |
| --- | --- |
| Node 24.24.0, built-in test runner | 18/18 groups passed. The independent generated cases check the shape of 780 scalar/array argument layouts. |
| Larger inputs | 500 entries / 2,000 fields indexed, searched and exported. Cases above input, field, depth and example budgets refused explicitly. |
| Headless Chromium 158.0.8127.0 | 135 checks passed with the browser context offline. Tested 22 viewport widths from 320 to 1,920 CSS pixels. |
| axe-core 4.14.1 | No automated WCAG 2 A/AA or 2.1 A/AA violations in six states: desktop inputs, overload comparison, import, quick guide, manual clipboard fallback and mobile sheet. |
| Headless Firefox 162.0 | 18 offline smoke checks passed: opening the demo, selecting an overload, reading outputs, nested search, invalid/valid import, event indexing, Markdown download, narrow view and demo reset. |
| Network and runtime | No externally addressed requests or uncaught page errors observed in either tested browser context. |
| Rebuild | `node scripts/build.cjs --check` confirms the release HTML matches its source files. |

## Scenarios

- The demo’s overloads yield different positional examples. The comparison points to input `[0]`; the comparison, tree and exported Markdown use the same zero-based positions.
- Unnamed and repeated tuple-field names stay positional, array dimension order is preserved, and missing event indexing information is not guessed.
- A declared fixed array larger than the preview budget remains exact in the signature and Markdown, while JSON download and copy are disabled for the unrepresentable preview. A dynamic outer array can instead be illustrated as empty.
- Invalid text, oversized files and a valid empty ABI were tested separately. An invalid import leaves the previous notebook intact. Filters do not remove entries from exported documentation.
- The browser downloaded and read back actual JSON and Markdown files. The Chromium test exercised keyboard expand/collapse and dialog dismissal; a touch-emulated viewport exercised browsing, selecting an entry and importing. The screenshot files were captured directly from this tested demo.
- Clipboard rejection opens the selectable-text fallback. Successful and rejected write responses were exercised with browser-side test doubles. Access to a real operating-system clipboard is **not** claimed.

## Reproduce locally

The app and Node tests do not need Python. To repeat the optional browser suite, use an existing Python environment with Playwright and its browser(s); no browser dependency is bundled in the product. If using non-default executable locations, set their paths explicitly.

```sh
node scripts/build.cjs && node --test tests/core.test.cjs
CHROMIUM_BIN=/path/to/chromium AXE_PATH=/path/to/axe.min.js python tests/browser.py --out .test-output
FIREFOX_BIN=/path/to/playwright-firefox python tests/firefox_smoke.py
```

Without `AXE_PATH`, the Chromium suite skips the six axe scans. The Firefox smoke test requires a Playwright-compatible Firefox build. Browser tests do not contact a real chain or contract. Safari/WebKit, an actual phone, screen-reader use and operating-system clipboard integration were not tested. Automated accessibility results are not a full accessibility audit.
