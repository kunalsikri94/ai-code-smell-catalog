import type { Finding, Rule } from "../types.js";
import type { AnyNode } from "../utils/ast.js";
import { identifierName, isIdentifierReference, isNode, locOf, sourceLine, traverse } from "../utils/ast.js";

const ABSTRACTION_NAME =
  /^(I[A-Z].*|Abstract[A-Z].*|Base[A-Z].*|.*(?:Adapter|Builder|Client|Config|Controller|Factory|Facade|Gateway|Handler|Helper|Manager|Options|Orchestrator|Provider|Repository|Service|Strategy|Util|Utils))$/;

interface Declaration {
  name: string;
  node: AnyNode;
  idNode: unknown;
  kind: string;
}

export const unusedAbstractionRule: Rule = {
  id: "unused-abstraction",
  meta: {
    name: "Unused abstraction",
    description: "Detects unreferenced abstraction-shaped declarations.",
    category: "abstraction",
    defaultSeverity: "info",
  },
  run(context) {
    if (!context.ast || context.filePath.endsWith(".d.ts")) {
      return [];
    }

    const declarations = collectDeclarations(context.ast);
    if (declarations.length === 0) {
      return [];
    }

    const referenceCounts = new Map(declarations.map((declaration) => [declaration.name, 0]));

    traverse(context.ast, (node, parent) => {
      if (!isIdentifierReference(node, parent)) {
        return;
      }

      const name = identifierName(node);
      if (!name || !referenceCounts.has(name)) {
        return;
      }

      const declaration = declarations.find((candidate) => candidate.name === name);
      if (declaration?.idNode === node) {
        return;
      }

      referenceCounts.set(name, (referenceCounts.get(name) ?? 0) + 1);
    });

    return declarations
      .filter((declaration) => (referenceCounts.get(declaration.name) ?? 0) === 0)
      .map((declaration) => {
        const location = locOf(declaration.node);
        return {
          ruleId: unusedAbstractionRule.id,
          severity: context.severity,
          message: `${declaration.kind} \`${declaration.name}\` looks like an abstraction but is never referenced in this module.`,
          filePath: context.filePath,
          ...location,
          snippet: sourceLine(context.source, location.line),
          suggestion: "Remove it, export it intentionally, or add a real call site before keeping the abstraction.",
        } satisfies Finding;
      });
  },
};

function collectDeclarations(ast: unknown): Declaration[] {
  const declarations: Declaration[] = [];

  traverse(ast, (node, parent) => {
    if (isExported(parent) || isInsideDeclare(node)) {
      return;
    }

    if (["FunctionDeclaration", "ClassDeclaration", "TSInterfaceDeclaration", "TSTypeAliasDeclaration"].includes(node.type ?? "")) {
      const name = identifierName(node.id);
      if (name && ABSTRACTION_NAME.test(name)) {
        declarations.push({ name, node, idNode: node.id, kind: declarationKind(node.type ?? "declaration") });
      }
    }

    if (node.type === "VariableDeclarator" && isNode(node.id)) {
      const name = identifierName(node.id);
      if (name && ABSTRACTION_NAME.test(name)) {
        declarations.push({ name, node, idNode: node.id, kind: "Variable" });
      }
    }
  });

  return declarations;
}

function isExported(parent?: { type?: string }): boolean {
  return parent?.type === "ExportNamedDeclaration" || parent?.type === "ExportDefaultDeclaration";
}

function isInsideDeclare(node: AnyNode): boolean {
  return node.declare === true;
}

function declarationKind(type: string): string {
  switch (type) {
    case "FunctionDeclaration":
      return "Function";
    case "ClassDeclaration":
      return "Class";
    case "TSInterfaceDeclaration":
      return "Interface";
    case "TSTypeAliasDeclaration":
      return "Type alias";
    default:
      return "Declaration";
  }
}
