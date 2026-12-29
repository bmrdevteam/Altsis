import { revaluedTitle } from "../titleValue.js";

const plan = (topic, minutes) => `# 고1 토론 수업 진행안\n- **논제**: ${topic}\n- 시간: ${minutes}분\n## 근거\n- 하나`;
const SODA = "학교 매점에서 탄산음료를 팔지 말아야 한다";
const UNIFORM = "교복을 없애야 한다";

test("본문에서 바뀐 논제를 문서 이름에도 옮긴다(ch-49a)", () => {
  const title = `고1 토론 수업 진행안 - 논제: ${SODA}`;
  expect(revaluedTitle({ title, content: plan(UNIFORM, 45) }, plan(SODA, 50)).title).toBe(`고1 토론 수업 진행안 - 논제: ${UNIFORM}`);
  expect(revaluedTitle({ title: `진행안 – ${UNIFORM}`, content: plan(SODA, 45) }, plan(UNIFORM, 45)).title).toBe(`진행안 – ${SODA}`);
});

test("본문의 큰 제목에 남은 옛 값도 바꾼다", () => {
  const doc = (head, topic) => `# 진행안: ${head}\n논제: ${topic}`;
  const out = revaluedTitle({ title: `진행안: ${SODA}`, content: doc(SODA, UNIFORM) }, doc(SODA, SODA));
  expect(out).toEqual({ title: `진행안: ${UNIFORM}`, content: doc(UNIFORM, UNIFORM) });
});

test("새 값을 모르는 괄호 안의 옛 금액은 뺀다(ch-41a)", () => {
  const out = revaluedTitle({ title: "심의 안건 - 졸업여행비 (1인당 203,500원)", content: "| 학부모 부담 | 153,500원 |" }, "- 1인당 203,500원 × 31명");
  expect(out.title).toBe("심의 안건 - 졸업여행비");
});

test("본문에 그대로 있거나 처음부터 없던 말은 두고, 새 문서에는 손대지 않는다", () => {
  const same = { title: `진행안 - ${SODA}`, content: plan(SODA, 45) };
  expect(revaluedTitle(same, plan(SODA, 50))).toEqual(same);
  const other = { title: "졸업여행비 안건 (학부모 부담 기준)", content: "본문" };
  expect(revaluedTitle(other, "앞 본문")).toEqual(other);
  expect(revaluedTitle(same, "")).toEqual(same);
  const year = { title: "준비 계획 (2026학년도)", content: "본문" };
  expect(revaluedTitle(year, "2026학년도 계획")).toEqual(year);
  const moved = { title: "행사 안내 - 봄 체험학습", content: "안내문" };
  expect(revaluedTitle(moved, "봄 체험학습을 갑니다.")).toEqual(moved);
});
