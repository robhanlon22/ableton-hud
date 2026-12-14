/* eslint-disable unicorn/name-replacements -- Keep the script name used by pre-commit. */
import { statSync } from "node:fs";
import { readFile } from "node:fs/promises";

const guides = [
  ["docs/QUALITY.md"],
  ["ARCHITECTURE.md", "docs/ARCHITECTURE.md"],
  ["docs/product-specs/README.md", "docs/product-specs.md"],
];
const issues = [];

/**
 * Check the path without hiding permission or I/O errors.
 * @param file - Repository-relative document path.
 * @returns Whether the path points to a file.
 */
function isFile(file) {
  return statSync(file, { throwIfNoEntry: false })?.isFile();
}

for (const paths of guides) {
  if (!paths.some((candidate) => isFile(candidate))) {
    issues.push(`Missing ${paths.join(" or ")}`);
  }
}

for (const file of ["AGENTS.md", "README.md"]) {
  if (!isFile(file)) {
    issues.push(`Missing ${file}`);
    continue;
  }
  const content = await readFile(file, "utf8");
  for (const paths of guides) {
    // GitHub displays a directory's README at either URL.
    const linked = paths.some((guide) =>
      content.includes(guide.replace(/\/README\.md$/u, "")),
    );
    if (!linked) {
      issues.push(`${file} must reference ${paths.join(" or ")}`);
    }
  }
}

if (issues.length > 0) {
  process.stderr.write(`${issues.join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("Harness docs validation passed.\n");
}
