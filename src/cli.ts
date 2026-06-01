#!/usr/bin/env node
import { Command } from "commander";
import pc from "picocolors";
import { initConfig } from "./config.js";
import { formatResult } from "./formatters/index.js";
import { allRules } from "./rules/index.js";
import { scanProject } from "./scanner.js";
import type { OutputFormat, Severity } from "./types.js";
import { atLeast, filterBySeverity, isSeverity } from "./utils/severity.js";

type FailOn = Severity | "none";

const program = new Command();

program
  .name("ai-smell")
  .description("Detect code smells common in AI-generated and vibe-coded JavaScript/TypeScript.")
  .version("0.1.0")
  .argument("[paths...]", "files or directories to scan")
  .option("-f, --format <format>", "output format: human, json, sarif", "human")
  .option("--severity <severity>", "minimum severity to print: info, warning, error", "info")
  .option("--fail-on <severity>", "exit 1 on severity: none, info, warning, error", "error")
  .option("--strict", "exit 1 on warning or higher")
  .option("--config <path>", "path to .ai-smellrc JSON/JSONC config")
  .option("--ignore <glob>", "additional ignore glob; repeat or comma-separate", collectValues, [])
  .option("--max-findings <number>", "maximum number of findings to print", parsePositiveInteger)
  .option("--list-rules", "print available rules")
  .option("--init", "create .ai-smellrc.json")
  .action(async (paths: string[], options: CliOptions) => {
    try {
      if (options.listRules) {
        printRules();
        return;
      }

      if (options.init) {
        const configPath = await initConfig(process.cwd());
        process.stdout.write(`${pc.green("Config ready:")} ${configPath}\n`);
        return;
      }

      const format = parseFormat(options.format);
      const minSeverity = parseSeverity(options.severity, "--severity");
      const failOn = options.strict ? "warning" : parseFailOn(options.failOn);

      const result = await scanProject({
        paths,
        configPath: options.config,
        ignore: options.ignore,
        maxFindings: options.maxFindings,
      });

      const visibleResult = {
        ...result,
        findings: filterBySeverity(result.findings, minSeverity),
      };

      process.stdout.write(formatResult(visibleResult, format));

      if (failOn !== "none" && result.findings.some((finding) => atLeast(finding.severity, failOn))) {
        process.exitCode = 1;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${pc.red("error:")} ${message}\n`);
      process.exitCode = 2;
    }
  });

program.parseAsync();

interface CliOptions {
  format: string;
  severity: string;
  failOn: string;
  strict?: boolean;
  config?: string;
  ignore: string[];
  maxFindings?: number;
  listRules?: boolean;
  init?: boolean;
}

function collectValues(value: string, previous: string[]): string[] {
  return [...previous, ...value.split(",").map((item) => item.trim()).filter(Boolean)];
}

function parsePositiveInteger(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error("--max-findings must be a positive integer");
  }
  return parsed;
}

function parseFormat(value: string): OutputFormat {
  if (value === "human" || value === "json" || value === "sarif") {
    return value;
  }
  throw new Error("--format must be one of: human, json, sarif");
}

function parseSeverity(value: string, optionName: string): Severity {
  if (isSeverity(value)) {
    return value;
  }
  throw new Error(`${optionName} must be one of: info, warning, error`);
}

function parseFailOn(value: string): FailOn {
  if (value === "none") {
    return value;
  }
  return parseSeverity(value, "--fail-on");
}

function printRules(): void {
  for (const rule of allRules) {
    process.stdout.write(`${pc.bold(rule.id)} (${rule.meta.defaultSeverity})\n`);
    process.stdout.write(`  ${rule.meta.description}\n`);
  }
}
