# Snack Studio

This release checkout serves the studio website directly from `public/`. Its canonical origin is `https://snackstud.io`. Vercel serves the static directory with no build command. Git deployments are disabled in `vercel.json`.

## Preview and verify

Start a registered local preview from the checkout.

```sh
~/Projects/_worktrees/.register/reg serve studio-preview -- python3 -m http.server '{port}' --bind 127.0.0.1 --directory public
```

Pass the printed origin to the responsive check. It exercises navigation and selected interactions across phone, tablet, spanned and desktop layouts in Chrome.

```sh
~/Projects/_worktrees/.register/reg build --label responsive -- uv run --no-project --with playwright python scripts/check-responsive.py "$PREVIEW_ORIGIN"
```

## Discovery and sharing

Publish page titles, descriptions, canonical URLs and sharing metadata in the HTML head. Project and chapter cards are 1200 × 630 JPEGs in `public/social/`. Journal articles use their own cover artwork. Keep card dimensions, accessible descriptions and structured data in sync with the page.

Run `python3 scripts/site-index.py` after changing routes, titles or descriptions. Run `python3 scripts/site-index.py --check` to check the generated sitemap and text directory against the canonical pages. Concept studies and pages marked `noindex` are excluded.

## Analytics

The production hostname loads Vercel Web Analytics through `public/analytics.js`. The integration reports the canonical page URL and honors Global Privacy Control and Do Not Track. Local previews skip collection. Form contents are never passed to analytics.

Enable Web Analytics in the Vercel project for the release, then check that the analytics script loads on the deployed origin and a page view appears in the dashboard. [Vercel setup](https://vercel.com/docs/analytics/quickstart)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Conduct, support and security: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [SUPPORT.md](SUPPORT.md), [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
