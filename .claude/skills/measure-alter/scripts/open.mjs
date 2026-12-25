/** open.mjs <로그> <개인 열쇠> <나갈 json>: 측정 로그의 잠긴 답(SEALED 줄)을 연다. */
import fs from "node:fs";
import { openUnderKey } from "../../../../.github/scripts/alterEvalSeal.mjs";

const [, , log, key, out] = process.argv;
const sealed = fs.readFileSync(log, "utf8").split(/\r?\n/).filter((line) => line.startsWith("SEALED ")).map((line) => line.slice(7)).join("");
let text;
try {
  text = openUnderKey(fs.readFileSync(key, "utf8"), JSON.parse(sealed));
} catch (error) {
  console.error(`답을 열지 못했습니다. 다른 열쇠로 잠근 회차일 수 있습니다: ${error.message}`);
  process.exit(1);
}
fs.writeFileSync(out, text, { mode: 0o600 });
