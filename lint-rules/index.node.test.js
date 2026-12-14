import { RuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";

import plugin from "./index.js";

RuleTester.describe = describe;
RuleTester.it = it;
const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});

tester.run("arrange-act-assert", plugin.rules["arrange-act-assert"], {
  valid: [
    "it('plays', () => {\n// arrange\n// act\nplay();\n// assert\nverify();\n});",
    "test('ready', () => {\n// arrange\n// act\n// assert\nverify();\n});",
  ],
  invalid: [
    { code: "test('missing', () => { verify(); });", errors: [/must include/] },
    {
      code: "it('order', () => {\n// act\n// arrange\n// assert\nverify();\n});",
      errors: [/in order/],
    },
    {
      code: "test('empty', () => {\n// arrange\nsetup();\n// act\n// assert\nverify();\n});",
      errors: [/act section must contain/],
    },
  ],
});

tester.run("require-jsdoc", plugin.rules["require-jsdoc"], {
  valid: [
    "/** Start playback. */\nexport const play = () => start();",
    "tracks.map((track) => track.name);",
    "/** Read a track. */\nfunction read(id: number): string;\nfunction read(id: number) { return String(id); }",
  ],
  invalid: [
    { code: "export const play = () => start();", errors: 1 },
    { code: "/** State. */\ninterface State { playing: boolean; }", errors: 1 },
    { code: "/** HUD. */\nclass Hud { render() {} }", errors: 1 },
  ],
});
