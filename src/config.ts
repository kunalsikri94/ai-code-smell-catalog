import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "jsonc-parser";
import type { ResolvedConfig, RuleSetting, ScanOptions, UserConfig } from "./types.js";
import { allRules } from "./rules/index.js";
import { isSeverity } from "./utils/severity.js";

export const DEFAULT_INCLUDE = ["**/*.{js,cjs,mjs,jsx,ts,tsx,json,jsonc}"];

export const DEFAULT_IGNORE = [
  "**/node_modules/**",
  "**/dist/**",
  "**/build/**",
  "**/coverage/**",
  "**/.git/**",
  "**/.next/**",
  "**/.nuxt/**",
  "**/.turbo/**",
  "**/.vercel/**",
  "**/vendor/**",
  "**/*.min.js",
  "**/package-lock.json",
  "**/pnpm-lock.yaml",
  "**/yarn.lock",
];

const CONFIG_FILES = [".ai-smellrc", ".ai-smellrc.json", "ai-smell.config.json"];

export async function resolveConfig(options: ScanOptions = {}): Promise<ResolvedConfig> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const userConfig = await loadUserConfig(cwd, options.configPath);
  const defaultRules = Object.fromEntries(allRules.map((rule) => [rule.id, rule.meta.defaultSeverity]));

  return {
    cwd,
    include: userConfig.include?.length ? userConfig.include : DEFAULT_INCLUDE,
    ignore: [...DEFAULT_IGNORE, ...(userConfig.ignore ?? []), ...(options.ignore ?? [])],
    rules: normalizeRules({ ...defaultRules, ...(userConfig.rules ?? {}) }),
    knownConfigKeys: userConfig.knownConfigKeys ?? {},
  };
}

export async function initConfig(cwd = process.cwd()): Promise<string> {
  const configPath = path.join(cwd, ".ai-smellrc.json");

  if (existsSync(configPath)) {
    return configPath;
  }

  const config: UserConfig = {
    include: DEFAULT_INCLUDE,
    ignore: DEFAULT_IGNORE.slice(0, 6),
    rules: Object.fromEntries(allRules.map((rule) => [rule.id, rule.meta.defaultSeverity])),
    knownConfigKeys: {
      vite: [],
      next: [],
      tailwind: [],
      package: [],
    },
  };

  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  return configPath;
}

async function loadUserConfig(cwd: string, explicitPath?: string): Promise<UserConfig> {
  const configPath = explicitPath ? path.resolve(cwd, explicitPath) : findConfig(cwd);
  if (!configPath) {
    return {};
  }

  const raw = await readFile(configPath, "utf8");
  const parsed = parse(raw) as UserConfig;
  return parsed && typeof parsed === "object" ? parsed : {};
}

function findConfig(cwd: string): string | undefined {
  return CONFIG_FILES.map((name) => path.join(cwd, name)).find((candidate) => existsSync(candidate));
}

function normalizeRules(rules: Record<string, RuleSetting>): Record<string, RuleSetting> {
  const normalized: Record<string, RuleSetting> = {};

  for (const [ruleId, setting] of Object.entries(rules)) {
    if (setting === false || setting === "off") {
      normalized[ruleId] = false;
      continue;
    }

    if (isSeverity(setting)) {
      normalized[ruleId] = setting;
    }
  }

  return normalized;
}
