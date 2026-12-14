/**
 * Look through adjacent line comments such as lint directives.
 * @param source - Source text and comments for the current file.
 * @param owner - Statement or member carrying the comment.
 * @returns Whether a JSDoc block is attached.
 */
function hasJsdoc(source, owner) {
  let line = owner.loc.start.line;
  for (const comment of source.getCommentsBefore(owner).toReversed()) {
    if (line - comment.loc.end.line > 1) {
      break;
    }
    if (comment.type === "Block") {
      return /^\*(?:\s|$)/u.test(comment.value);
    }
    line = comment.loc.start.line;
  }
  return false;
}

/**
 * A function implementation can share documentation with its overloads.
 * @param source - Source text and comments for the current file.
 * @param owner - Function declaration or its enclosing export.
 * @param name - Name of the function implementation.
 * @returns Whether a preceding overload carries JSDoc.
 */
function hasDocumentedOverload(source, owner, name) {
  const statements = owner.parent.body;
  if (!name || !Array.isArray(statements)) {
    return false;
  }
  for (let i = statements.indexOf(owner) - 1; i >= 0; i--) {
    const statement = statements[i];
    const signature = statement.declaration ?? statement;
    if (signature.type !== "TSDeclareFunction" || signature.id?.name !== name) {
      break;
    }
    if (hasJsdoc(source, statement)) {
      return true;
    }
  }
  return false;
}

export default {
  meta: {
    docs: {
      description: "Require JSDoc on declarations, methods and type members.",
    },
    schema: [],
    type: "problem",
  },
  /**
   * Check a declaration's leading comment, including any enclosing export.
   * @param context - Oxlint rule context.
   * @returns Visitors for declarations and assigned expressions.
   */
  create(context) {
    /**
     * Report declarations without an attached JSDoc block.
     * @param node - Declaration or member to document.
     */
    function check(node) {
      if (node.override) {
        return;
      }
      const { parent } = node;
      const owner =
        parent.type === "ExportNamedDeclaration" ||
        parent.type === "ExportDefaultDeclaration"
          ? parent
          : node;
      if (hasJsdoc(context.sourceCode, owner)) {
        return;
      }
      if (
        node.type === "FunctionDeclaration" &&
        hasDocumentedOverload(context.sourceCode, owner, node.id?.name)
      ) {
        return;
      }
      context.report({ node, message: "Missing JSDoc comment." });
    }

    /**
     * Check named assignments and properties, including object methods.
     * @param node - Function or class expression.
     */
    function checkExpression(node) {
      const { parent } = node;
      if (parent.type === "VariableDeclarator") {
        check(parent.parent);
      } else if (
        parent.type === "AssignmentExpression" ||
        parent.type === "ExportDefaultDeclaration" ||
        ((parent.type === "Property" || parent.type === "PropertyDefinition") &&
          parent.value === node)
      ) {
        check(parent);
      }
    }

    return {
      ArrowFunctionExpression: checkExpression,
      ClassDeclaration: check,
      ClassExpression: checkExpression,
      FunctionDeclaration: check,
      FunctionExpression: checkExpression,
      MethodDefinition: check,
      TSCallSignatureDeclaration: check,
      TSConstructSignatureDeclaration: check,
      TSIndexSignature: check,
      TSInterfaceDeclaration: check,
      TSMethodSignature: check,
      TSPropertySignature: check,
      TSTypeAliasDeclaration: check,
    };
  },
};
