/**
 * 운영해 본 결과(run.mjs)에 품질 문턱을 댄다. 하나라도 넘지 못하면 고치거나 버린다.
 *  - 기능: 시나리오에서 어긋난 것이 없다
 *  - 부담: 늘 채워야 하는 칸 10개, 긴 글 2개 이하(한 번 내는 데 5분 안쪽)
 *  - 겹침: 다른 템플릿과 칸 이름이 절반 넘게 같지 않다(겹치면 하나로 합친다)
 */
import fs from "node:fs";

const [, , resultFile, seedDir = "../../backend/seed/templates"] = process.argv;
const LIMIT = { required: 10, writing: 2, overlap: 0.5 };
const results = JSON.parse(fs.readFileSync(resultFile, "utf8"));
const labels = new Map(
  fs.readdirSync(seedDir).filter((name) => name.startsWith("activity-")).map((name) => JSON.parse(fs.readFileSync(`${seedDir}/${name}`, "utf8"))).map((file) => [file.title, new Set(file.payload.fields.map((one) => one.label))])
);
const overlap = (a, b) => [...a].filter((one) => b.has(one)).length / Math.min(a.size, b.size);

let good = 0;
for (const { title, fails, effort } of results) {
  const why = [...fails];
  if (effort.required > LIMIT.required) why.push(`필수 ${effort.required}칸`);
  if (effort.writing > LIMIT.writing) why.push(`긴 글 ${effort.writing}칸`);
  for (const [other, set] of labels) if (other !== title && overlap(labels.get(title), set) > LIMIT.overlap) why.push(`「${other}」과 겹침 ${Math.round(overlap(labels.get(title), set) * 100)}%`);
  if (!why.length) good += 1;
  else console.log(`미달  ${title}: ${why.join(" · ")}`);
}
console.log(`문턱 통과 ${good} / ${results.length}`);
