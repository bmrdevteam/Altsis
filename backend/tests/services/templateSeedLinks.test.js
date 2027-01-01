/**
 * 기본 템플릿의 출력 양식(#2809): 자료 연결이 같은 꾸러미의 기록 양식·칸·평가 항목 이름과 맞는지, 파일이 정의와 같은지 본다.
 * 가장 중요한 시험은 「없는 이름을 가리키면 떨어진다」다 — 기록 양식 이름을 바꾸고 출력 양식을 그대로 두면 문서의 그 칸이 조용히 빈다.
 * DB 없이 본다.
 */
import { SCHOOL_ID_PLACEHOLDER } from "../../src/services/templateConverter/adminForm.js";
import { TEMPLATE_FILE_FORMAT, readTemplateFile } from "../../src/services/templateConverter/templateFile.js";
import { importFromTransfer } from "../../src/services/templateConverter/index.js";
import { templateKey, templatePrint } from "../../src/services/templatePrint.js";
import { TEMPLATE_SEED_DIR, loadPastTemplates, loadTemplateSeeds } from "../../src/services/templateSeeds.js";
import * as constants from "../../scripts/lib/templateSeeds/constants.js";
import {
  CERTIFICATE_PACK_FILE,
  ELEMENTARY_PACK_FILE,
  HAND_KEPT_FILES,
  MIDDLE_PACK_FILE,
  PROJECT_PACK_FILE,
  STANDARD_PACK_FILE,
  UNIVERSITY_PACK_FILE,
  US_ELEMENTARY_PACK_FILE,
  US_MIDDLE_PACK_FILE,
  US_PACK_FILE,
  buildTemplateSeedFiles,
  seedFileText,
} from "../../scripts/lib/templateSeeds/index.js";
import { rememberTemplates } from "../../scripts/lib/templateSeeds/past.js";
import { checkPrintLinks } from "../../scripts/lib/templateSeeds/links.js";
import { TERMS } from "../../scripts/lib/templateSeeds/projectRecord.js";
import { SUBJECT_HEADS, TERMS as STANDARD_TERMS } from "../../scripts/lib/templateSeeds/standardRecord.js";
import { US_SUBJECT_HEADS, US_TERMS } from "../../scripts/lib/templateSeeds/usHighSchool.js";
import { MIDDLE_SUBJECT_HEADS, MIDDLE_TERMS } from "../../scripts/lib/templateSeeds/middleRecord.js";
import { ELEMENTARY_SUBJECT_HEADS } from "../../scripts/lib/templateSeeds/elementaryRecord.js";
import { UNIVERSITY_SUBJECT_HEADS, UNIVERSITY_TERMS } from "../../scripts/lib/templateSeeds/universityRecord.js";
import { US_ELEMENTARY_HEADS, US_ELEMENTARY_TERMS, US_MIDDLE_HEADS, US_MIDDLE_TERMS } from "../../scripts/lib/templateSeeds/usReportCards.js";
import { matchPack, packNames } from "../../src/services/templateConverter/packMatch.js";

const { readFile } = require("fs").promises;
const { join } = require("path");

/** 꾸러미 밖에서 오는 이름(대상 학교의 학기 이름·교과 머리). 출력 양식이 쓰는 것은 이것뿐이어야 한다. */
const SCHOOL_NAMES = Object.freeze({
  [PROJECT_PACK_FILE]: { terms: TERMS, subjectHeads: ["교과"] },
  [STANDARD_PACK_FILE]: { terms: STANDARD_TERMS, subjectHeads: SUBJECT_HEADS },
  [US_PACK_FILE]: { terms: US_TERMS, subjectHeads: US_SUBJECT_HEADS },
  [MIDDLE_PACK_FILE]: { terms: MIDDLE_TERMS, subjectHeads: MIDDLE_SUBJECT_HEADS },
  [ELEMENTARY_PACK_FILE]: { terms: TERMS, subjectHeads: ELEMENTARY_SUBJECT_HEADS },
  [UNIVERSITY_PACK_FILE]: { terms: UNIVERSITY_TERMS, subjectHeads: UNIVERSITY_SUBJECT_HEADS },
  [US_ELEMENTARY_PACK_FILE]: { terms: US_ELEMENTARY_TERMS, subjectHeads: US_ELEMENTARY_HEADS },
  [US_MIDDLE_PACK_FILE]: { terms: US_MIDDLE_TERMS, subjectHeads: US_MIDDLE_HEADS },
});
const PACK_FILES = Object.keys(SCHOOL_NAMES);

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
    const built = buildTemplateSeedFiles(seedOf(PROJECT_PACK_FILE));
    // 정의에 없는 파일이 남아 있지 않다(정의에서 빼면 파일도 없어진다).
    expect([...Object.keys(built), ...HAND_KEPT_FILES].sort()).toEqual(seeds.map((one) => one.name));
    for (const [name, file] of Object.entries(built)) {
      expect([name, (await readFile(join(TEMPLATE_SEED_DIR, name), "utf8")) === seedFileText(file)]).toEqual([name, true]);
    }
  });

  test("양식 세트에 담긴 양식", () => {
    expect(seedOf(PROJECT_PACK_FILE).payload.forms.map((form) => `${form.type}:${form.title}`)).toEqual(["timetable:시간표 (주 5일 8교시)", "syllabus:강의계획서 (9주 과정)", "print:생활기록부"]);
    expect(seedOf(STANDARD_PACK_FILE).payload.forms.map((form) => `${form.type}:${form.title}`)).toEqual(["print:학교생활기록부 (표준)"]);
  });
});

describe("지난 기본 템플릿의 기록", () => {
  test("바꾸거나 지울 파일의 이름과 지문을 더한다. 있던 것은 잃지 않고, 두 번 적어도 늘지 않는다", () => {
    const old = { kind: "boardPost", locale: "ko", title: "옛 문서", payload: { title: "옛 문서", content: "처음" } };
    const next = { ...old, payload: { ...old.payload, content: "고침" } };
    const past = rememberTemplates(rememberTemplates([], [old]), [old, next]);
    expect(past).toEqual([{ kind: "boardPost", locale: "ko", title: "옛 문서", prints: [templatePrint(old.payload), templatePrint(next.payload)] }]);
  });

  test("지금의 기본 템플릿이 아닌 이름이 기록에 있고, 저마다 지문이 있다", async () => {
    const past = await loadPastTemplates();
    expect(past.every((one) => one.prints.length > 0)).toBe(true);
    const now = new Set(seeds.map(({ file }) => templateKey(file)));
    expect(past.filter((one) => !now.has(templateKey(one))).map((one) => one.title)).toEqual(expect.arrayContaining(["운동 일지", "독서·글쓰기 보드", "주간 회의록"]));
  });

  test("지문은 받을 때 새로 붙는 번호와 빈 값을 보지 않고, 내용이 다르면 다르다", async () => {
    for (const { name, file } of seeds) expect([name, templatePrint(readTemplateFile(file).payload)]).toEqual([name, templatePrint(file.payload)]);
    const { payload } = seedOf("activity-draft.json");
    expect(templatePrint({ ...payload, title: "다른 이름" })).not.toBe(templatePrint(payload));
  });
});

describe("증명서와 상장", () => {
  const { formSignLabels, ISSUE_FIELDS } = require("../../src/services/docIssueInfo.js");
  const forms = () => seedOf(CERTIFICATE_PACK_FILE).payload.forms;

  test("다섯 양식의 자료 연결이 모두 맞고, 저마다 문서 번호·날짜·직인 자리가 있다", () => {
    const pack = seedOf(CERTIFICATE_PACK_FILE).payload;
    expect(forms()).toHaveLength(5);
    for (const form of forms()) {
      expect(checkPrintLinks(form, pack, { terms: [], subjectHeads: [] }).problems).toEqual([]);
      expect(formSignLabels(form.data, SCHOOL_ID_PLACEHOLDER)).toEqual(["직인"]);
      const asked = [...JSON.stringify(form.data).matchAll(/\/\/issue\/\/(\w+)"/g)].map((one) => one[1]);
      expect([form.title, asked.includes("no"), asked.every((one) => ISSUE_FIELDS.includes(one))]).toEqual([form.title, true, true]);
    }
  });

  test("시스템이 모르는 발급 자리는 떨어진다", () => {
    const pack = seedOf(CERTIFICATE_PACK_FILE).payload;
    expect(checkPrintLinks(replaced(forms()[0], "//issue//no", "//issue//number"), pack, { terms: [], subjectHeads: [] }).problems.join()).toMatch(/issue\/\/number/);
  });
});

describe("출력 양식의 자료 연결", () => {
  test.each(PACK_FILES)("%s: 모든 자료 연결이 같은 꾸러미의 기록 양식·칸·평가 항목 이름과 맞는다", (name) => {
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

describe("출력 양식은 편집기가 읽는 형식이다", () => {
  const BLOCK_TYPES = ["paragraph", "table", "divider", "frame"];
  const CELL_TYPES = ["paragraph", "data"];

  test.each(PACK_FILES)("%s: 블록·칸의 모양과 번호, 표의 칸 수가 맞고 받기 검사와 적용을 거쳐도 그대로다", (name) => {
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
      if (block.type !== "table") continue;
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

describe("「U.S. High School」의 성적증명서", () => {
  /** 문서 자료의 정해진 이름(utils/docData.js). 경로와 조건에만 있고 문서에는 보이지 않는다. */
  const BUILT_IN_KEYS = /학년도|학년|단위수|연도별|\[합산\]/g;
  const HANGUL = /[ㄱ-ㅎㅏ-ㅣ가-힣]/;
  const pack = () => seedOf(US_PACK_FILE).payload;
  const tables = () => printOf(US_PACK_FILE).data.filter((block) => block.type === "table");
  const courseTable = () => tables().find((block) => block.data.dataRepeat?.max === 0 && block.data.dataRepeat.by.endsWith("//evaluation"));

  test("꾸러미의 기록 양식과 평가 항목을 모두 읽는다", () => {
    const { used } = linksOf(US_PACK_FILE);
    expect([...used.records].sort()).toEqual(pack().formArchive.map((one) => one.label).sort());
    expect([...used.evaluations]).toEqual(expect.arrayContaining(["Subject", "Course", "Semester 1/Final Grade", "Semester 2/Final Grade", "연도별/Course Level"]));
  });

  test("영어 꾸러미다: 보이는 글에 한국어가 없고, 한국어는 문서 자료의 정해진 이름에만 있다", () => {
    const file = seedOf(US_PACK_FILE);
    expect([file.locale, file.payload.language]).toEqual(["en", "en"]);
    expect(JSON.stringify(file).replace(BUILT_IN_KEYS, "")).not.toMatch(HANGUL);
    const shown = printOf(US_PACK_FILE).data.flatMap((block) => (block.type !== "table" ? [block.data.text || ""] : block.data.table.flat().map((cell) => cell.data.text)));
    const names = [file.title, file.description, ...pack().formArchive.flatMap((one) => [one.label, ...one.fields.map((field) => field.label)]), ...pack().formEvaluation.flatMap((one) => [one.label, ...one.options])];
    expect([...shown, ...names].filter((value) => HANGUL.test(value))).toEqual([]);
  });

  test("사회보장번호·인종·장애 칸이 없다", () => {
    expect(JSON.stringify(seedOf(US_PACK_FILE))).not.toMatch(/social security|\bssn\b|\brace\b|ethnic|disab/i);
  });

  test("과목 표는 줄을 거르지 않는다: 학년이 비었거나 다른 수강도 성적증명서에서 빠지지 않는다", () => {
    expect([courseTable().data.dataFilter, courseTable().data.dataOrFilter]).toEqual([undefined, undefined]);
  });

  test("학점은 얻은 것만 보이고 합계도 같은 조건이다(성적이 비었거나 F·I·W면 뺀다)", () => {
    for (const term of US_TERMS) {
      const credits = `${term}/단위수`;
      const grade = `${term}/Final Grade`;
      const conditions = (rules) => rules.filter((rule) => rule.by === grade).map((rule) => `${rule.operator}${rule.value}`).sort();
      const total = tables().find((block) => block.data.dataRepeat?.max === 1 && block.data.dataFilter.some((rule) => rule.by === credits));
      expect(conditions(courseTable().data.dataCellFilter.filter((rule) => rule.cell === credits))).toEqual(["!==F", "!==I", "!==W", "notEmpty"]);
      expect(conditions(total.data.dataFilter)).toEqual(["!==F", "!==I", "!==W", "notEmpty"]);
    }
    const options = pack().formEvaluation.find((one) => one.label === "Final Grade").options;
    expect(options).toEqual(expect.arrayContaining(["F", "I", "W"]));
  });

  test("비울 칸의 이름이 어긋나면 떨어진다", () => {
    const wrong = (value) => ({ ...value, forms: replaced(value.forms, '"cell":"Semester 1/단위수"', '"cell":"Semester 1/Credits"') });
    expect(linksOf(US_PACK_FILE, wrong).problems.join("\n")).toMatch(/비울 칸이 없는 이름 Semester 1\/Credits/);
  });

  test("학기 이름만 맞춘다: 받는 학교가 Fall·Spring이면 자료 연결이 모두 그 이름을 읽는다", () => {
    expect(packNames(pack())).toEqual({ term: [...US_TERMS], grade: [], subject: [] });
    const matched = matchPack(pack(), { term: new Map([["Semester 1", "Fall"], ["Semester 2", "Spring"]]) });
    expect(checkPrintLinks(matched.forms[0], matched, { terms: ["Fall", "Spring"], subjectHeads: US_SUBJECT_HEADS }).problems).toEqual([]);
  });
});
