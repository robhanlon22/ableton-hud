import { statSync } from "node:fs";
import { readFile } from "node:fs/promises";

const guides = [
  "docs/QUALITY.md",
  "ARCHITECTURE.md",
  "docs/product-specs/README.md",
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

for (const guide of guides) {
  if (!isFile(guide)) {
    issues.push(`Missing ${guide}`);
  }
}

for (const file of ["AGENTS.md", "README.md"]) {
  if (!isFile(file)) {
    issues.push(`Missing ${file}`);
    continue;
  }
  const content = await readFile(file, "utf8");
  for (const guide of guides) {
    if (!content.includes(`](${guide})`)) {
      issues.push(`${file} must link to ${guide}`);
    }
  }
}

if (issues.length > 0) {
  process.stderr.write(`${issues.join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("Harness docs validation passed.\n");
}
