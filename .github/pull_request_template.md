## What this changes

<!-- One tool per pull request. Name the tool and say what a person will see differently. -->

## Checked by hand in the app

`herdr-app check` loads a mod once and looks at its first screen only. The rest needs a person:

- [ ] I installed the tool the way its README says, on Herdr app version: <!-- e.g. 0.1.20 -->
- [ ] I went through every line of the tool's `RECIPE.md` → **Done when**, in the app, and each one holds.
- [ ] A screenshot or recording of the change is attached (for anything a person sees).

## What the tool can reach

- [ ] This change gives no mod a new reach (programs, network, files, app commands), **or** `ci/capabilities.json` is updated and the new reach is explained here and in the tool's README:

<!-- e.g. "default-shell now reads ~/.config/herdr-core/config.toml to show the current shell." -->

## Before asking for review

- [ ] `node ci/verify.mjs` and `npm test --prefix ci` pass.
- [ ] `node ci/herdr/check.mjs` passes, and `node ci/e2e/run.mjs` if the change touches what a scenario covers.
- [ ] `README.md` and `README.ko.md` of the tool say the same thing, and name the Herdr app version it was built on.
