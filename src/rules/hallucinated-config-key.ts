import path from "node:path";
import type { Node as JsonNode } from "jsonc-parser";
import type { Finding, Rule } from "../types.js";
import {
  AnyNode,
  identifierName,
  isNode,
  keyName,
  locOf,
  nodeText,
  sourceLine,
  traverse,
  unwrapExpression,
} from "../utils/ast.js";

type ConfigKind = "package" | "tsconfig" | "vite" | "next" | "tailwind";

interface Schema {
  label: string;
  rootKeys: Set<string>;
  nested?: Record<string, Set<string>>;
  suspiciousOnly?: boolean;
}

const PACKAGE_ROOT_KEYS = new Set([
  "name",
  "version",
  "description",
  "keywords",
  "homepage",
  "bugs",
  "license",
  "author",
  "contributors",
  "funding",
  "files",
  "main",
  "module",
  "browser",
  "types",
  "typings",
  "bin",
  "man",
  "directories",
  "repository",
  "scripts",
  "config",
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "peerDependenciesMeta",
  "optionalDependencies",
  "bundledDependencies",
  "bundleDependencies",
  "overrides",
  "engines",
  "os",
  "cpu",
  "private",
  "publishConfig",
  "workspaces",
  "type",
  "exports",
  "imports",
  "sideEffects",
  "packageManager",
  "volta",
  "eslintConfig",
  "prettier",
  "browserslist",
  "lint-staged",
  "husky",
  "commitlint",
  "nyc",
  "jest",
  "vitest",
  "ava",
  "xo",
  "tsup",
  "unpkg",
  "jsdelivr",
]);

const TSCONFIG_ROOT_KEYS = new Set([
  "$schema",
  "extends",
  "compilerOptions",
  "files",
  "include",
  "exclude",
  "references",
  "watchOptions",
  "typeAcquisition",
  "compileOnSave",
  "ts-node",
]);

const TSCONFIG_COMPILER_KEYS = new Set([
  "allowArbitraryExtensions",
  "allowImportingTsExtensions",
  "allowJs",
  "allowSyntheticDefaultImports",
  "allowUmdGlobalAccess",
  "allowUnreachableCode",
  "allowUnusedLabels",
  "alwaysStrict",
  "assumeChangesOnlyAffectDirectDependencies",
  "baseUrl",
  "checkJs",
  "composite",
  "customConditions",
  "declaration",
  "declarationDir",
  "declarationMap",
  "diagnostics",
  "disableReferencedProjectLoad",
  "disableSizeLimit",
  "disableSolutionSearching",
  "disableSourceOfProjectReferenceRedirect",
  "downlevelIteration",
  "emitBOM",
  "emitDeclarationOnly",
  "emitDecoratorMetadata",
  "esModuleInterop",
  "exactOptionalPropertyTypes",
  "experimentalDecorators",
  "explainFiles",
  "extendedDiagnostics",
  "forceConsistentCasingInFileNames",
  "generateCpuProfile",
  "importHelpers",
  "importsNotUsedAsValues",
  "incremental",
  "inlineSourceMap",
  "inlineSources",
  "isolatedDeclarations",
  "isolatedModules",
  "jsx",
  "jsxFactory",
  "jsxFragmentFactory",
  "jsxImportSource",
  "keyofStringsOnly",
  "lib",
  "listEmittedFiles",
  "listFiles",
  "listFilesOnly",
  "locale",
  "mapRoot",
  "maxNodeModuleJsDepth",
  "module",
  "moduleDetection",
  "moduleResolution",
  "moduleSuffixes",
  "newLine",
  "noCheck",
  "noEmit",
  "noEmitHelpers",
  "noEmitOnError",
  "noErrorTruncation",
  "noFallthroughCasesInSwitch",
  "noImplicitAny",
  "noImplicitOverride",
  "noImplicitReturns",
  "noImplicitThis",
  "noImplicitUseStrict",
  "noLib",
  "noPropertyAccessFromIndexSignature",
  "noResolve",
  "noStrictGenericChecks",
  "noUncheckedIndexedAccess",
  "noUncheckedSideEffectImports",
  "noUnusedLocals",
  "noUnusedParameters",
  "out",
  "outDir",
  "outFile",
  "paths",
  "plugins",
  "preserveConstEnums",
  "preserveSymlinks",
  "preserveValueImports",
  "preserveWatchOutput",
  "pretty",
  "reactNamespace",
  "removeComments",
  "resolveJsonModule",
  "resolvePackageJsonExports",
  "resolvePackageJsonImports",
  "rewriteRelativeImportExtensions",
  "rootDir",
  "rootDirs",
  "skipDefaultLibCheck",
  "skipLibCheck",
  "sourceMap",
  "sourceRoot",
  "strict",
  "strictBindCallApply",
  "strictBuiltinIteratorReturn",
  "strictFunctionTypes",
  "strictNullChecks",
  "strictPropertyInitialization",
  "stripInternal",
  "suppressExcessPropertyErrors",
  "suppressImplicitAnyIndexErrors",
  "target",
  "traceResolution",
  "tsBuildInfoFile",
  "typeRoots",
  "types",
  "useDefineForClassFields",
  "useUnknownInCatchVariables",
  "verbatimModuleSyntax",
  "watch",
]);

const VITE_KEYS = new Set([
  "appType",
  "assetsInclude",
  "base",
  "build",
  "cacheDir",
  "clearScreen",
  "css",
  "customLogger",
  "define",
  "envDir",
  "envPrefix",
  "esbuild",
  "json",
  "legacy",
  "logLevel",
  "mode",
  "optimizeDeps",
  "plugins",
  "preview",
  "publicDir",
  "resolve",
  "root",
  "server",
  "ssr",
  "test",
  "worker",
]);

const NEXT_KEYS = new Set([
  "allowedDevOrigins",
  "assetPrefix",
  "basePath",
  "cleanDistDir",
  "compiler",
  "compress",
  "crossOrigin",
  "devIndicators",
  "distDir",
  "env",
  "eslint",
  "experimental",
  "exportPathMap",
  "generateBuildId",
  "headers",
  "httpAgentOptions",
  "i18n",
  "images",
  "logging",
  "modularizeImports",
  "onDemandEntries",
  "output",
  "outputFileTracing",
  "pageExtensions",
  "poweredByHeader",
  "productionBrowserSourceMaps",
  "reactStrictMode",
  "redirects",
  "rewrites",
  "sassOptions",
  "serverExternalPackages",
  "skipMiddlewareUrlNormalize",
  "skipTrailingSlashRedirect",
  "trailingSlash",
  "transpilePackages",
  "turbopack",
  "typescript",
  "webpack",
]);

const TAILWIND_KEYS = new Set([
  "blocklist",
  "content",
  "corePlugins",
  "darkMode",
  "experimental",
  "future",
  "important",
  "mode",
  "plugins",
  "prefix",
  "presets",
  "safelist",
  "separator",
  "theme",
]);

const SUSPICIOUS_PACKAGE_KEYS =
  /(?:config|compiler|compile|build|bundle|deploy|deployment|framework|plugin|preset|runtime|server|client|transpile|optimize|optimization|typescript|vite|next|tailwind|webpack)/i;

const SCHEMAS: Record<ConfigKind, Schema> = {
  package: {
    label: "package.json",
    rootKeys: PACKAGE_ROOT_KEYS,
    suspiciousOnly: true,
  },
  tsconfig: {
    label: "tsconfig",
    rootKeys: TSCONFIG_ROOT_KEYS,
    nested: {
      compilerOptions: TSCONFIG_COMPILER_KEYS,
    },
  },
  vite: {
    label: "Vite config",
    rootKeys: VITE_KEYS,
  },
  next: {
    label: "Next.js config",
    rootKeys: NEXT_KEYS,
  },
  tailwind: {
    label: "Tailwind config",
    rootKeys: TAILWIND_KEYS,
  },
};

export const hallucinatedConfigKeyRule: Rule = {
  id: "hallucinated-config-key",
  meta: {
    name: "Hallucinated config key",
    description: "Detects plausible but unsupported keys in common project configuration files.",
    category: "configuration",
    defaultSeverity: "warning",
  },
  run(context) {
    const kind = configKind(context.filePath);
    if (!kind) {
      return [];
    }

    if (context.jsonAst) {
      return inspectJsonConfig(context, kind);
    }

    if (context.ast && ["vite", "next", "tailwind"].includes(kind)) {
      return inspectJsConfig(context, kind);
    }

    return [];
  },
};

function inspectJsonConfig(context: Parameters<Rule["run"]>[0], kind: ConfigKind): Finding[] {
  const schema = schemaFor(context, kind);
  const findings: Finding[] = [];
  const root = context.jsonAst as JsonNode;

  if (root.type !== "object") {
    return [];
  }

  for (const property of root.children ?? []) {
    const key = String(property.children?.[0]?.value ?? "");
    const valueNode = property.children?.[1];
    if (shouldReportKey(schema, key)) {
      findings.push(makeJsonFinding(context, schema, key, property.children?.[0] ?? property));
    }

    const nestedSchema = schema.nested?.[key];
    if (nestedSchema && valueNode?.type === "object") {
      for (const nestedProperty of valueNode.children ?? []) {
        const nestedKey = String(nestedProperty.children?.[0]?.value ?? "");
        if (!nestedSchema.has(nestedKey)) {
          findings.push(makeJsonFinding(context, schema, `${key}.${nestedKey}`, nestedProperty.children?.[0] ?? nestedProperty));
        }
      }
    }
  }

  return findings;
}

function inspectJsConfig(context: Parameters<Rule["run"]>[0], kind: ConfigKind): Finding[] {
  const schema = schemaFor(context, kind);
  const configObject = findConfigObject(context.ast);

  if (!configObject || !Array.isArray(configObject.properties)) {
    return [];
  }

  const findings: Finding[] = [];

  for (const property of configObject.properties) {
    if (!isNode(property) || property.type === "SpreadElement") {
      continue;
    }

    const keyNode = isNode(property.key) ? property.key : undefined;
    const key = keyName(keyNode);
    if (keyNode && key && shouldReportKey(schema, key)) {
      findings.push(makeAstFinding(context, schema, key, keyNode));
    }
  }

  return findings;
}

function schemaFor(context: Parameters<Rule["run"]>[0], kind: ConfigKind): Schema {
  const schema = SCHEMAS[kind];
  const extraKeys = context.config.knownConfigKeys[kind] ?? [];
  return {
    ...schema,
    rootKeys: new Set([...schema.rootKeys, ...extraKeys]),
  };
}

function shouldReportKey(schema: Schema, key: string): boolean {
  if (!key || key.startsWith("_") || key.startsWith("$") || schema.rootKeys.has(key)) {
    return false;
  }

  return schema.suspiciousOnly ? SUSPICIOUS_PACKAGE_KEYS.test(key) : true;
}

function makeJsonFinding(context: Parameters<Rule["run"]>[0], schema: Schema, key: string, node: JsonNode): Finding {
  const position = offsetToLineColumn(context.source, node.offset);
  return {
    ruleId: hallucinatedConfigKeyRule.id,
    severity: context.severity,
    message: `\`${key}\` is not a known ${schema.label} key.`,
    filePath: context.filePath,
    ...position,
    snippet: sourceLine(context.source, position.line),
    suggestion: suggestionFor(schema, key),
  };
}

function makeAstFinding(context: Parameters<Rule["run"]>[0], schema: Schema, key: string, node: AnyNode): Finding {
  const location = locOf(node);
  return {
    ruleId: hallucinatedConfigKeyRule.id,
    severity: context.severity,
    message: `\`${key}\` is not a known ${schema.label} key.`,
    filePath: context.filePath,
    ...location,
    snippet: sourceLine(context.source, location.line),
    suggestion: suggestionFor(schema, key),
  };
}

function suggestionFor(schema: Schema, key: string): string {
  const suggestion = nearestKey(key, [...schema.rootKeys]);
  return suggestion
    ? `Verify the framework docs or replace it with \`${suggestion}\` if that was intended.`
    : "Verify the framework docs or add this key to knownConfigKeys if it is project-specific.";
}

function findConfigObject(ast: unknown): AnyNode | undefined {
  let found: AnyNode | undefined;

  traverse(ast, (node) => {
    if (found) {
      return;
    }

    if (node.type === "ExportDefaultDeclaration") {
      found = unwrapConfigExpression(node.declaration);
      return;
    }

    if (node.type === "AssignmentExpression" && nodeTextFromLeft(node.left) === "module.exports") {
      found = unwrapConfigExpression(node.right);
      return;
    }

    if (node.type === "CallExpression" && ["defineConfig", "withSentryConfig"].includes(identifierName(node.callee) ?? "")) {
      found = unwrapConfigExpression(Array.isArray(node.arguments) ? node.arguments[0] : undefined);
    }
  });

  return found;
}

function unwrapConfigExpression(node: unknown): AnyNode | undefined {
  const expression = unwrapExpression(node);
  if (!expression) {
    return undefined;
  }

  if (expression.type === "ObjectExpression") {
    return expression;
  }

  if (expression.type === "CallExpression") {
    return unwrapConfigExpression(Array.isArray(expression.arguments) ? expression.arguments[0] : undefined);
  }

  return undefined;
}

function nodeTextFromLeft(node: unknown): string {
  if (!isNode(node)) {
    return "";
  }

  if (node.type === "MemberExpression") {
    const object = identifierName(node.object);
    const property = keyName(node.property);
    return object && property ? `${object}.${property}` : "";
  }

  return "";
}

function configKind(filePath: string): ConfigKind | undefined {
  const base = path.basename(filePath);

  if (base === "package.json") {
    return "package";
  }

  if (/^tsconfig(?:\..*)?\.jsonc?$/.test(base)) {
    return "tsconfig";
  }

  if (/^vite\.config\.[cm]?[jt]s$/.test(base)) {
    return "vite";
  }

  if (/^next\.config\.[cm]?[jt]s$/.test(base)) {
    return "next";
  }

  if (/^tailwind\.config\.[cm]?[jt]s$/.test(base)) {
    return "tailwind";
  }

  return undefined;
}

function offsetToLineColumn(source: string, offset: number): { line: number; column: number } {
  let line = 1;
  let column = 1;

  for (let index = 0; index < offset; index += 1) {
    if (source[index] === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }

  return { line, column };
}

function nearestKey(input: string, keys: string[]): string | undefined {
  let best: { key: string; distance: number } | undefined;

  for (const key of keys) {
    const distance = levenshtein(input.toLowerCase(), key.toLowerCase());
    if (!best || distance < best.distance) {
      best = { key, distance };
    }
  }

  return best && best.distance <= 3 ? best.key : undefined;
}

function levenshtein(a: string, b: string): number {
  const matrix = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));

  for (let i = 0; i <= a.length; i += 1) {
    matrix[i][0] = i;
  }
  for (let j = 0; j <= b.length; j += 1) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
    }
  }

  return matrix[a.length][b.length];
}
