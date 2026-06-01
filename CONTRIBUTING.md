# Contributing

Thanks for helping improve AI Code Smell Catalog.

## Local setup

```sh
npm install
npm test
npm run build
```

## Adding a rule

1. Add a file in `src/rules`.
2. Export the rule from `src/rules/index.ts`.
3. Add test coverage in `test`.
4. Update the README rule table.

Rules should favor clear signals over broad guesses. If a finding needs whole-program context that the scanner does not have, report it as `info` or skip it.

## Output compatibility

Keep JSON and SARIF output stable. Add fields, but avoid renaming or removing existing fields in a minor release.
