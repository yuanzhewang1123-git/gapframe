# Working on Gapframe

Give every public release a new vMAJOR.MINOR.PATCH number following [CHANGELOG.md](CHANGELOG.md). Prepare the version before the final build, verify the Pages files and tag the tested commit. Use the same label for offline bundles. Keep the editor release separate from the project and timing format identifiers. Keep earlier tags intact.

Edit the Pages gallery in src/director.html, the classic studio in src/ and the Director editor in director/source/. Build the editor with npm ci --ignore-scripts and npm run build from director/. Run `node --test` and `node tools/build.mjs` from the repository root, then inspect the generated `index.html` and studio.html changes. Each editor is a single offline file with synthetic examples. Keep credentials, session exports and proprietary inputs outside this repository.

Timing values use signed integer milliseconds. Positive means A leads. Any new angle should carry its source crossings into the note and use the shared renderer and narration model. Document how ties, missing readings and time penalties affect the claim.

For a timing bug, add the smallest reproducible synthetic case. For visual changes, inspect both languages, both aspect ratios and a narrow viewport. When video code changes, validate the resulting file with a decoder and check that the three studio SRT cues span the full 15 seconds. Run `npm run test:media` with desktop Chrome and FFmpeg for video and audio changes. Keep the PCM fallback usable without an AAC encoder.

The separate 3D film uses the synthetic project in `film/bay.json` and seven cues per language. Run `python -B -m unittest discover -s film` with NumPy and `python -B film/verify.py` with FFmpeg to check the published clips. Keep raw frames, working models and credentials outside version control.
