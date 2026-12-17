import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

// Exercise the rebuild worker that ships with our copy of electron-builder.
const require = createRequire(import.meta.url);
const builder = createRequire(require.resolve("electron-builder"));
const library = createRequire(builder.resolve("app-builder-lib"));
const { rebuild } = library("@electron/rebuild");
const electronVersion = require("electron/package.json").version;

const buildPath = await mkdtemp(path.join(tmpdir(), "hud-rebuild-"));
try {
  await writeFile(
    path.join(buildPath, "package.json"),
    '{"name":"hud-addon","version":"1.0.0"}',
  );
  await writeFile(
    path.join(buildPath, "binding.gyp"),
    JSON.stringify({
      targets: [{ target_name: "hud", sources: ["hud.c"] }],
    }),
  );
  await writeFile(
    path.join(buildPath, "hud.c"),
    `#include <node_api.h>
NAPI_MODULE_INIT() {
  napi_value result;
  napi_get_boolean(env, true, &result);
  return result;
}
`,
  );

  await rebuild({ buildPath, projectRootPath: buildPath, electronVersion });
  execFileSync(
    require("electron"),
    [
      "-e",
      'require("node:assert/strict").equal(require("./build/Release/hud.node"), true)',
    ],
    {
      cwd: buildPath,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      stdio: "inherit",
    },
  );
  process.stdout.write(
    `Loaded the native addon in Electron ${electronVersion}.\n`,
  );
} finally {
  await rm(buildPath, { recursive: true, force: true });
}
