/**
 * Find the first occurrence of each marker, even if the test repeats a section.
 * @param comments - Comments inside the callback in source order.
 * @returns The first comment for each section present in the test.
 */
function findSections(comments) {
  const sections = {};
  for (const comment of comments) {
    const marker = comment.value.trim();
    if (marker === "arrange" || marker === "act" || marker === "assert") {
      sections[marker] ??= comment;
    }
  }
  return sections;
}

/**
 * Check the top-level statements around the three section markers.
 * @param context - Oxlint rule context.
 * @param statements - Statements in the callback body.
 * @param sections - Ordered marker comments.
 */
function checkStatements(context, statements, sections) {
  const { arrange, act, assert } = sections;
  if (statements[0]?.range[0] < arrange.range[0]) {
    context.report({
      node: statements[0],
      message:
        "Executable statements are not allowed before the // arrange section.",
    });
  }

  let hasAct = false;
  let hasAssert = false;
  for (const statement of statements) {
    const [start] = statement.range;
    if (start > assert.range[1]) {
      hasAssert = true;
      break;
    }
    if (start > act.range[1] && start < assert.range[0]) {
      hasAct = true;
    }
  }
  if (statements.length >= 2 && !hasAct) {
    context.report({
      node: act,
      message:
        "The // act section must contain at least one executable statement for multi-statement tests.",
    });
  }
  if (!hasAssert) {
    context.report({
      node: assert,
      message:
        "The // assert section must contain at least one executable statement.",
    });
  }
}

/**
 * Require a block with all three markers before checking statement placement.
 * @param context - Oxlint rule context.
 * @param callback - Inline test function.
 */
function checkCallback(context, callback) {
  const { body } = callback;
  if (body.type !== "BlockStatement") {
    context.report({
      node: callback,
      message:
        "Test callback must use a block body with // arrange, // act, // assert sections.",
    });
    return;
  }

  const sections = findSections(context.sourceCode.getCommentsInside(body));
  const { arrange, act, assert } = sections;
  if (!arrange || !act || !assert) {
    context.report({
      node: callback,
      message: "Test must include // arrange, // act, and // assert markers.",
    });
    return;
  }
  if (arrange.range[0] >= act.range[0] || act.range[0] >= assert.range[0]) {
    context.report({
      node: callback,
      message:
        "Test section markers must appear in order: // arrange, // act, // assert.",
    });
    return;
  }
  checkStatements(context, body.body, sections);
}

export default {
  meta: {
    docs: {
      description:
        "Require arrange, act and assert sections in each test callback.",
    },
    schema: [],
    type: "problem",
  },
  /**
   * Inspect inline callbacks passed directly to it() and test().
   * @param context - Oxlint rule context.
   * @returns Visitors for test declarations.
   */
  create(context) {
    return {
      /**
       * Check the second argument of a test call.
       * @param node - Candidate call expression.
       */
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type !== "Identifier" ||
          (callee.name !== "it" && callee.name !== "test")
        ) {
          return;
        }
        const callback = node.arguments[1];
        if (
          callback?.type === "ArrowFunctionExpression" ||
          callback?.type === "FunctionExpression"
        ) {
          checkCallback(context, callback);
        }
      },
    };
  },
};
