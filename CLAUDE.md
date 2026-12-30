# TunesVille (repository: fretlab) project instructions

TunesVille — Music Studio is a public, static guitar, bass and piano learning studio for beginners and improving players.
There is no backend, account system or build step. Read `SECURITY.md` for the release checklist and
defense layers; its rules apply to every change.

## Modules and source structure
Routes are defined by `navs` and the three instrument workspaces (Bass, Piano, Guitar) by `workspaces` in `app.js`.
Shared modules take their instrument from the active workspace. Root files are the production source.

| Module | Main files |
| --- | --- |
| Shell, navigation, Home, Fretboard, Ear training, audio | `app.js`, `curriculum.js` |
| Piano | `piano.js` |
| Guitar Studio: chord voicings, chord finder (bilingual in file, shared `gs*` helpers) | `guitar-chords.js`, `guitar.css` |
| Guitar Studio: smooth changes, one shape per chord for a whole progression (`gpPlan`, reusable; bilingual in file) | `guitar-positions.js` |
| Guitar Studio: accompaniment (strum and picking patterns, editable beat grid, playback; bilingual in file; reuses `gpPlan` shapes and Bass Song timing) | `guitar-accompaniment.js`, `guitar-accompaniment.css` |
| Guitar Studio: CAGED explorer | `caged.js` |
| Piano Companion: voicings, voice leading, two hands, chord finder (bilingual in file) | `companion.js`, `companion.css` |
| Piano Accompaniment: two-hand patterns, beat grid, playback (bilingual in file; reuses Companion voicings and Bass Song timing) | `accompaniment.js`, `accompaniment.css` |
| Songs: songbook, chord charts, import, transpose | `songs.js`, `discovery.js`, `spotify-local.js`, `chord-csv-worker.js` |
| Chord Intelligence: meaning, comparison and key context inside Piano Companion and Guitar Chord Studio (bilingual in file; no storage) | `chord-intel.js`, `chord-intel.css` |
| Progression Builder: editor, timing, playback, songbook export; harmony analysis, suggestions and substitutions (bilingual in file) | `builder.js`, `builder-harmony.js`, `builder.css` |
| Bass Song Companion: play along with grooves | `bass-song.js`, `bass-song.css` |
| Bass Fill Builder | `bass-fill.js`, `bass-fill.css`, `bass-genre.js`, `bass-genre.css`, `bass-editor.js`, `bass-editor.css` |
| Theory | `theory.js`, `theory-guide.js` |
| Vietnamese localization | `vi.js` |
| Colour themes (surfaces and accent only; note colours never change) | `theme.js`, `tunesville.css` |
| Address and history (`#/instrument/page`), restored practice choices | `session.js` |
| Shared input guards | `safety.js` |
| Design system (loaded last), disclosure `fold()` helper | `tunesville.css`, `app.js` |
| Page, CSP, script order | `index.html` |
| Regression tests and CI | `tests/stability.test.cjs`, `.github/workflows/stability.yml` |

`FretLab-v18/` is an archive. Never modify it, copy changes into it or treat it as current source.

## Architecture
- Vanilla HTML, CSS and JavaScript only: no framework, bundler, transpiler or runtime dependency.
- Must run as-is on GitHub Pages: relative asset paths, no server code, no custom response headers.
- Classic scripts share one global scope. Load order in `index.html` matters: `safety.js` first, `app.js` last.
- Pages render HTML strings into `#app`. Stop audio, timers and workers when leaving a page (see `go()`).
- `render()` records the place in the address; restoring from it must never start sound. A new page
  choice worth keeping after reload goes in `flSections` (`session.js`).
- When a shipped JS or CSS file changes, update the `?v=` cache version in `index.html`
  (the CSV worker's version is in `spotify-local.js`).
- `_config.yml` controls what Pages publishes. Keep the archive and tests excluded.
- Reuse existing helpers first: `safety.js` (`flOwn`, `flNumber`, `flString`, `flBool`, `flReadResponse`), chord definitions in `songs.js`
  (`songQualities`, `songExtendedQualities`),
  `app.js` (`escapeHTML`, `button`, `opts`, `toast`, `playNote`, `playSeq`, `stopSequence`) and the
  chord and scale logic already in the module. Do not add a parallel implementation.

## Design and responsive UI
- Cyber Minimal: dark, spacious, thin borders; glow only on selected or playing notes. Use the `style.css` `:root`
  variables (`--bg` #090B14, `--card` #121626, `--accent` #A89AFF, `--mint` chord tones #65CBD7,
  `--scale` scale tones #7088F5, `--warn` target/warning #F0BB70; piano keyboards use `--key-note`
  light blue #A9C4F5 for highlighted and left-hand keys and `--key-root` lilac #B9A5F2 for root and right-hand keys), not new colors. Never rely on color alone.
- Beginner-first: purpose, 2-4 essential controls, the instrument or task, playback, then `fold()` panels.
- Reuse existing classes and components. System font stack; no web fonts or CDNs.
- Check phone (360px), tablet, desktop and short landscape layouts. Keep touch targets usable,
  focus outlines visible, and `aria-*` labels on controls.

## English and Vietnamese
- Every user-facing string, including toasts, confirms, placeholders, `aria-label` and `title`, needs both
  languages. Most go in `vi.js` (exact entries, or regex rules for dynamic text).
- Guitar Studio pages hold both languages in code (`gsT`, `.gs-content`).
- Theory and Bass Fill also hold bilingual content in their own files; follow the local pattern.
- Do not translate song titles, lyrics, chord symbols, note names or user-entered values (see `viSkip`).

## Music accuracy and teaching
- Verify intervals, chord tones, scales, keys, tunings and fingerings; test all 12 roots when logic changes.
- Standard tuning: guitar E A D G B E, bass E A D G. Respect slash-chord bass notes.
- Explain in plain, beginner-friendly language: define a term when first used and say what to play or hear.

## Content rights
Do not import, bundle or reproduce copyrighted lyrics, tabs, charts, recordings or datasets without
authorization. Use original or public-domain examples. Users' own imports stay on their device.

## Security and user data
- Treat all input as untrusted: fields, files, XML, CSV, fetched pages, URLs and stored data.
  Validate, bound and escape it before use; never build handlers or markup from raw values.
- Do not loosen the CSP or add origins without explicit approval. Add no new inline scripts, `eval`
  or remote scripts. Existing inline event handlers are legacy, not a license to inject data into them.
- Never commit API keys, tokens, credentials or user songbooks. Frontend code cannot keep secrets.
- Preserve stored data: `localStorage` keys `fretlab-data-v1`, `fretlab-songbook-v1`,
  `fretlab-songbook-recovery-*`, `fretlab-builder-v1`, `fretlab-bass-fill-v1`, `fretlab-bass-genre-v1`, `fretlab-bass-guide-slow-v1`, `fretlab-bass-editor-v1`, `fretlab-bass-editor-fill-*`, `fretlab-bass-editor-draft-*`, `fretlab-bass-editor-migrated-v1`, `fretlab-bass-editor-recovery-*`, `fretlab-bass-editor-hidden-*`, `fretlab-lang-v1`, `fretlab-theme-v1` (colour theme, `theme.js`),
  `fretlab-companion-v1`, `fretlab-guitar-positions-v1` (difficulty, neck preferences and kept chord shapes), `fretlab-guitar-accompany-v1` (chosen pattern, typed chords and edited pattern bars; its chord lengths use `fretlab-bass-song-v1-gaccompany-manual` and `-gaccompany-picked`), `fretlab-solo-v1-*` (saved solos from the retired Solo Builder: nothing reads or writes them; never delete or reuse them), `fretlab-session-v1` (practice choices per page, kept in both `sessionStorage` and `localStorage`; only a page whose choices changed is written), `fretlab-song-transpose-v1-*` (one key per song's transpose setting), `fretlab-song-capo-v1-*` (one capo fret per song), `fretlab-song-practice-v1-*` (one key per song's practice tempo and beats per bar), `fretlab-bass-song-prefs-v1`, `fretlab-bass-song-v1-*` (beats per chord and tempo for one source, shared by Bass Song Companion and Piano Accompaniment; typed accompaniment chords use `accompany-manual`), `fretlab-accompany-v1`, `fretlab-instrument-v1` (guitar or bass; `data.instrument` is the fallback),
  and IndexedDB `fretlab-chordonomicon-v1`.
  In `fretlab-builder-v1`, `beats` is the usual chord length; `meter` (beats per bar) and each item's `beats` or
  `bass` (semitones above the root, scale chords only) are optional. Never rename, clear or change their shape without a
  backward-compatible migration that keeps the original recoverable.

## Testing
Run before every commit (Node 20+):

```bash
node --test tests/stability.test.cjs
```

Also run `node --check` on changed JS files. Add a regression check for new behavior or a fixed bug.
Never weaken, skip or delete a test to make it pass. Automated tests do not cover browsers or audio:
follow the manual checks in `SECURITY.md` for UI changes and say which ones were not run.

## Workflow
1. Preserve existing features unless the task says to change them.
2. Work on a feature branch; never commit or push directly to `main`.
3. Open a PR. The stability check must pass and the PR needs independent review.
4. Do not merge or deploy without the owner's explicit approval. Merging to `main` deploys production.

## Working efficiently
- Search first and read only the relevant parts; several source files are large and densely packed.
- Make focused edits that match the surrounding style. No unrelated refactoring or reformatting.
- Report concisely: what changed, what was verified, what was not.
