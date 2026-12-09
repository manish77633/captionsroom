# Caption metadata verification

| Command | Result | Output |
| --- | --- | --- |
| `npm test -- shared/caption-emphasis.test.ts` | Exit 0. Four tests passed. | [Unit](metadata-unit.txt) |
| `npm run check` | Exit 0. | [TypeScript](metadata-typecheck.txt) |
| `npm exec -- eslint shared/editor.ts shared/caption-emphasis.ts shared/caption-emphasis.test.ts frontend/app/editor/caption-presentation-controls.tsx frontend/app/editor/caption-tools.tsx frontend/app/editor/studio.tsx` | Exit 0. No diagnostics. | [Lint](metadata-lint.txt) |
| `npm exec -w frontend -- playwright test tests/caption-emphasis.spec.ts` | Exit 0. One test passed against localhost port 3000 with Microsoft Edge. | [Browser](metadata-browser.txt) |

The browser test confirms deterministic and manual word emphasis, label and grouping controls, undo and redo, save and reload, and byte-identical source timestamps. Existing Vitest config-loader and Node FORCE_COLOR/NO_COLOR warnings appear in the command output. The test does not implement or verify ASS parity.
