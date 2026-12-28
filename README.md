# Snack Studio

This release checkout serves the studio website directly from `public/`. Its canonical origin is `https://snackstud.io`. Vercel serves the static directory with no build command. Git deployments are disabled in `vercel.json`.

## Preview and verify

Start a registered local preview from the checkout.

```sh
~/Projects/_worktrees/.register/reg serve studio-preview -- python3 scripts/preview.py '{port}'
```

Pass the printed origin to the responsive check. It checks homepage alignment, Work filters and artwork loading, Studio satellite scrolling, Approach comparisons and reduced motion, then exercises navigation and selected interactions across phone, tablet, spanned and desktop layouts in Chrome.

```sh
~/Projects/_worktrees/.register/reg build --label responsive -- uv run --no-project --with playwright python scripts/check-responsive.py "$PREVIEW_ORIGIN"
```

## Discovery and sharing

Publish page titles, descriptions, canonical URLs and sharing metadata in the HTML head. Project and chapter cards are 1200 × 630 JPEGs in `public/social/`. Journal articles use their own cover artwork. Keep card dimensions, accessible descriptions and structured data in sync with the page.

Run `python3 scripts/site-index.py` after changing routes, titles or descriptions. Run `python3 scripts/site-index.py --check` to check the generated sitemap and text directory against the canonical pages. Concept studies and pages marked `noindex` are excluded.

## Analytics

The production hostname loads Google Analytics 4 through `public/analytics.js`. Every page includes that script. It honors Global Privacy Control and Do Not Track. Local previews skip collection. Form contents are never passed to analytics. Vercel Web Analytics stays off.

After a release, check that `https://snackstud.io/analytics.js` serves the GA4 property and that a page view appears in GA4 Realtime.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Conduct, support and security: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [SUPPORT.md](SUPPORT.md), [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
