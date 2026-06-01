# AI Code Smell Catalog

`ai-smell` is a CLI for finding patterns that show up often in AI-generated or vibe-coded JavaScript and TypeScript: fake error handling, overbroad catches, unused abstractions, hallucinated config keys, and dead UI states.

The goal is not to shame AI output. The goal is to make cleanup reviewable, repeatable, and useful in CI.

## Install

```sh
npm install -D ai-code-smell-catalog
npx ai-smell .
```

You can also run it without installing:

```sh
npx ai-code-smell-catalog .
```

## Usage

```sh
ai-smell [paths...] [options]
```

Examples:

```sh
ai-smell src
ai-smell . --strict
ai-smell src --format json
ai-smell . --format sarif > ai-smell.sarif
ai-smell . --ignore "**/*.generated.ts" --ignore "fixtures/**"
```

Useful options:

| Option | Description |
| --- | --- |
| `--format <human|json|sarif>` | Output format. Defaults to `human`. |
| `--severity <info|warning|error>` | Minimum severity to print. Defaults to `info`. |
| `--fail-on <none|info|warning|error>` | Minimum severity that exits with code 1. Defaults to `error`. |
| `--strict` | Equivalent to `--fail-on warning`. |
| `--config <path>` | Load a JSON/JSONC config file. |
| `--ignore <glob>` | Add an ignore glob. Can be repeated or comma-separated. |
| `--max-findings <number>` | Stop output after the first N findings. |
| `--list-rules` | Print available rules. |
| `--init` | Create `.ai-smellrc.json`. |

## Rules

| Rule | What it catches |
| --- | --- |
| `fake-error-handling` | Empty catches, log-only catches, and silent fallback returns such as `null`, `false`, `{}`, or `[]`. |
| `overbroad-catch` | Catch blocks and `.catch()` handlers that catch every error without narrowing, rethrowing, or rejecting. |
| `unused-abstraction` | Unreferenced abstraction-shaped declarations such as `UserService`, `BaseAdapter`, `Factory`, or `Strategy`. |
| `hallucinated-config-key` | Plausible but unsupported keys in common config files such as `tsconfig`, `vite`, `next`, `tailwind`, and `package.json`. |
| `dead-ui-state` | React state setters or reducer dispatch functions that are never used, plus constant JSX branches. |

## Config

Create a starter config:

```sh
ai-smell --init
```

Example `.ai-smellrc.json`:

```json
{
  "$schema": "./schema/ai-smell.schema.json",
  "include": ["**/*.{js,cjs,mjs,jsx,ts,tsx,json,jsonc}"],
  "ignore": ["**/node_modules/**", "**/dist/**", "**/coverage/**"],
  "rules": {
    "fake-error-handling": "warning",
    "overbroad-catch": "warning",
    "unused-abstraction": "info",
    "hallucinated-config-key": "warning",
    "dead-ui-state": "warning"
  },
  "knownConfigKeys": {
    "vite": ["storybook"],
    "package": ["customMetadata"]
  }
}
```

Set a rule to `false` or `"off"` to disable it.

## CI

Run the scanner in pull requests:

```sh
npx ai-smell . --strict
```

For code scanning platforms, emit SARIF:

```sh
npx ai-smell . --format sarif > ai-smell.sarif
```

## Community Roadmap

- More framework config schemas.
- Better confidence scoring and autofix suggestions.
- Baseline support for adopting in existing repositories.
- Language support beyond JS/TS.
- Rule packs contributed by maintainers of popular frameworks.

## Publishing

```sh
npm test
npm run build
npm run pack:check
npm publish --access public
```

## Contributing

Rules should be conservative by default. A good rule reports patterns that are recognizable, explainable, and actionable without requiring the scanner to know the whole application.
