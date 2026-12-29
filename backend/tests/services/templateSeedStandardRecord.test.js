/**
 * 꾸러미 「학교생활기록부 표준 (고등)」이 교육부훈령 제555호 별지 제11호 서식의 칸을 따르는지 본다.
 * 자료 연결과 파일이 정의와 같은지는 `templateSeedLinks.test.js`가 본다. DB 없이 본다.
 */
import { loadTemplateSeeds } from "../../src/services/templateSeeds.js";
import { STANDARD_PACK_FILE } from "../../scripts/lib/templateSeeds/index.js";
import { TERMS as STANDARD_TERMS } from "../../scripts/lib/templateSeeds/standardRecord.js";

let seeds;
const seedOf = (name) => seeds.find((one) => one.name === name).file;
const printOf = (name) => seedOf(name).payload.forms.find((form) => form.type === "print");

beforeAll(async () => {
  seeds = await loadTemplateSeeds();
});

describe("「학교생활기록부 (표준)」은 별지 제11호 서식의 칸을 따른다", () => {
  const standard = () => seedOf(STANDARD_PACK_FILE).payload;
  const tables = () => printOf(STANDARD_PACK_FILE).data.filter((block) => block.type === "table");
  /** 평가를 도는 표만, 조건을 「칸 연산 값」 글로 */
  const evaluationTables = () =>
    tables()
      .filter((block) => block.data.dataRepeat?.by.endsWith("//evaluation"))
      .map((block) => ({
        rules: (block.data.dataFilter || []).map((rule) => `${rule.by} ${rule.operator} ${rule.value}`),
        any: (block.data.dataOrFilter || []).map((rule) => `${rule.by} ${rule.operator} ${rule.value}`),
        paths: block.data.table.flat().flatMap((cell) => (cell.dataText || []).filter((piece) => piece.location).map((piece) => piece.location.split("//").pop())),
      }));

  test("창의적 체험활동상황에 자율동아리와 희망분야 칸이 있고, 그 영역의 줄에서만 읽는다", () => {
    const labels = standard().formArchive.find((form) => form.label === "창의적 체험활동상황").fields.map((field) => field.label);
    expect(labels).toEqual(["학년", "영역", "시간", "특기사항", "자율동아리", "희망분야"]);
    const areaOf = (label) => tables().find((block) => JSON.stringify(block.data.table).includes(`창의적 체험활동상황//${label}`)).data.dataFilter.map((rule) => rule.value || rule.operator);
    expect([areaOf("자율동아리"), areaOf("희망분야")]).toEqual([["동아리활동", "notEmpty"], ["진로활동", "notEmpty"]]);
    expect(JSON.stringify(tables())).toContain("희망분야(※ 상급학교 미제공)");
  });

  test("값을 적지 않는 과목의 「ㆍ」을 적을 수 있다: 원점수·과목평균·수강자수는 글 칸이고 성취도 선택지에 있다", () => {
    const items = new Map(standard().formEvaluation.map((item) => [item.label, item]));
    expect(["원점수", "과목평균", "수강자수"].map((label) => items.get(label).type)).toEqual(["input", "input", "input"]);
    expect(items.get("성취도").options).toEqual(["A", "B", "C", "D", "E", "ㆍ"]);
  });

  test("평가 표는 모두 한 학년만 읽는다(이수학점 합계에 다른 학년이 섞이지 않는다)", () => {
    const grades = evaluationTables().map(({ rules }) => rules.filter((rule) => rule.startsWith("학년 ")));
    expect(grades.every((rules) => rules.length === 1)).toBe(true);
    expect([...new Set(grades.flat())]).toEqual(["학년 === 1", "학년 === 2", "학년 === 3"]);
  });

  test("이수학점 합계는 학년·표·학기마다 하나이고 미이수 과목을 뺀다", () => {
    const totals = evaluationTables().filter(({ paths }) => paths.some((path) => path.endsWith("[합산]")));
    expect(totals).toHaveLength(3 * 3 * STANDARD_TERMS.length);
    for (const { rules, paths } of totals) expect(rules).toContain(`${paths[0].split("/")[0]}/비고 !== 미이수`);
  });

  test("과학탐구실험1·2는 성취도만 적는 표로 가고 일반 표에서 빠진다", () => {
    for (const course of ["과학탐구실험", "과학탐구실험1", "과학탐구실험2"]) {
      const withScore = evaluationTables().filter(({ paths }) => paths.some((path) => path.endsWith("/원점수")));
      expect(withScore.every(({ rules }) => rules.includes(`과목 !== ${course}`))).toBe(true);
      expect(evaluationTables().some(({ any }) => any.includes(`과목 === ${course}`))).toBe(true);
    }
  });

  test("일반 교과 표 아래에 미이수자 주석이 학년마다 있다", () => {
    expect(printOf(STANDARD_PACK_FILE).data.filter((block) => block.data.text === "※ 성취도별 분포비율의 E비율 내에는 미이수자가 포함되어 있음")).toHaveLength(3);
  });
});
