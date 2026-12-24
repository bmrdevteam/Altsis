/**
 * 요일마다 회차 판정에 학원 시간대가 「한 요청 안에서 한꺼번에」 넘어가는지.
 *  - 시간대를 넘기지 않으면(저장하지 않은 학원) 서울로 센 옛 결과와 같다.
 *  - 넘기면 응답 가능·회차·목표 횟수·할 일·목표 진행이 모두 그 시간대로 같은 답을 낸다.
 *  - 회차를 세는 함수를 부르는 자리는 모두 시간대를 넘긴다(일부만 넘기면 한 요청 안에서 판정이 갈린다).
 */
import fs from "fs";
import path from "path";
import * as ws from "../../src/services/weekdaySchedule.js";
import {
  canRespondForm,
  checkMultipleResponseLimit,
  getRequiredResponseCount,
  hasSubmittedForList,
  shouldShowUnsubmittedTodo,
  syncWeekdayRequiredCount,
} from "../../src/services/altForms.js";
import { checkDraftSaveLimit } from "../../src/services/sheetRowDraft.js";
import { assembleSchoolTodos } from "../../src/utils/schoolTodosAssemble.js";
import { listRequiredFormProgress } from "../../src/utils/requiredFormProgress.js";
import { zoneOf } from "../../src/alter/core/time.js";
import { prepareAlterAgentCall } from "../../src/services/alterAgent.js";

const NY = "America/New_York";
const SEOUL = "Asia/Seoul";

const user = { _id: "u1", userId: "u1", auth: "member" };
const board = { _id: "b1", name: "보드", creator: { equals: () => false }, altBoardRole: new Map([["u1", "respondent"]]) };
// 월요일마다 09:00~17:00. 기간의 끝(3/30 03:00Z)은 서울로 월요일 낮 12시, 뉴욕으로 일요일 밤 11시라 회차 수가 갈린다.
const form = () => ({
  _id: "f1",
  board: "b1",
  title: "주간 점검",
  isDraft: false,
  members: [],
  fields: [],
  settings: {
    requiredMode: true,
    allowMultipleResponses: true,
    requiredResponseCount: 3,
    openAt: "2026-03-02T00:00:00.000Z",
    closeAt: "2026-03-30T03:00:00.000Z",
    weekdaySchedule: { enabled: true, daysOfWeek: [1], startTime: "09:00", endTime: "17:00", endDayOffset: 0 },
  },
});
// 서울 월요일 10시 = 뉴욕 일요일 밤 9시 / 서울 월요일 밤 11시 = 뉴욕 월요일 10시(서머타임)
const seoulMonday = new Date("2026-03-09T01:00:00.000Z");
const newYorkMonday = new Date("2026-03-09T14:00:00.000Z");

/** 한 요청이 거치는 판정을 한꺼번에 낸다. zone을 주지 않으면 인자를 아예 넘기지 않는다(옛 호출 꼴). */
const verdicts = (now, zone) => {
  const f = form();
  const z = zone === undefined ? [] : [zone];
  const todo = assembleSchoolTodos({ boards: [board], forms: [f], myRows: [], approverRows: [], user, now, ...(zone ? { zone } : {}) });
  const progress = listRequiredFormProgress({ boards: [board], forms: [f], myRows: [], user, now, ...(zone ? { zone } : {}) });
  const settings = form().settings;
  syncWeekdayRequiredCount(settings, ...z);
  return {
    respond: canRespondForm(f, board, user, now, null, ...z).allowed,
    limit: checkMultipleResponseLimit(f, [], now, null, ...z).allowed,
    draft: checkDraftSaveLimit(f, [], [], { now, ...(zone ? { zone } : {}) }).allowed,
    todo: shouldShowUnsubmittedTodo(f, [], now, ...z),
    todoCard: todo.map((item) => [item.kind, item.requiredCount ?? item.target ?? null, item.closeAt ? new Date(item.closeAt).toISOString() : null]),
    target: getRequiredResponseCount(f, ...z),
    synced: settings.requiredResponseCount,
    done: hasSubmittedForList(f, [{}, {}, {}, {}], ...z),
    progress: progress.forms.map((item) => [item.submitted, item.required]),
  };
};

/** 시간대 인자가 생기기 전의 식: weekdaySchedule.js를 시간대 없이(서울) 부른 것. */
const before = (now) => {
  const f = form();
  const open = ws.getOpenOccurrences(f, now).length > 0;
  const count = ws.estimateWeekdayOccurrenceCount(f);
  return { respond: open, limit: open, draft: open, todo: open, target: count, synced: count, done: 4 >= count };
};

describe("저장하지 않은 학원 — 서울로 센 옛 결과와 같다", () => {
  test.each([seoulMonday, newYorkMonday, new Date("2026-03-15T15:30:00.000Z"), new Date("2026-03-29T23:59:00.000Z")])("%p", (now) => {
    const plain = verdicts(now, undefined);
    expect(plain).toEqual(verdicts(now, SEOUL));
    expect(plain).toMatchObject(before(now));
  });
});

describe("시간대를 저장한 학원 — 모든 판정이 같은 시간대로 간다", () => {
  test("서울 월요일 낮(뉴욕 일요일 밤): 서울 학원은 열림, 뉴욕 학원은 닫힘", () => {
    expect(verdicts(seoulMonday, SEOUL)).toMatchObject({ respond: true, limit: true, draft: true, todo: true });
    expect(verdicts(seoulMonday, NY)).toMatchObject({ respond: false, limit: false, draft: false, todo: false, todoCard: [] });
  });

  test("뉴욕 월요일 낮(서울 월요일 밤): 뉴욕 학원은 열림, 서울 학원은 닫힘", () => {
    expect(verdicts(newYorkMonday, NY)).toMatchObject({ respond: true, limit: true, draft: true, todo: true });
    expect(verdicts(newYorkMonday, SEOUL)).toMatchObject({ respond: false, limit: false, draft: false, todo: false });
  });

  test("목표 횟수·저장되는 횟수·목표 진행의 분모가 같은 회차 수다", () => {
    const seoul = verdicts(seoulMonday, SEOUL);
    const newYork = verdicts(newYorkMonday, NY);
    expect([seoul.target, seoul.synced, seoul.progress[0][1]]).toEqual([5, 5, 5]); // 3/2·9·16·23·30
    expect([newYork.target, newYork.synced, newYork.progress[0][1]]).toEqual([4, 4, 4]); // 뉴욕으로는 3/29 밤에 끝난다
    expect([seoul.done, newYork.done]).toEqual([false, true]); // 네 번 낸 사람
  });

  test("회차 열쇠는 학교 달력의 날짜다", () => {
    expect(ws.resolveOccurrenceKey(form(), newYorkMonday, null, [], NY).occurrence.key).toBe("2026-03-09");
    expect(ws.resolveOccurrenceKey(form(), new Date("2026-03-10T02:00:00.000Z"), null, [], "Pacific/Honolulu").occurrence.key).toBe("2026-03-09");
  });
});

describe("Alter 턴의 문맥은 학교 시간대를 싣고 시작한다(턴 중에 학원을 다시 읽지 않는다)", () => {
  const call = (academy) => prepareAlterAgentCall({ academyId: "a", user, academy, message: "오늘 일정" });
  test("저장한 학원은 그 시간대, 저장하지 않은 학원·빈 문맥은 서울", () => {
    expect(call({ timezone: NY }).ctx.timeZone).toBe(NY);
    expect(call({}).ctx.timeZone).toBe(SEOUL);
    expect(call({ timezone: "KST" }).ctx.timeZone).toBe(SEOUL);
    expect([zoneOf({ timeZone: NY }), zoneOf({}), zoneOf(undefined)]).toEqual([NY, SEOUL, SEOUL]);
  });
});

describe("회차를 세는 함수를 부르는 자리는 모두 시간대를 넘긴다", () => {
  const ZONED = [
    "listOccurrences", "getOpenOccurrences", "getOccurrenceWindow", "isInOccurrenceWindow", "hasSubmittedOccurrence",
    "hasSubmittedCurrentOccurrence", "resolveOccurrenceKey", "getEffectiveTodoCloseAt", "estimateWeekdayOccurrenceCount",
    "shouldShowUnsubmittedTodo", "shouldShowUnsubmittedTodoCore", "getRequiredResponseCount", "checkMultipleResponseLimit",
    "hasSubmittedForList", "canRespondForm", "syncWeekdayRequiredCount", "checkDraftSaveLimit", "assembleSchoolTodos",
    "countRequiredFormProgress", "listRequiredFormProgress", "assertFormAiChatUploadAllowed", "ensureFormAiChatDraftRow",
  ];
  // 까닭이 있어 서울로 남긴 자리(지금은 없다 — 활동 초안 AI도 프롬프트의 기준 시각과 함께 학교 시간대로 옮겼다).
  const LEFT = {};
  const srcDir = path.join(__dirname, "..", "..", "src");
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return ["node_modules", "__tests__", "eval"].includes(entry.name) ? [] : walk(full);
      return entry.name.endsWith(".js") && !entry.name.endsWith(".test.js") ? [full] : [];
    });
  /** 여는 괄호 자리에서 짝이 맞는 닫는 괄호까지의 글 */
  const argsAt = (text, open) => {
    let depth = 0;
    for (let i = open; i < text.length; i += 1) {
      if (text[i] === "(") depth += 1;
      else if (text[i] === ")" && (depth -= 1) === 0) return text.slice(open + 1, i);
    }
    return "";
  };

  test("src 전체", () => {
    const missing = [];
    let calls = 0;
    for (const file of walk(srcDir)) {
      const rel = path.relative(srcDir, file).split(path.sep).join("/");
      if (rel === "services/weekdaySchedule.js") continue;
      const text = fs.readFileSync(file, "utf8");
      for (const name of ZONED) {
        for (const match of text.matchAll(new RegExp(`(?<![.\\w])${name}\\(`, "g"))) {
          calls += 1;
          if ((LEFT[rel] || []).includes(name)) continue;
          if (!/zone/i.test(argsAt(text, match.index + name.length))) missing.push(`${rel}: ${name}`);
        }
      }
    }
    expect(missing).toEqual([]);
    expect(calls).toBeGreaterThan(30); // 훑기가 헛돌지 않는지
  });
});

describe("활동 초안 AI·루틴도 학교 시간대를 쓴다", () => {
  test("초안의 시간대 없는 시각은 학교 시각으로 읽고, 회차 수도 같은 시간대로 센다", async () => {
    const { normalizeActivityDraft } = await import("../../src/services/aiSkills.js");
    const parsed = { title: "주간 점검", fields: [{ type: "text", label: "소감" }], settings: { openAt: "2026-12-28T09:00", closeAt: "2026-12-30T18:00" } };
    expect(normalizeActivityDraft(parsed, { formType: "general", zone: NY }).settings.openAt).toBe("2026-12-28T14:00:00.000Z");
    expect(normalizeActivityDraft(parsed, { formType: "general" }).settings.openAt).toBe("2026-12-28T00:00:00.000Z");
  });

  test("시간대를 적지 않은 새 루틴은 학원 시간대, 적었거나 저장된 루틴은 그 시간대 그대로", async () => {
    const { buildScheduleFields } = await import("../../src/services/alterScheduleTime.js");
    const raw = { title: "아침 정리", prompt: "오늘 일정 알려 줘", schedule: { kind: "daily", time: "08:00" } };
    const from = new Date("2026-12-24T16:00:00Z");
    const inNy = buildScheduleFields(raw, from, NY);
    expect([inNy.timezone, inNy.nextRunAt.toISOString()]).toEqual([NY, "2026-12-25T13:00:00.000Z"]);
    const old = buildScheduleFields(raw, from);
    expect([old.timezone, old.nextRunAt.toISOString()]).toEqual([SEOUL, "2026-12-24T23:00:00.000Z"]);
    expect(buildScheduleFields({ ...raw, timezone: SEOUL }, from, NY).timezone).toBe(SEOUL);
  });
});
