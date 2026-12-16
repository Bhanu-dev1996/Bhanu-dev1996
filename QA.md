# Verification results

- 32 SVGs (16 card designs × light/dark): strict XML parsing, positive dimensions, successful sharp rasterization, embedded WOFF2 header, no external asset URLs or scripts, README references, animation and reduced-motion CSS.
- Chromium browser at 850 px README width: loaded and decoded all 32 images with no page errors; visually inspected both complete light/dark layouts.
- Browser animation: checked header build, hold and clear phases. Reduced-motion mode verified directly on rendered SVG (computed animation name none, opacity 1) and across preview cards with Chromium's reduced-motion preference. Embedded JetBrains Mono loaded in browser.
- Local preview HTTP server: served exact generated HTML and SVG bytes. Self-contained offline preview decoded all SVGs.
- No-token fetch: exits successfully and prints a skip message.
- Mock GraphQL API: verified repository/language pagination, fork exclusion for language bytes, zero values, and labeled sample vs non-sample render behavior. Mock snapshot deleted before packaging.
- Determinism: generated README and SVG SHA-256 hashes matched across repeat sample renders.
- Live GitHub GraphQL authentication and scheduled workflow have not been run in the public profile repository. Initial statistical data is labeled sample data until an authenticated first fetch succeeds. No GitHub file or repository was modified.
