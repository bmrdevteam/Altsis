/**
 * 서버가 값을 끼워 만드는 화면 글(core/say.js·sayings.js)과 프런트 사전(alter:say.*)의 계약.
 *
 * 한국어 글은 서버 틀로 만들어 그대로 보내고(Alter·저장·한국어 화면), 다른 언어 화면은 덧붙인 키로 사전을 찾는다.
 * 사전 원본은 프런트다. 틀이 ko 사전과 한 글자라도 다르면 한국어 화면과 다른 언어 화면의 뜻이 어긋나고,
 * en 키가 없으면 영어 화면에 한국어가 그대로 보인다.
 */
import { readFileSync } from "fs";
import { join } from "path";
import { SAYINGS } from "../../core/sayings.js";
import { cleanSay, cleanSayList, saidField, saidOf, savedSay, say, sayAs, sayField, sayJoin, sayWith } from "../../core/say.js";
import { clashLine, NO_CLASH, similarLine } from "../lib/timeClash.js";
import { withBatchClashes } from "../lib/batchClash.js";
import { eventLabel } from "../lib/personalEventPlan.js";
import { UNCHECKED_TEXT, UNCONFIRMED_TEXT } from "../lib/verifySaved.js";
import { RECHECK_OK_TEXT } from "../writeRecheck.js";
import { confirmationReply } from "../../skills/confirmationReply.js";
import { cardDetails, publicConfirmation } from "../../core/confirmation.js";
import { createThinkingLog, thinkingField, withSaid } from "../../core/thinkingSteps.js";

const FRONT = join(process.cwd(), "../frontend/src");
const dict = (lng) => JSON.parse(readFileSync(join(FRONT, `i18n/locales/${lng}/alter.json`), "utf8"));
const at = (tree, key) => key.split(".").reduce((node, part) => node?.[part], tree);
const varsOf = (text) => [...String(text).matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]).sort();
const HANGUL = /[가-힣]/;

describe("화면 글 틀(sayings.js)과 프런트 사전", () => {
  const ko = dict("ko");
  const en = dict("en");

  test("모든 틀이 ko 사전과 같은 글자이고, en 글이 있으며 값 이름이 같다", () => {
    expect(Object.keys(SAYINGS).length).toBeGreaterThan(20);
    for (const [key, template] of Object.entries(SAYINGS)) {
      expect([key, at(ko, key)]).toEqual([key, template]);
      expect([key, typeof at(en, key)]).toEqual([key, "string"]);
      expect([key, HANGUL.test(at(en, key))]).toEqual([key, false]);
      expect([key, varsOf(at(en, key))]).toEqual([key, varsOf(template)]);
    }
  });

  test("사전의 say.* 키는 모두 서버 틀에 있다(쓰이지 않는 키가 남지 않는다)", () => {
    const keys = [];
    const walk = (node, path) => (typeof node === "string" ? keys.push(path) : Object.entries(node).forEach(([name, child]) => walk(child, `${path}.${name}`)));
    walk(ko.say, "say");
    expect(keys.sort()).toEqual(Object.keys(SAYINGS).sort());
  });
});

describe("결과 글이 종류의 글보다 많은 것을 말할 때의 표시(more·check)", () => {
  test("확인 문장의 틀은 verifySaved·writeRecheck의 문장과 같은 글자다", () => {
    expect(SAYINGS["say.check.unconfirmed"]).toBe(UNCONFIRMED_TEXT);
    expect(SAYINGS["say.check.unchecked"]).toBe(UNCHECKED_TEXT);
    expect(SAYINGS["say.check.recheckOk"]).toBe(RECHECK_OK_TEXT);
  });

  test("sayWith는 종류와 값을 그대로 두고 표시만 붙이며, cleanSay·cleanSayList가 표시를 지킨다", () => {
    const base = { key: "say.result.postEdited", params: { title: "소풍 안내" } };
    expect(sayWith(base)).toEqual(base);
    expect(sayWith(base, { more: true, check: "failed" })).toEqual({ ...base, more: true, check: "failed" });
    expect(sayWith(base, { check: "ok" })).toEqual(base);
    expect(cleanSayList([{ ...base, more: true, check: "error" }, { ...base, more: "yes", check: "none" }])).toEqual([{ ...base, more: true, check: "error" }, base]);
    // 기억해 둔 종류(saidOf)는 표시를 붙여도 바뀌지 않는다
    const edited = say("say.result.postEdited", { title: "가" });
    sayWith(savedSay(edited.text, "write_post"), { more: true });
    expect(saidOf(edited.text)).toEqual({ key: "say.result.postEdited", params: { title: "가" } });
  });
});

describe("이어 만든 글(sayJoin): 틀 문장 + 덧붙는 사실들의 조각 목록", () => {
  test("글은 조각을 그대로 이은 것이고, 종류는 조각 목록이다(모르는 조각이 있으면 more)", () => {
    const pieces = [` ${say("say.note.noCategory", { name: "행사" }).text}`, "", ` ${say("say.note.schoolEvent").text}`, NO_CLASH];
    const text = sayJoin(pieces);
    expect(text).toBe(" 「행사」 분류가 없어 분류 없이 넣습니다. 학교 일정이라 이 학교 사람 모두의 캘린더에 보입니다. 학교 전체 알림은 보내지 않습니다. 이 시간에 겹치는 다른 일정은 없습니다.");
    expect(saidOf(text)).toEqual({ parts: [{ key: "say.note.noCategory", params: { name: "행사" } }, { key: "say.note.schoolEvent", params: {} }, { key: "say.note.noClash", params: {} }] });
    // 이어 만든 글을 다시 이으면 조각은 한 겹으로 펴진다
    const again = sayJoin([text, " 사용자 글이 섞인 사실."]);
    expect(again).toBe(`${text} 사용자 글이 섞인 사실.`);
    expect(saidOf(again)).toMatchObject({ more: true, parts: [{ key: "say.note.noCategory" }, { key: "say.note.schoolEvent" }, { key: "say.note.noClash" }] });
    expect(saidOf(sayJoin(["아무 종류도 없는 글", "또 하나"]))).toBeUndefined();
    expect(cleanSay({ parts: [{ key: "say.note.noClash" }, { key: "나쁜 키" }, { parts: [] }] })).toEqual({ parts: [{ key: "say.note.noClash", params: {} }], more: true });
  });

  test("겹침 문장: 글자는 그대로이고 목록·남은 수가 값으로 실린다", () => {
    const at = (h) => new Date(`2026-12-24T${h}:00+09:00`);
    const events = [1, 2, 3, 4].map((n) => ({ title: `회의${n}`, start: at("10:00"), end: at("11:00") }));
    const list = "「회의1」(10:00~11:00), 「회의2」(10:00~11:00), 「회의3」(10:00~11:00)";
    expect(clashLine(events)).toBe(` 이 시간과 겹치는 일정: ${list} 외 1건.`);
    expect(saidOf(clashLine(events))).toEqual({ key: "say.note.clashMore", params: { list, n: 1 } });
    expect(saidOf(clashLine(events.slice(0, 1)))).toEqual({ key: "say.note.clash", params: { list: "「회의1」(10:00~11:00)" } });
    expect(similarLine(events, "회의1")).toBe(" 이 가운데 「회의1」은 이름이 비슷해 같은 일정일 수 있습니다. 같은 일정이면 새로 넣지 말고 그 일정의 시각을 고치면 됩니다.");
    expect(saidOf(similarLine(events, "회의1"))).toEqual({ key: "say.note.similar", params: { title: "회의1" } });
  });

  test("함께 담긴 일정끼리 겹치면 주석의 「겹치는 일정 없음」 조각이 겹침 조각으로 바뀐다", () => {
    const span = (title, from, to) => ({ title, start: new Date(`2026-12-24T${from}:00+09:00`), end: new Date(`2026-12-24T${to}:00+09:00`) });
    const note = sayJoin([` ${say("say.note.schoolEvent").text}`, NO_CLASH]).trim();
    const items = [
      { summary: `개인 일정을 추가합니다.${NO_CLASH}`, card: { fields: [], note }, span: span("가", "10:00", "11:00") },
      { summary: `개인 일정을 추가합니다.${NO_CLASH}`, card: { fields: [], note }, span: span("나", "10:30", "11:30") },
    ];
    const [first] = withBatchClashes(items);
    expect(first.card.note).toBe("학교 일정이라 이 학교 사람 모두의 캘린더에 보입니다. 학교 전체 알림은 보내지 않습니다. 이 카드에 함께 담긴 일정과 시간이 겹칩니다: 「나」(10:30~11:30).");
    expect(saidOf(first.card.note)).toEqual({ parts: [{ key: "say.note.schoolEvent", params: {} }, { key: "say.note.batchClash", params: { list: "「나」(10:30~11:30)" } }] });
  });

  test("일정 날짜 글: 글자는 그대로이고 날짜 값(ISO)이 실린다 — 반복이 붙은 글은 값으로 옮기지 않는다", () => {
    const timed = { start: new Date("2026-12-24T07:00:00Z"), end: new Date("2026-12-24T08:00:00Z"), isAllDay: false };
    expect(eventLabel(timed)).toMatch(/12월 24일 \(목\) 16:00 ~ 17:00$/);
    expect(saidOf(eventLabel(timed))).toEqual({ key: "say.value.timeRange", params: { at: "2026-12-24T07:00:00.000Z", until: "2026-12-24T08:00:00.000Z" } });
    const allDay = { start: new Date("2026-12-24T00:00:00Z"), end: new Date("2026-12-25T00:00:00Z"), isAllDay: true };
    expect(saidOf(eventLabel(allDay))).toEqual({ key: "say.value.allDayRange", params: { day: "2026-12-24", dayTo: "2026-12-25" } });
    expect(saidField({ label: "일시", value: eventLabel(timed), before: "(없음)" }).i18n).toEqual({ value: saidOf(eventLabel(timed)), before: { key: "say.value.none", params: {} } });
    expect(saidField({ label: "일시", value: `${eventLabel(timed)}, 매주 월` }).i18n).toBeUndefined();
  });

  test("카드는 say·sayJoin으로 만든 주석·요약의 종류를 알아서 싣는다(글은 그대로)", () => {
    const note = sayJoin([say("say.note.seriesChanges").text, NO_CLASH]).trim();
    const [group] = cardDetails([{ fields: [{ label: "일정명", value: "회의" }], note }]);
    expect(group.note).toBe("반복 전체가 바뀝니다. 이 시간에 겹치는 다른 일정은 없습니다.");
    expect(group.i18n).toEqual({ note: { parts: [{ key: "say.note.seriesChanges", params: {} }, { key: "say.note.noClash", params: {} }] } });
    const [danger] = cardDetails([{ danger: true, fields: [{ label: "보드", value: "가" }], note: say("say.note.boardDeleted").text }]);
    expect(danger.i18n).toEqual({ note: { key: "say.note.boardDeleted", params: {} } });
    const card = publicConfirmation({ id: "c", stage: "before_execute", skillId: "x", status: "pending", payload: {} }, { title: "일정 삭제", summary: say("say.note.eventDeleted").text });
    expect(card.summary).toBe("지운 일정은 되살릴 수 없습니다.");
    expect(card.i18n).toEqual({ summary: { key: "say.note.eventDeleted", params: {} } });
  });
});

describe("say: 글은 그대로, 종류와 값은 옆에", () => {
  test("틀에 값을 끼운 한국어 글과 i18n 칸을 준다", () => {
    expect(say("say.display.courses", { n: 3 })).toEqual({ text: "수업 3개", i18n: { key: "say.display.courses", params: { n: 3 } } });
    expect(saidOf("수업 3개")).toEqual({ key: "say.display.courses", params: { n: 3 } });
    expect(saidOf("수업 3개쯤")).toBeUndefined();
    expect(() => say("say.none")).toThrow();
    expect(sayAs("내 일정 추가 2건", "say.title.batch", { n: 2 })).toEqual({ text: "내 일정 추가 2건", i18n: { key: "say.title.batch", params: { n: 2 } } });
  });

  test("저장 결과 글: 도구가 종류를 준 글은 그 종류, 아니면 도구 이름의 일반 문구(글은 그대로)", () => {
    const edited = say("say.result.postEdited", { title: "소풍 안내" });
    expect(edited.text).toBe("「소풍 안내」 글을 고쳤습니다.");
    expect(savedSay(edited.text, "write_post")).toEqual({ key: "say.result.postEdited", params: { title: "소풍 안내" } });
    const added = sayAs("개인 일정 「회의」 (12월 24일 (목) 15:00)을 추가했습니다.", "say.result.personalEventAdded", { title: "회의" });
    expect(savedSay(added.text, "create_calendar_event")).toEqual({ key: "say.result.personalEventAdded", params: { title: "회의" } });
    expect(savedSay("도구가 지은 다른 문장입니다.", "manage_form")).toEqual({ key: "say.result.saved", params: { tool: "manage_form" } });
    expect(savedSay("", "manage_form", false)).toEqual({ key: "say.result.itemFailed", params: { tool: "manage_form" } });
    expect(cleanSayList([edited.i18n, null, { key: "!" }])).toEqual([edited.i18n]);
    expect(cleanSayList([])).toBeUndefined();
    expect(confirmationReply({ text: edited.text, said: [edited.i18n], applied: true })).toMatchObject({ message: edited.text, said: [edited.i18n] });
    expect(confirmationReply({ text: "x" }).said).toBeUndefined();
  });

  test("내보내는 칸은 키 모양과 글자·수 값만 남긴다", () => {
    expect(cleanSay({ key: "say.title.batch", params: { n: 2, bad: { a: 1 }, long: "가".repeat(500) } })).toEqual({ key: "say.title.batch", params: { n: 2, long: "가".repeat(200) } });
    expect(cleanSay({ key: "<script>" })).toBeUndefined();
    expect(cleanSay(null)).toBeUndefined();
  });

  test("확인 카드: 글자는 전과 같고 i18n 칸만 덧붙는다", () => {
    const plain = [{ title: "내 일정 추가", fields: [{ label: "구분", value: "학교 일정" }, { label: "리마인더 2", value: "회의 · 3시" }], note: "겹침" }];
    const said = [{ title: "내 일정 추가", tool: "create_calendar_event", fields: [sayField("구분", say("say.value.schoolEvent")), sayField(say("say.label.reminderN", { n: 2 }), "회의 · 3시")], note: "겹침" }];
    const strip = (groups) => groups.map(({ i18n, tool, ...group }) => ({ ...group, fields: group.fields.map(({ i18n: _i, ...field }) => field) }));
    expect(strip(cardDetails(said))).toEqual(cardDetails(plain));
    expect(cardDetails(said)[0].tool).toBe("create_calendar_event");
    expect(cardDetails(said)[0].fields[0].i18n).toEqual({ value: { key: "say.value.schoolEvent", params: {} } });
    expect(cardDetails(said)[0].fields[1].i18n).toEqual({ label: { key: "say.label.reminderN", params: { n: 2 } } });
    const record = { id: "c1", stage: "before_execute", skillId: "write_batch", status: "pending", expiresAt: "x" };
    const title = say("say.title.batchTool", { title: "내 일정 추가", n: 2, tool: "create_calendar_event" });
    const card = publicConfirmation(record, { title: title.text, summary: "요약", i18n: { title: title.i18n } });
    const { i18n, ...rest } = card;
    // 칸을 싣지 않아도 say로 만든 제목이면 카드가 알아본다(같은 글 = 같은 종류). 글자는 어느 쪽이든 같다.
    const { i18n: known, ...bare } = publicConfirmation(record, { title: "내 일정 추가 2건", summary: "요약" });
    expect(rest).toEqual(bare);
    expect(known).toEqual(i18n);
    expect(i18n).toEqual({ title: { key: "say.title.batchTool", params: { title: "내 일정 추가", n: 2, tool: "create_calendar_event" } } });
  });

  test("생각 과정: 저장하는 줄 글은 전과 같고, 화면용 정보는 옆 칸(thinkingViews)에 둔다", () => {
    const events = [
      ["step", { message: "요청을 확인하는 중...", transient: true }],
      ["tool", { name: "get_my_courses", label: "내 수업", status: "running", activity: "내 수업 확인 중" }],
      ["tool", { name: "get_my_courses", label: "내 수업", status: "done", summary: say("say.display.courses", { n: 3 }).text }],
      ["tool", { name: "web_search", label: "웹 검색", status: "error" }],
      ["step", { message: say("say.step.reviewFixed", { n: 2 }).text }],
      ["step", { message: "초안을 검토하는 중..." }],
    ];
    const before = createThinkingLog();
    const after = createThinkingLog();
    const sent = events.map(([event, data]) => {
      before.record(event, data);
      const withKind = withSaid(event, data);
      after.record(event, withKind);
      return withKind;
    });
    expect(after.list()).toEqual(before.list());
    expect(sent[2].summaryI18n).toEqual({ key: "say.display.courses", params: { n: 3 } });
    expect(sent[4].i18n).toEqual({ key: "say.step.reviewFixed", params: { n: 2 } });
    expect(sent[5].i18n).toBeUndefined();
    const field = thinkingField(after.list(), after.items());
    expect(field.thinking).toEqual(["내 수업: 수업 3개", "웹 검색 실패", "검토 · 2곳 고침", "초안을 검토하는 중..."]);
    expect(field.thinkingViews).toEqual([
      { text: "내 수업: 수업 3개", tool: "get_my_courses", status: "done", summary: "수업 3개", summaryI18n: { key: "say.display.courses", params: { n: 3 } } },
      { text: "웹 검색 실패", tool: "web_search", status: "error" },
      { text: "검토 · 2곳 고침", i18n: { key: "say.step.reviewFixed", params: { n: 2 } } },
    ]);
    // 화면용 정보가 없으면 예전과 같은 모양이다
    expect(thinkingField(["가", "나"])).toEqual({ thinking: ["가", "나"] });
    expect(thinkingField([])).toEqual({});
  });
});
