/**
 * 기본 템플릿의 출력 양식(#2809): 자료 연결이 같은 꾸러미의 기록 양식·칸·평가 항목 이름과 맞는지, 파일이 정의와 같은지 본다.
 * 가장 중요한 시험은 「없는 이름을 가리키면 떨어진다」다 — 기록 양식 이름을 바꾸고 출력 양식을 그대로 두면 문서의 그 칸이 조용히 빈다.
 * DB 없이 본다.
 */
import { SCHOOL_ID_PLACEHOLDER } from "../../src/services/templateConverter/adminForm.js";
import { TEMPLATE_FILE_FORMAT, readTemplateFile } from "../../src/services/templateConverter/templateFile.js";
import { importFromTransfer } from "../../src/services/templateConverter/index.js";
import { TEMPLATE_SEED_DIR, loadTemplateSeeds } from "../../src/services/templateSeeds.js";
import * as constants from "../../scripts/lib/templateSeeds/constants.js";
import { BOARD_TEMPLATE_FILES, DOC_TEMPLATE_FILES, PROJECT_PACK_FILE, PROJECT_RECORD_FILE, STANDARD_PACK_FILE, buildTemplateSeedFiles, seedFileText } from "../../scripts/lib/templateSeeds/index.js";
import { checkPrintLinks } from "../../scripts/lib/templateSeeds/links.js";
import { TERMS } from "../../scripts/lib/templateSeeds/projectRecord.js";
import { SUBJECT_HEADS, TERMS as STANDARD_TERMS } from "../../scripts/lib/templateSeeds/standardRecord.js";

const { readFile } = require("fs").promises;
const { join } = require("path");

/** 꾸러미 밖에서 오는 이름(대상 학교의 학기 이름·교과 머리). 출력 양식이 쓰는 것은 이것뿐이어야 한다. */
const SCHOOL_NAMES = Object.freeze({
  [PROJECT_PACK_FILE]: { terms: TERMS, subjectHeads: ["교과"] },
  [STANDARD_PACK_FILE]: { terms: STANDARD_TERMS, subjectHeads: SUBJECT_HEADS },
});

let seeds;
const seedOf = (name) => seeds.find((one) => one.name === name).file;
const printOf = (name) => seedOf(name).payload.forms.find((form) => form.type === "print");
const linksOf = (name, change = (pack) => pack) => {
  const pack = change(JSON.parse(JSON.stringify(seedOf(name).payload)));
  return checkPrintLinks(pack.forms.find((form) => form.type === "print"), pack, SCHOOL_NAMES[name]);
};
/** 본문 안의 글자를 바꾼다(이름 바꾸기를 흉내 낸다). */
const replaced = (value, from, to) => JSON.parse(JSON.stringify(value).split(from).join(to));

beforeAll(async () => {
  seeds = await loadTemplateSeeds();
});

describe("만드는 스크립트", () => {
  test("스크립트가 쓰는 값이 변환기의 값과 같다", () => {
    expect([constants.SCHOOL_ID_PLACEHOLDER, constants.TEMPLATE_FILE_FORMAT]).toEqual([SCHOOL_ID_PLACEHOLDER, TEMPLATE_FILE_FORMAT]);
    expect(join(process.cwd(), constants.TEMPLATE_SEED_FOLDER)).toBe(TEMPLATE_SEED_DIR);
  });

  test("저장소의 파일이 정의로 다시 만든 것과 글자까지 같다(손으로 고친 파일은 떨어진다)", async () => {
    const built = buildTemplateSeedFiles(seedOf(PROJECT_PACK_FILE), seeds.map((one) => one.file));
    expect(Object.keys(built).sort()).toEqual([PROJECT_PACK_FILE, PROJECT_RECORD_FILE, STANDARD_PACK_FILE, ...BOARD_TEMPLATE_FILES, ...DOC_TEMPLATE_FILES].sort());
    for (const [name, file] of Object.entries(built)) {
      expect([name, (await readFile(join(TEMPLATE_SEED_DIR, name), "utf8")) === seedFileText(file)]).toEqual([name, true]);
    }
  });

  test("낱개 출력 양식 「생활기록부」는 꾸러미에 담긴 것과 같고, 꾸러미의 다른 양식은 그대로다", () => {
    expect(seedOf(PROJECT_RECORD_FILE).payload).toEqual(printOf(PROJECT_PACK_FILE));
    expect(seedOf(PROJECT_PACK_FILE).payload.forms.map((form) => `${form.type}:${form.title}`)).toEqual(["timetable:시간표 (주 5일 8교시)", "syllabus:강의계획서 (9주 과정)", "print:생활기록부"]);
    expect(seedOf(STANDARD_PACK_FILE).payload.forms.map((form) => `${form.type}:${form.title}`)).toEqual(["print:학교생활기록부 (표준)"]);
  });
});

describe("출력 양식의 자료 연결", () => {
  test.each([PROJECT_PACK_FILE, STANDARD_PACK_FILE])("%s: 모든 자료 연결이 같은 꾸러미의 기록 양식·칸·평가 항목 이름과 맞는다", (name) => {
    expect(linksOf(name).problems).toEqual([]);
  });

  test("「프로젝트 학교 방식 (고등)」의 생활기록부는 기록 양식 10종(상담 일지 제외)과 평가 항목 4개를 모두 읽는다", () => {
    const { used } = linksOf(PROJECT_PACK_FILE);
    const pack = seedOf(PROJECT_PACK_FILE).payload;
    expect([...used.records].sort()).toEqual(pack.formArchive.map((one) => one.label).filter((label) => label !== "상담 일지").sort());
    expect(pack.formEvaluation.map((one) => one.label).filter((label) => ![...used.evaluations].some((key) => key.endsWith(`/${label}`)))).toEqual([]);
    expect([...used.evaluations]).toEqual(expect.arrayContaining(["교과", "1학기/점수", "2학기/평가", "1학기/자기평가", "연도별/멘토평가"]));
  });

  test("「학교생활기록부 표준 (고등)」의 출력 양식은 꾸러미의 기록 양식 11종과 평가 항목 9개를 모두 읽는다", () => {
    const { used } = linksOf(STANDARD_PACK_FILE);
    const pack = seedOf(STANDARD_PACK_FILE).payload;
    expect([...used.records].sort()).toEqual(pack.formArchive.map((one) => one.label).sort());
    expect(pack.formEvaluation.map((one) => one.label).filter((label) => !used.evaluations.has(`1학기/${label}`) || !used.evaluations.has(`2학기/${label}`))).toEqual([]);
  });

  test("없는 이름을 가리키면 떨어진다: 기록 양식·칸·평가 항목의 이름을 바꾸거나 지우면 어긋난 자리가 나온다", () => {
    const rename = (key, from, to) => (pack) => ({ ...pack, [key]: replaced(pack[key], `"label":"${from}"`, `"label":"${to}"`) });
    // 기록 양식 이름(여러 줄·한 벌), 칸 이름, 평가 항목 이름
    expect(linksOf(PROJECT_PACK_FILE, rename("formArchive", "봉사활동", "봉사")).problems.join("\n")).toMatch(/archive\/\/봉사활동/);
    expect(linksOf(PROJECT_PACK_FILE, rename("formArchive", "인적 사항", "인적사항")).problems.join("\n")).toMatch(/인적 사항\/\/성명/);
    expect(linksOf(PROJECT_PACK_FILE, rename("formArchive", "수상명", "상 이름")).problems.join("\n")).toMatch(/없는 이름: .*수상 경력\/\/수상명/);
    expect(linksOf(PROJECT_PACK_FILE, rename("formEvaluation", "점수", "성적")).problems.join("\n")).toMatch(/없는 이름: .*1학기\/점수/);
    expect(linksOf(STANDARD_PACK_FILE, rename("formEvaluation", "세부능력 및 특기사항", "세특")).problems.join("\n")).toMatch(/dataFilter: 없는 이름 1학기\/세부능력 및 특기사항/);
    expect(linksOf(STANDARD_PACK_FILE, (pack) => ({ ...pack, formArchive: pack.formArchive.filter((one) => one.label !== "출결상황") })).problems.join("\n")).toMatch(/반복할 수 없는 자료다[^\n]*archive\/\/출결상황/);
  });

  test("설정이 어긋나도 떨어진다: 합산을 끈 칸의 [합산]·[누계합산], 학년도 항목을 학기 이름으로 읽기, 모르는 학기 이름, 자리표시 없는 경로", () => {
    const withoutTotals = (pack) => ({ ...pack, formArchive: pack.formArchive.map((one) => ({ ...one, fields: one.fields.map(({ total, runningTotal, ...field }) => field) })) });
    expect(linksOf(PROJECT_PACK_FILE, withoutTotals).problems.join("\n")).toMatch(/시간\[누계합산\][\s\S]*시간\[합산\]/);
    const byTerm = (pack) => ({ ...pack, formEvaluation: pack.formEvaluation.map((one) => ({ ...one, combineBy: "term" })) });
    expect(linksOf(PROJECT_PACK_FILE, byTerm).problems.join("\n")).toMatch(/연도별\/멘토평가/);
    const pack = seedOf(PROJECT_PACK_FILE).payload;
    expect(checkPrintLinks(printOf(PROJECT_PACK_FILE), pack, { terms: ["1쿼터"], subjectHeads: ["교과"] }).problems.join("\n")).toMatch(/1학기\/단위수/);
    expect(checkPrintLinks(printOf(PROJECT_PACK_FILE), pack, { terms: TERMS, subjectHeads: ["과목"] }).problems.join("\n")).toMatch(/evaluation\/\/교과/);
    expect(checkPrintLinks(replaced(printOf(PROJECT_PACK_FILE), SCHOOL_ID_PLACEHOLDER, "samplehs"), pack, SCHOOL_NAMES[PROJECT_PACK_FILE]).problems.length).toBeGreaterThan(50);
  });

  test("문서 그리기가 읽지 못하는 모양도 떨어진다: 여러 줄 기록 양식을 반복 없이 읽기, 다른 양식의 칸을 반복 줄에 두기, 반복 줄 뒤의 줄", () => {
    const form = printOf(PROJECT_PACK_FILE);
    const pack = seedOf(PROJECT_PACK_FILE).payload;
    const check = (change) => {
      const copy = JSON.parse(JSON.stringify(form));
      change(copy.data.filter((block) => block.type === "table"));
      return checkPrintLinks(copy, pack, SCHOOL_NAMES[PROJECT_PACK_FILE]).problems.join("\n");
    };
    const awards = (tables) => tables.find((table) => table.data.dataRepeat?.by.endsWith("//수상 경력"));
    expect(check((tables) => delete awards(tables).data.dataRepeat)).toMatch(/여러 줄 기록 양식은 반복으로만 읽힌다/);
    expect(check((tables) => (awards(tables).data.table[1][1].dataText[0].location = `${SCHOOL_ID_PLACEHOLDER}//archive//자격증//발급 기관`))).toMatch(/칸이 아니다: .*자격증\/\/발급 기관/);
    expect(check((tables) => awards(tables).data.table.push(awards(tables).data.table[0]))).toMatch(/반복 줄이 표의 마지막 줄이 아니다/);
  });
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

describe("두 출력 양식은 편집기가 읽는 형식이다", () => {
  const BLOCK_TYPES = ["paragraph", "table"];
  const CELL_TYPES = ["paragraph", "data"];

  test.each([PROJECT_PACK_FILE, STANDARD_PACK_FILE])("%s: 블록·칸의 모양과 번호, 표의 칸 수가 맞고 받기 검사와 적용을 거쳐도 그대로다", (name) => {
    const form = printOf(name);
    const ids = [];
    for (const block of form.data) {
      ids.push(block.id);
      expect(BLOCK_TYPES).toContain(block.type);
      if (block.type === "paragraph") {
        expect(typeof block.data.text).toBe("string");
        // 문단은 HTML로 그려진다: 꺾쇠가 있으면 글이 사라진다
        expect(block.data.text).not.toMatch(/[<>]/);
        continue;
      }
      const { columns, table, dataRepeat } = block.data;
      expect(columns.every((width) => typeof width === "number" && width > 0)).toBe(true);
      for (const row of table) {
        expect([block.id, row.length]).toEqual([block.id, columns.length]);
        for (const cell of row) {
          ids.push(cell.id);
          expect(CELL_TYPES).toContain(cell.type);
          if (cell.type === "data") expect(cell.dataText.every((piece) => typeof piece === "string" || piece.tag === "BR" || (piece.tag === "DATA" && typeof piece.location === "string"))).toBe(true);
          else expect(typeof cell.data.text).toBe("string");
        }
      }
      if (dataRepeat) expect([typeof dataRepeat.by, Number.isInteger(dataRepeat.index), typeof dataRepeat.max]).toEqual(["string", true, "number"]);
    }
    expect(new Set(ids).size).toBe(ids.length);

    const { kind, payload } = readTemplateFile(seedOf(name));
    expect(payload).toEqual(seedOf(name).payload);
    const applied = importFromTransfer(kind, payload, { schoolId: "newhs" }).forms.find((one) => one.type === "print");
    expect(JSON.stringify(applied)).not.toContain(SCHOOL_ID_PLACEHOLDER);
    expect(applied).toEqual(replaced(form, SCHOOL_ID_PLACEHOLDER, "newhs"));
  });

  test("주민등록번호 칸이 없다(생년월일을 쓴다)", () => {
    for (const name of [PROJECT_PACK_FILE, STANDARD_PACK_FILE]) {
      const text = JSON.stringify(seedOf(name));
      expect([name, text.includes("주민"), text.includes("생년월일")]).toEqual([name, false, true]);
    }
  });
});
