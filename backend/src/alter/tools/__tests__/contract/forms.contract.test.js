/**
 * 계약 시험: 활동 도구 셋이 보드 화면과 같은 활동·제출·응답을 본다(계획 4묶음, 메모리 DB).
 * - get_form_submission_status ↔ 제출 현황(GET /alt-sheet-rows/submission-status?form=, controllers/altSheetRows.js
 *   findSubmissionStatus): 화면이 여는 사람에게만 열리고, 대상 수·낸 사람·안 낸 사람·대상 밖 제출이 같아야 한다.
 *   양식 id로 부를 때와 이름으로 부를 때가 같은 답을 내야 한다(도구 안에서 두 길이 따로 권한을 본다).
 * - read_form_responses ↔ 응답 시트(GET /alt-sheet-rows?form=): 화면이 여는 사람에게만 열리고, 센 응답 수가 화면 행 수와 같아야 한다.
 * - read_activity(보드를 연 화면, 이름 없이) ↔ 보드 활동 탭(GET /alt-forms?board=, 웹앱은 화면이 뺀다
 *   frontend boardAppVisibility.ts): 보이는 활동, 공개·비공개, 항목 수(카드의 「N개 항목」, 안내 글 제외
 *   frontend pages/boards/altBoard/AltSheetView.tsx)가 같아야 한다.
 * 지운 보드·다른 학교 보드·비공개 초안의 제출 현황은 화면(앱)에서 열 길이 없어 비교하지 않고, 도구가 내놓지 않는지만 본다.
 * 지금 다른 곳은 knownGaps.js에 적힌 것만 허용한다.
 */
import { router as altFormRoutes } from "../../../../routes/altForms.js";
import { router as sheetRowRoutes } from "../../../../routes/altSheetRows.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { contractTool } from "./contractTool.js";
import { callScreen } from "./screenRoute.js";
import { PEOPLE, toolCtx } from "./fixtureSchool.js";
import { BOARD_IDS, FORMS, seedContractBoards } from "./fixtureBoards.js";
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

const statusTool = contractTool("get_form_submission_status");
const responsesTool = contractTool("read_form_responses");
const activityTool = contractTool("read_activity");

const PERSONAS = ["teacher", "otherTeacher", "academyAdmin", "schoolManager"];
/** 이 학교에서 화면으로 열 수 있는 공개 활동. */
const COMPARED = [FORMS.survey, FORMS.report, FORMS.training, FORMS.lookback];
const BOARDS = ["lit", "sci", "team", "past"];

let forms;

const sorted = (values) => [...(values || [])].sort();
const names = (rows) => sorted((rows || []).map((row) => row.userName));
/** 기대값: 화면에 있는 것에서 화면만의 차이를 빼고 도구만의 차이를 더한다. */
const expected = (screenKeys, tool, person, part = undefined) => {
  const onlyScreen = new Set(gapsFor(tool, person, "screen", part));
  return sorted(new Set([...screenKeys.filter((key) => !onlyScreen.has(key)), ...gapsFor(tool, person, "tool", part)]));
};
/** 응답 정리 도구는 화면 API를 같은 사용자로 부르므로 req.user처럼 academyId가 붙은 사용자를 준다. */
const ctxWithAcademy = (person, extra = {}) => toolCtx(person, { user: { ...PEOPLE[person], academyId: EVAL_ACADEMY }, ...extra });

const screenStatus = async (person, title) => {
  const res = await callScreen(sheetRowRoutes, {
    path: "/submission-status",
    user: PEOPLE[person],
    academyId: EVAL_ACADEMY,
    query: { form: String(forms[title]._id) },
  });
  if (res.status !== 200) return { status: res.status };
  return {
    status: 200,
    total: res.body.total,
    submitted: names(res.body.submitted),
    missing: names(res.body.unsubmitted),
    outside: names(res.body.outside),
  };
};

const statusView = (out) => {
  const row = (out.forms || [])[0];
  if (!row) return null;
  return {
    total: row.total,
    submitted: sorted(row.submittedNames),
    missing: sorted(row.missingNames),
    outside: sorted(row.outsideNames),
    counts: [row.submittedCount, row.missingCount, row.outsideCount || 0],
    truncated: Boolean(row.truncated),
  };
};

const toolStatusById = async (person, title) => statusView(await statusTool.execute(toolCtx(person), { formId: String(forms[title]._id) }));
const toolStatusByName = async (person, title) => statusView(await statusTool.execute(toolCtx(person), { query: title }));

const screenRows = async (person, title) => {
  const res = await callScreen(sheetRowRoutes, { path: "/", user: PEOPLE[person], academyId: EVAL_ACADEMY, query: { form: String(forms[title]._id) } });
  return { status: res.status, rows: res.status === 200 ? (res.body.rows || []).length : undefined };
};

const toolResponses = async (person, title) => {
  const out = await responsesTool.execute(ctxWithAcademy(person), { activity: title });
  return { found: typeof out.respondents === "number" && !out.error, respondents: out.respondents, out };
};

const activityKey = (title, hidden, count) => `${title}|${hidden ? "비공개" : "공개"}|${count}`;

const screenActivities = async (person, key) => {
  const res = await callScreen(altFormRoutes, { path: "/", user: PEOPLE[person], academyId: EVAL_ACADEMY, query: { board: String(BOARD_IDS[key]) } });
  expect(res.status).toBe(200);
  return sorted(
    (res.body.forms || [])
      .filter((form) => form.kind !== "app")
      .map((form) => activityKey(form.title, form.isDraft, (form.fields || []).filter((f) => f.type !== "content").length))
  );
};

const NO_SUCH = "가나다없는활동이름";
const toolActivities = async (person, key) => {
  const out = await activityTool.execute(toolCtx(person, { pageContext: { boardId: String(BOARD_IDS[key]) } }), { activities: [NO_SUCH] });
  return sorted((out.boardActivities || []).map((row) => activityKey(row.title, row.private, row.questions)));
};

beforeAll(async () => {
  await startEvalMongo();
  ({ forms } = await seedContractBoards());
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("고정 보드가 뜻한 대로 들어갔다", () => {
  test("독서 감상 설문: 대상 박학생·최학생, 박학생만 냄, 김교사는 대상 밖에서 냄(최학생의 저장만 한 응답은 제출이 아님)", async () => {
    const screen = await screenStatus("academyAdmin", FORMS.survey);
    expect(screen).toEqual({ status: 200, total: 2, submitted: ["박학생"], missing: ["최학생"], outside: ["김교사"] });
  });
});

describe.each(PERSONAS)("get_form_submission_status ↔ 제출 현황 화면 (%s)", (person) => {
  test("화면이 여는 활동에서만 열린다(알려진 차이만 허용)", async () => {
    const screenOpen = [];
    const toolOpen = [];
    for (const title of COMPARED) {
      if ((await screenStatus(person, title)).status === 200) screenOpen.push(title);
      if (await toolStatusById(person, title)) toolOpen.push(title);
    }
    expect(sorted(toolOpen)).toEqual(expected(screenOpen, "get_form_submission_status", person));
  });

  test.each(COMPARED)("%s: 대상 수와 낸 사람·안 낸 사람·대상 밖 제출이 화면과 같다", async (title) => {
    const screen = await screenStatus(person, title);
    const mine = await toolStatusById(person, title);
    if (screen.status !== 200 || !mine) return;
    expect(mine.truncated).toBe(false);
    expect({ total: mine.total, submitted: mine.submitted, missing: mine.missing, outside: mine.outside }).toEqual({
      total: screen.total,
      submitted: screen.submitted,
      missing: screen.missing,
      outside: screen.outside,
    });
    expect(mine.counts).toEqual([screen.submitted.length, screen.missing.length, screen.outside.length]);
  });

  test.each(COMPARED)("%s: 이름으로 불러도 id로 부른 것과 같다", async (title) => {
    expect(await toolStatusByName(person, title)).toEqual(await toolStatusById(person, title));
  });

  test("지운 보드·다른 학교 보드·비공개 초안은 내놓지 않는다", async () => {
    for (const title of [FORMS.gone, FORMS.other, FORMS.draft]) {
      expect([title, await toolStatusById(person, title)]).toEqual([title, null]);
      expect([title, await toolStatusByName(person, title)]).toEqual([title, null]);
    }
  });
});

describe.each(PERSONAS)("read_form_responses ↔ 응답 시트 화면 (%s)", (person) => {
  test("화면이 여는 활동에서만 열린다(알려진 차이만 허용)", async () => {
    const screenOpen = [];
    const toolOpen = [];
    for (const title of COMPARED) {
      if ((await screenRows(person, title)).status === 200) screenOpen.push(title);
      if ((await toolResponses(person, title)).found) toolOpen.push(title);
    }
    expect(sorted(toolOpen)).toEqual(expected(screenOpen, "read_form_responses", person));
  });

  test.each(COMPARED)("%s: 센 응답 수가 화면의 행 수와 같다", async (title) => {
    const screen = await screenRows(person, title);
    const mine = await toolResponses(person, title);
    if (screen.status !== 200 || !mine.found) return;
    expect(mine.respondents).toBe(screen.rows);
  });

  test("지운 보드·다른 학교 보드의 활동은 읽지 않는다", async () => {
    for (const title of [FORMS.gone, FORMS.other]) {
      expect([title, (await toolResponses(person, title)).found]).toEqual([title, false]);
    }
  });
});

describe.each(PERSONAS)("read_activity ↔ 보드 활동 탭 (%s)", (person) => {
  test.each(BOARDS)("%s 보드: 보이는 활동·공개 여부·항목 수가 화면과 같다(알려진 차이만 허용)", async (key) => {
    const screen = await screenActivities(person, key);
    const mine = await toolActivities(person, key);
    expect(mine).toEqual(expected(screen, "read_activity", person, key));
  });

  test("지운 보드·다른 학교 보드의 활동은 보여 주지 않는다", async () => {
    for (const key of ["gone", "other"]) {
      expect([key, await toolActivities(person, key)]).toEqual([key, []]);
    }
  });
});

describe("알려진 차이 목록이 지금 동작과 맞다", () => {
  test("이교사(남의 수업 보드 작성자): 화면은 독서 감상 설문의 제출 현황과 응답을 열고, 도구는 담당 수업이 아니라고 한다", async () => {
    expect((await screenStatus("otherTeacher", FORMS.survey)).status).toBe(200);
    const status = await statusTool.execute(toolCtx("otherTeacher"), { query: FORMS.survey });
    expect(status.forms).toEqual([]);
    expect(String(status.summary)).toContain("담당 수업이 아닙니다");
    expect((await screenRows("otherTeacher", FORMS.survey)).status).toBe(200);
    const read = await toolResponses("otherTeacher", FORMS.survey);
    expect(read.found).toBe(false);
    expect(String(read.out.summary)).toContain("다른 선생님 수업");
  });

  test("이교사(교사팀 보드 응답자): 화면은 제 응답 한 줄만 보여 주고, 도구는 응답을 볼 수 있는 활동이 없다고 한다", async () => {
    expect(await screenRows("otherTeacher", FORMS.training)).toEqual({ status: 200, rows: 1 });
    const read = await toolResponses("otherTeacher", FORMS.training);
    expect(read.found).toBe(false);
  });

  test("안내 글 문항: 활동 탭 카드는 2개 항목, 도구는 문항 3개로 센다", async () => {
    expect(await screenActivities("teacher", "lit")).toContain(activityKey(FORMS.survey, false, 2));
    expect(await toolActivities("teacher", "lit")).toContain(activityKey(FORMS.survey, false, 3));
  });

  test("지난 학기 보드: 그 학기에 등록이 없는 교사에게 화면은 비어 있고, 도구는 이번 학기 역할로 보여 준다", async () => {
    for (const person of ["teacher", "otherTeacher"]) {
      expect([person, await screenActivities(person, "past")]).toEqual([person, []]);
      expect([person, await toolActivities(person, "past")]).toEqual([person, [activityKey(FORMS.lookback, false, 1)]]);
    }
  });
});

describe("학생은 이 도구들로 활동을 읽지 못한다", () => {
  test("학생(박학생)이 부르면 빈 결과와 권한 안내", async () => {
    const status = await statusTool.execute(toolCtx("student"), { query: FORMS.survey });
    expect(status.forms || []).toEqual([]);
    expect(String(status.summary)).toContain("권한");
    const read = await responsesTool.execute(ctxWithAcademy("student"), { activity: FORMS.survey });
    expect(read.respondents).toBeUndefined();
    expect(String(read.summary)).toContain("권한");
    const activity = await activityTool.execute(toolCtx("student", { pageContext: { boardId: String(BOARD_IDS.lit) } }), { activities: [FORMS.survey] });
    expect(activity.activities || []).toEqual([]);
    expect(activity.boardActivities).toBeUndefined();
    expect(String(activity.summary)).toContain("권한");
  });
});
