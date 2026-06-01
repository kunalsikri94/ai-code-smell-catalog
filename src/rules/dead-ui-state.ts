import type { Finding, Rule } from "../types.js";
import {
  getCallName,
  identifierName,
  isIdentifierReference,
  isNode,
  literalBoolean,
  locOf,
  sourceLine,
  traverse,
} from "../utils/ast.js";

interface StateBinding {
  stateName: string;
  updaterName: string;
  node: { loc?: unknown };
  updaterNode: unknown;
  hook: "useState" | "useReducer";
}

export const deadUiStateRule: Rule = {
  id: "dead-ui-state",
  meta: {
    name: "Dead UI state",
    description: "Detects React UI state that is initialized but cannot change, plus constant JSX branches.",
    category: "ui-state",
    defaultSeverity: "warning",
  },
  run(context) {
    if (!/\.(jsx|tsx)$/.test(context.filePath) || !context.ast) {
      return [];
    }

    const findings: Finding[] = [];
    findings.push(...findUnusedStateUpdaters(context));
    findings.push(...findConstantJsxBranches(context));
    return findings;
  },
};

function findUnusedStateUpdaters(context: Parameters<Rule["run"]>[0]): Finding[] {
  const bindings: StateBinding[] = [];
  const referenceCounts = new Map<string, number>();

  traverse(context.ast, (node) => {
    if (node.type !== "VariableDeclarator" || !isNode(node.id) || node.id.type !== "ArrayPattern") {
      return;
    }

    const elements = Array.isArray(node.id.elements) ? node.id.elements : [];
    const stateName = identifierName(elements[0]);
    const updaterName = identifierName(elements[1]);
    const hook = hookName(node.init);

    if (stateName && updaterName && hook) {
      bindings.push({ stateName, updaterName, node, updaterNode: elements[1], hook });
      referenceCounts.set(updaterName, 0);
    }
  });

  traverse(context.ast, (node, parent) => {
    if (!isIdentifierReference(node, parent)) {
      return;
    }

    const name = identifierName(node);
    if (!name || !referenceCounts.has(name)) {
      return;
    }

    const binding = bindings.find((candidate) => candidate.updaterName === name);
    if (binding?.updaterNode === node) {
      return;
    }

    referenceCounts.set(name, (referenceCounts.get(name) ?? 0) + 1);
  });

  return bindings
    .filter((binding) => (referenceCounts.get(binding.updaterName) ?? 0) === 0)
    .map((binding) => {
      const location = locOf(binding.node);
      const updaterLabel = binding.hook === "useReducer" ? "dispatch" : "setter";
      return {
        ruleId: deadUiStateRule.id,
        severity: context.severity,
        message: `React ${binding.hook} ${updaterLabel} \`${binding.updaterName}\` is never used, so \`${binding.stateName}\` cannot change.`,
        filePath: context.filePath,
        ...location,
        snippet: sourceLine(context.source, location.line),
        suggestion: "Remove the state, wire the updater to an interaction/effect, or replace it with a constant.",
      } satisfies Finding;
    });
}

function findConstantJsxBranches(context: Parameters<Rule["run"]>[0]): Finding[] {
  const findings: Finding[] = [];

  traverse(context.ast, (node) => {
    if (node.type !== "JSXExpressionContainer" || !isNode(node.expression)) {
      return;
    }

    const expression = node.expression;
    if (expression.type === "LogicalExpression" && expression.operator === "&&") {
      const value = literalBoolean(expression.left);
      if (typeof value === "boolean") {
        findings.push(makeBranchFinding(context, expression, `JSX branch is guarded by constant \`${String(value)}\`.`));
      }
    }

    if (expression.type === "ConditionalExpression") {
      const value = literalBoolean(expression.test);
      if (typeof value === "boolean") {
        findings.push(makeBranchFinding(context, expression, `JSX conditional uses constant \`${String(value)}\`.`));
      }
    }
  });

  return findings;
}

function hookName(init: unknown): "useState" | "useReducer" | undefined {
  const callName = getCallName(init);
  return callName === "useState" || callName === "useReducer" ? callName : undefined;
}

function makeBranchFinding(context: Parameters<Rule["run"]>[0], node: { loc?: unknown }, message: string): Finding {
  const location = locOf(node);
  return {
    ruleId: deadUiStateRule.id,
    severity: context.severity,
    message,
    filePath: context.filePath,
    ...location,
    snippet: sourceLine(context.source, location.line),
    suggestion: "Remove the unreachable UI branch or connect it to real state.",
  };
}
