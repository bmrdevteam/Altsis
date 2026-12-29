/** show.mjs <이름.json> [처음] [끝]: 문제마다 질문, 답 원문, 쓴 도구와 시간을 찍는다. */
import fs from "node:fs";

const [, , file, from = "0", to] = process.argv;
const { detail } = JSON.parse(fs.readFileSync(file, "utf8"));
for (const one of detail.slice(Number(from), to === undefined ? undefined : Number(to))) {
  console.log(`\n######## ${one.id} 통과=${one.pass} ${one.alt} Alt ${one.reasons.join("; ")}`);
  for (const { message, answer, ...rest } of one.turns) {
    console.log(`>>> ${message}\n${answer}\n${JSON.stringify(rest).slice(0, 5000)}`);
  }
}
