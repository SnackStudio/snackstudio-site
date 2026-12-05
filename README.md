# SnackStudio

The website for SnackStudio, Zach Shallbetter's product and engineering studio in Spokane, WA. It is an interactive "edible" page: a cookie you bite, crumbs that fall under physics, and an opt-in camera mode that estimates a bite from your jaw. It is built with Vite and TypeScript, GSAP, Matter.js and on-device MediaPipe. No React, no 3D.

## Status

The default branch currently holds only this README, the license, `.gitignore` and the repository governance files. The application source, the `npm` scripts below, `MECHANICS.md` (the implementation record and its known gaps) and `deliverables/` are on the `feat/edible-studio` branch, in draft [pull request #1](https://github.com/SnackStudio/snackstudio-site/pull/1). The package is private and untagged, and the repository has no CI workflow. The site is a review build: some editorial content, commissioned audio and physical-run records were not supplied, and the pages say where content is missing.

## Development

From the `feat/edible-studio` branch:

```bash
npm install
npx playwright install chromium   # one-time browser install
npm run dev                       # local dev server
npm run build                     # type-check, build, write the offline shell and a 404 page
npm run preview -- --port 4173    # preview the build
npm test                          # Playwright tests, against the preview on port 4173
npm run audit                     # Lighthouse mobile profile, against the preview; Chrome required
npm run format                    # Prettier
```

Vercel builds with `npm run build`, serves `dist`, and runs the `/api/pantry` function. The shared jar and anonymous ghost crumbs need the two server-only Upstash Redis variables listed in `.env.example`; never expose them as Vite variables. Without that service the site works locally and no worldwide counts are shown.

## Camera and privacy

Camera use is opt-in. Frames stay in memory and go only to a landmark model that runs in the browser; model files and WASM runtimes are served from `public/models` and load only after you opt in. Nothing from the camera or landmarks is sent to the pantry API. Jaw landmarks estimate a bite; they cannot measure the edge of a real bitten cookie.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Conduct, support and security: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [SUPPORT.md](SUPPORT.md), [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
