/**
 * 계약 시험: 학생 기록 도구가 학생 기록 화면과 같은 항목을 같은 사람에게 연다(계획 5묶음, 메모리 DB).
 * - get_student_records(학생 이름으로) ↔ 학생 기록 화면(GET /archives?registration=&label=, controllers/archives.js
 *   findByRegistration): 화면이 항목을 여는(200) 사람에게만 도구도 그 항목을 보여 주고, 막는(403) 항목은 도구도
 *   권한이 없어 뺀 항목으로 적어야 한다. 줄로 쌓는 항목은 전체 줄 수가 화면 기록 줄 수와 같아야 한다
 *   (도구는 최근 열 줄만 싣지만 전체 수는 그대로 적는다).
 * 도구는 교사·학교 관리자 전용이다(학생이 제 기록을 보는 일은 화면에서만 한다). 그래서 교사 역할 네 사람만 비교하고,
 * 학생에게는 도구가 아무 기록도 내놓지 않는지만 본다. 다른 학교 학생(윤학생)은 도구가 이 학교 학기에서만 찾으므로 비교하지 않는다.
 * 지금 다른 곳은 knownGaps.js에 적힌 것만 허용한다.
 */
import { router as archiveRoutes } from "../../../../routes/archives.js";
import { Registration } from "../../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { contractTool } from "./contractTool.js";
import { callScreen } from "./screenRoute.js";
import { PEOPLE, SEASON_ID, toolCtx } from "./fixtureSchool.js";
import { STUDENTS } from "./fixtureRoster.js";
import { ITEMS, seedContractRecords } from "./fixtureRecords.js";
import { gapsFor } from "./knownGaps.js";

// 컨트롤러가 끌어오는 p-queue는 ESM 전용이라 jest(바벨 변환)가 읽지 못한다(courses.contract.test.js와 같음).
jest.mock("p-queue", () => ({
  __esModule: true,
  default: class PQueue {
    on() {
      return this;
    }
    add(task) {
      return Promise.resolve().then(task);
    }
  },
}));

const recordsTool = contractTool("get_student_records");

const PERSONAS = ["teacher", "otherTeacher", "academyAdmin", "schoolManager"];
/** 비교하는 학생: 이름 → 사용자. */
const LEARNERS = { 최학생: STUDENTS.choi, 정학생: STUDENTS.jung, 한학생: STUDENTS.han, 박학생: PEOPLE.student };
const LABELS = Object.values(ITEMS);
/** 항목 이름이 개인정보라 도구가 항목째 빼는 것(lib/studentRecords.js isPiiArchiveLabel). */
const PII_ITEMS = new Set([ITEMS.guardian]);

const sorted = (values) => [...(values || [])].sort();
/** 기대값: 화면에 있는 것에서 화면만의 차이를 빼고 도구만의 차이를 더한다. part는 학생 이름. */
const expected = (screenKeys, person, part) => {
  const onlyScreen = new Set(gapsFor("get_student_records", person, "screen", part));
  return sorted(new Set([...screenKeys.filter((key) => !onlyScreen.has(key)), ...gapsFor("get_student_records", person, "tool", part)]));
};

const registrationOf = async (learner) =>
  Registration(EVAL_ACADEMY).findOne({ season: SEASON_ID, user: learner._id, role: "student" }).select("_id").lean();

/** 화면이 이 사람에게 여는 항목과, 줄로 쌓는 항목의 줄 수. */
const screenView = async (person, name) => {
  const reg = await registrationOf(LEARNERS[name]);
  const open = [];
  const totals = {};
  for (const label of LABELS) {
    const res = await callScreen(archiveRoutes, {
      path: "/",
      user: PEOPLE[person],
      academyId: EVAL_ACADEMY,
      query: { registration: String(reg._id), label },
    });
    if (res.status === 403) continue;
    if (res.status !== 200) throw new Error(`화면 ${res.status} ${label}: ${JSON.stringify(res.body)}`);
    open.push(label);
    const value = res.body.archive?.data?.[label];
    if (Array.isArray(value)) totals[label] = value.length;
  }
  return { open: sorted(open), totals };
};

/** 도구가 보여 준 항목, 권한이 없어 뺀 항목, 줄로 쌓는 항목의 전체 줄 수. */
const toolView = async (person, name) => {
  const out = await recordsTool.execute(toolCtx(person), { student: name });
  const items = out.items || [];
  const totals = {};
  for (const row of items) if (Number.isFinite(row.total)) totals[row.label] = row.total;
  // 권한이 없어 뺀 항목은 결과 문장에만 적힌다(getStudentRecords.tool.js hiddenFact: 「뺀 항목 N개: 「가」, 「나」」).
  const hiddenPart = String(out.summary || "").match(/뺀 항목 \d+개: ([^.]*)/)?.[1] || "";
  const hidden = [...hiddenPart.matchAll(/「(.+?)」/g)].map((hit) => hit[1]);
  return { out, shown: sorted(items.map((row) => row.label)), hidden: sorted(hidden), totals, partial: Boolean(out.truncated) };
};

beforeAll(async () => {
  await startEvalMongo();
  await seedContractRecords();
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("고정 시험 자료", () => {
  it("김교사는 담임 학생 최학생의 상담·활동 기록과 보호자 연락처를 화면에서 열고, 관리 메모·자기소개는 막힌다", async () => {
    expect(await screenView("teacher", "최학생")).toEqual({
      open: sorted([ITEMS.counsel, ITEMS.activity, ITEMS.guardian]),
      totals: { [ITEMS.counsel]: 2, [ITEMS.activity]: 12 },
    });
  });
});

describe("get_student_records ↔ 학생 기록 화면", () => {
  for (const person of PERSONAS) {
    for (const name of Object.keys(LEARNERS)) {
      it(`${person} · ${name}: 여는 항목과 줄 수가 화면과 같다`, async () => {
        const screen = await screenView(person, name);
        const tool = await toolView(person, name);
        const want = expected(screen.open, person, name);
        expect(tool.shown).toEqual(want);
        // 화면이 막은 항목은 도구도 「권한이 없어 뺀 항목」으로 이름을 적는다. 항목 이름이 개인정보라 도구가 항목째 뺀 것은 적지 않는다.
        const blocked = LABELS.filter((label) => !screen.open.includes(label) && !PII_ITEMS.has(label));
        expect(tool.hidden).toEqual(sorted(blocked));
        for (const label of want) {
          if (label in screen.totals) expect([label, tool.totals[label]]).toEqual([label, screen.totals[label]]);
        }
      });
    }
  }

  it("열두 줄 기록은 전체 수를 그대로 적고 일부만 보였다고 알린다", async () => {
    const tool = await toolView("teacher", "최학생");
    expect(tool.totals[ITEMS.activity]).toBe(12);
    expect(tool.partial).toBe(true);
  });

  it("학생에게는 도구가 아무 기록도 내놓지 않는다(학생 본인 열람은 화면에서만)", async () => {
    const out = await recordsTool.execute(toolCtx("student"), { student: "박학생" });
    expect(out.items || []).toEqual([]);
    expect(String(out.summary)).toContain("권한");
  });

  it("knownGaps에 적은 차이는 지금도 실제로 있다(고쳐지면 목록에서 지운다)", async () => {
    for (const person of PERSONAS) {
      for (const name of Object.keys(LEARNERS)) {
        const screen = await screenView(person, name);
        const tool = await toolView(person, name);
        for (const label of gapsFor("get_student_records", person, "screen", name)) {
          expect([person, name, label, screen.open.includes(label)]).toEqual([person, name, label, true]);
          expect([person, name, label, tool.shown.includes(label)]).toEqual([person, name, label, false]);
        }
        for (const label of gapsFor("get_student_records", person, "tool", name)) {
          expect([person, name, label, tool.shown.includes(label)]).toEqual([person, name, label, true]);
          expect([person, name, label, screen.open.includes(label)]).toEqual([person, name, label, false]);
        }
      }
    }
  });
});
