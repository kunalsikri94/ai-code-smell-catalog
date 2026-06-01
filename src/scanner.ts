import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { parse as parseCode } from "@typescript-eslint/typescript-estree";
import fg from "fast-glob";
import { parse as parseJson, parseTree, type ParseError } from "jsonc-parser";
import { resolveConfig } from "./config.js";
import { allRules } from "./rules/index.js";
import type { Finding, ResolvedConfig, Rule, ScanOptions, ScanResult, Severity } from "./types.js";
import { isSeverity } from "./utils/severity.js";

const CODE_FILE = /\.(?:cjs|mjs|js|jsx|ts|tsx)$/;
const JSON_FILE = /\.jsonc?$/;

export async function scanProject(options: ScanOptions = {}): Promise<ScanResult> {
  const started = performance.now();
  const config = await resolveConfig(options);
  const files = await resolveFiles(config, options.paths?.length ? options.paths : ["."]);
  const findings: Finding[] = [];
  let filesScanned = 0;

  for (const absolutePath of files) {
    const fileFindings = await scanFile(absolutePath, config);
    if (fileFindings) {
      filesScanned += 1;
      findings.push(...fileFindings);
    }
  }

  findings.sort((a, b) => a.filePath.localeCompare(b.filePath) || a.line - b.line || a.column - b.column);

  const limited = typeof options.maxFindings === "number" ? findings.slice(0, options.maxFindings) : findings;

  return {
    cwd: config.cwd,
    filesScanned,
    findings: limited,
    durationMs: Math.round(performance.now() - started),
  };
}

async function scanFile(absolutePath: string, config: ResolvedConfig): Promise<Finding[] | undefined> {
  const relativePath = path.relative(config.cwd, absolutePath) || path.basename(absolutePath);
  const source = await readFile(absolutePath, "utf8");

  let ast: unknown;
  let jsonAst: unknown;
  let jsonValue: unknown;
  const parseFindings: Finding[] = [];

  if (CODE_FILE.test(absolutePath)) {
    try {
      ast = parseCode(source, {
        comment: true,
        errorOnUnknownASTType: false,
        jsx: /\.(jsx|tsx)$/.test(absolutePath),
        loc: true,
        range: true,
      });
    } catch (error) {
      if (error instanceof Error) {
        parseFindings.push(parseErrorFinding(relativePath, source, error));
      } else {
        throw error;
      }
    }
  } else if (JSON_FILE.test(absolutePath)) {
    const errors: ParseError[] = [];
    const treeErrors: ParseError[] = [];
    jsonValue = parseJson(source, errors, { allowTrailingComma: true, disallowComments: false });
    jsonAst = parseTree(source, treeErrors, {
      allowTrailingComma: true,
      disallowComments: false,
    });

    if (errors.length > 0 || treeErrors.length > 0) {
      parseFindings.push({
        ruleId: "parse-error",
        severity: "error",
        message: "Could not parse JSON/JSONC file.",
        filePath: relativePath,
        line: 1,
        column: 1,
        suggestion: "Fix syntax errors before scanning config keys.",
      });
    }
  } else {
    return undefined;
  }

  const activeFindings = activeRules(config).flatMap(({ rule, severity }) =>
    rule.run({
      filePath: relativePath,
      absolutePath,
      source,
      ast,
      jsonAst,
      jsonValue,
      config,
      severity,
    }),
  );

  return [...parseFindings, ...activeFindings];
}

async function resolveFiles(config: ResolvedConfig, inputs: string[]): Promise<string[]> {
  const files = new Set<string>();

  for (const input of inputs) {
    const absoluteInput = path.resolve(config.cwd, input);
    const inputStat = await safeStat(absoluteInput);

    if (!inputStat) {
      continue;
    }

    if (inputStat.isFile()) {
      files.add(absoluteInput);
      continue;
    }

    if (inputStat.isDirectory()) {
      const matches = await fg(config.include, {
        cwd: absoluteInput,
        absolute: true,
        dot: true,
        ignore: config.ignore,
        onlyFiles: true,
        unique: true,
      });

      for (const match of matches) {
        files.add(path.resolve(match));
      }
    }
  }

  return [...files].sort();
}

async function safeStat(filePath: string) {
  try {
    return await stat(filePath);
  } catch (error) {
    if (isNodeErrorCode(error, "ENOENT")) {
      return undefined;
    }

    throw error;
  }
}

function isNodeErrorCode(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && (error as NodeJS.ErrnoException).code === code;
}

function activeRules(config: ResolvedConfig): Array<{ rule: Rule; severity: Severity }> {
  return allRules.flatMap((rule) => {
    const setting = config.rules[rule.id] ?? rule.meta.defaultSeverity;
    if (setting === false || setting === "off") {
      return [];
    }

    return isSeverity(setting) ? [{ rule, severity: setting }] : [];
  });
}

function parseErrorFinding(filePath: string, source: string, error: Error): Finding {
  const message = error.message;
  const line = parseLine(message) ?? 1;
  return {
    ruleId: "parse-error",
    severity: "error",
    message,
    filePath,
    line,
    column: 1,
    snippet: source.split(/\r?\n/)[line - 1]?.trimEnd(),
    suggestion: "Fix syntax errors before running smell detection.",
  };
}

function parseLine(message: string): number | undefined {
  const match = message.match(/\((\d+):\d+\)/);
  return match ? Number(match[1]) : undefined;
}
