// 측정 시험판에서만: 문서 쓰기 지시문의 후보(.github/alter-eval-guides/<이름>.json {hint, note})를 받아 둔 코드에 끼운다. 제품 코드는 바뀌지 않는다.
import fs from "node:fs";
const [name, dir] = process.argv.slice(2);
if (!/^[a-z0-9-]{1,40}$/.test(name || "")) throw new Error("후보 이름을 읽지 못했어요");
const { hint, note } = JSON.parse(fs.readFileSync(`.github/alter-eval-guides/${name}.json`, "utf8"));
const put = (path, from, to) => {
  const at = `${dir}/backend/src/alter/${path}`;
  const text = fs.readFileSync(at, "utf8");
  if (text.split(from).length !== 2) throw new Error(`${path}에서 끼울 자리를 찾지 못했어요`);
  fs.writeFileSync(at, text.replace(from, () => to));
};
if (hint) {
  const path = "tools/defs/writeDocument.tool.js";
  const line = fs.readFileSync(`${dir}/backend/src/alter/${path}`, "utf8").split("\n").find((one) => one.startsWith('    "문서를 만들어 달라면('));
  put(path, line, `    ${JSON.stringify(hint)},`);
}
if (note) put("agent/turnNotes/notes.js", "export const TURN_NOTES = [\n", `export const TURN_NOTES = [\n  { id: "guide-try", when: "문서 지시문 후보 시험", applies: (t) => t.mode === "chat" && !isStudent(t) && (writesDoc(t) || asksToWrite(t.message)), text: () => ${JSON.stringify(note)} },\n`);
console.log(`후보 ${name}: hint ${hint?.length || 0}자, note ${note?.length || 0}자`);
