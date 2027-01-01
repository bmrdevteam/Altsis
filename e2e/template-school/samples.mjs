/** 미리 보기의 견본이 빈 칸을 센다: 응답하는 사람이 적는 글 칸과 받는 사람의 답이 화면의 예시(components/samples/examples)로 채워지는지. */
import fs from "node:fs";
import { registerHooks } from "node:module";

registerHooks({ resolve: (name, context, next) => next(/^\.\.?\/\w+$/.test(name) ? `${name}.ts` : name, context) });
const { answerOf, examplesOf, namedExample } = await import("../../frontend/src/components/samples/examples/examples.ts");
const dir = new URL("../../backend/seed/templates/", import.meta.url);
/** 그림·사람 고르기처럼 글로 채우지 않는 칸 */
const DRAWN = ["content", "approval", "circulation", "docResponse", "aiChat", "signature", "checkbox"];
/** 일부러 비워 두는 자리: 학교폭력 조치(견본을 두지 않는다), 앞 칸이 이미 채워진 표의 머리 */
const LEFT_BLANK = ["no", "date", "dateEn", "직인", "조치결정 일자", "조치사항", "구분", "수준", "단계"];
let empty = 0;
let all = 0;
for (const name of fs.readdirSync(dir).filter((one) => one.startsWith("activity-"))) {
  const file = JSON.parse(fs.readFileSync(new URL(name, dir), "utf8"));
  const examples = examplesOf(file.locale);
  const asked = file.payload.fields.filter((one) => !DRAWN.includes(one.type));
  const missing = asked.filter((one) => !answerOf(examples, one).trim()).map((one) => one.label);
  all += asked.length;
  empty += missing.length;
  if (missing.length) console.log(`${file.title}: ${missing.join(" | ")}`);
}
/** 문서: 표의 칸 이름, 이름만 있는 줄, 글 없는 제목 */
const docGaps = (content, { columns, facts, texts }) => {
  const lines = content.split("\n");
  const heads = lines.filter((line, at) => /^\| ---/.test(lines[at + 1] || "")).flatMap((line) => line.split("|").map((one) => one.trim()).filter(Boolean));
  const labels = lines.filter((line) => /^- .+:$/.test(line)).map((line) => line.slice(2, -1));
  const bare = lines.filter((line, at) => line.startsWith("## ") && !(lines.slice(at + 1).find((one) => one.trim()) || "## ").match(/^(\||- )/)).map((line) => line.slice(3));
  return [...heads.filter((one) => !columns[one]), ...labels.filter((one) => !facts[one]), ...bare.filter((one) => !texts[one])];
};
/** 양식 세트: 출력 양식이 읽는 자료 이름과, 시간표·강의계획서의 적는 칸 */
const packGaps = (payload, examples) => {
  const names = new Set(payload.forms.flatMap((form) => [...JSON.stringify(form.data).matchAll(/"location":"[^"]*?([^"/][^"]*?)"/g)].map((one) => one[0].slice(12, -1).split("//").pop())));
  for (const form of payload.forms) for (const block of form.data) for (const cell of (block.data.table || []).flat()) if (["input", "checkbox"].includes(cell.type) && cell.name) names.add(cell.name);
  return [...names].filter((one) => namedExample(examples, one) === undefined);
};
for (const name of fs.readdirSync(dir).filter((one) => /^(doc|pack)-/.test(one))) {
  const file = JSON.parse(fs.readFileSync(new URL(name, dir), "utf8"));
  const missing = file.kind === "pack" ? packGaps(file.payload, examplesOf(file.locale)) : docGaps(file.payload.content, examplesOf(file.locale));
  const gaps = missing.filter((one) => !LEFT_BLANK.includes(one));
  empty += gaps.length;
  if (gaps.length) console.log(`${file.title}: ${gaps.join(" | ")}`);
}
console.log(`견본이 빈 칸 ${empty}(활동의 칸 ${all}개와 문서·양식 세트)`);
process.exitCode = empty ? 1 : 0;
