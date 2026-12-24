/**
 * 서버가 값을 끼워 만드는 화면 글(core/say.js·sayings.js)과 프런트 사전(alter:say.*)의 계약.
 *
 * 한국어 글은 서버 틀로 만들어 그대로 보내고(Alter·저장·한국어 화면), 다른 언어 화면은 덧붙인 키로 사전을 찾는다.
 * 원본은 서버의 문장 표다(사전의 say·read·think 갈래는 `npm run sync-sayings`가 만든다 — sayingDictionary.test.js).
 * 틀이 ko 사전과 한 글자라도 다르면 한국어 화면과 다른 언어 화면의 뜻이 어긋나고, en 키가 없으면 영어 화면에 한국어가 그대로 보인다.
 */
import { readFileSync } from "fs";
import { join } from "path";
import { SAYINGS, SAYING_TABLE } from "../../core/sayings.js";
import { sayingDictionary } from "../../core/sayingTable.js";
import { cleanSay, cleanSayList, openTitle, saidField, saidOf, savedSay, say, sayAs, sayField, sayJoin, sayWith, sayWord } from "../../core/say.js";
import { appLinks } from "../lib/commitAccess.js";
import { normalizeAlterGuideLinks } from "../../../services/alterGuideLinks.js";
import { activityBody, activityCardTable } from "../lib/activitySpec.js";
import { createCard, editCard } from "../lib/boardSettings.js";
import { activityEditSummary } from "../lib/activityEdit.js";
import { gradingSummary } from "../lib/gradingPlan.js";
import { sayParts, wordIfEmpty } from "../../core/say.js";
import { SETTINGS, CALENDAR_CATEGORIES } from "../lib/settingsCatalog.js";
import { settingChangeSaid, settingNameKey, settingResultSaid, settingValueSay } from "../lib/settingSay.js";
import { clashLine, NO_CLASH, similarLine } from "../lib/timeClash.js";
import { withBatchClashes } from "../lib/batchClash.js";
import { batchSummary } from "../lib/batchCard.js";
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
    // 표가 내는 열쇠(수로 갈리는 줄의 …One·…Many 짝 포함)와 같다. read.*·think.*는 sayingReads.test.js가 본다
    expect(keys.sort()).toEqual(Object.keys(sayingDictionary(SAYING_TABLE).ko).filter((key) => key.startsWith("say.")).sort());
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

describe("값 자리의 고정 낱말과 바로가기 이름(#2728)", () => {
  test("`이름Say` 값은 그 낱말의 틀을 끼우고, 낱말은 글로 알아보지 않는다(사용자 글과 같을 수 있다)", () => {
    const line = say("say.value.question", { typeSay: "say.word.qtype.text", needSay: "say.word.required", label: "이름" });
    expect(line.text).toBe("[단답·필수] 이름");
    expect(line.i18n).toEqual({ key: "say.value.question", params: { typeSay: "say.word.qtype.text", needSay: "say.word.required", label: "이름" } });
    expect(sayWord("say.word.on")).toEqual({ text: "켬", i18n: { key: "say.word.on", params: {} } });
    expect(saidOf("켬")).toBeUndefined();
    expect(saidOf("활동")).toBeUndefined();
    expect(() => sayWord("say.value.none")).toThrow();
  });

  test("바로가기 이름은 글자가 그대로이고, 화면에 보내는 목록에만 종류가 붙는다", () => {
    expect(openTitle("소풍 안내")).toBe("「소풍 안내」 열기");
    expect(openTitle("가".repeat(40))).toBe(`「${"가".repeat(30)}」 열기`);
    expect(openTitle("국어", "openSyllabus")).toBe("「국어」 강의계획서 열기");
    const link = { kind: "page", title: openTitle("소풍 안내"), path: "/boards/b1/posts/p1" };
    const said = { key: "say.link.open", params: { name: "소풍 안내" } };
    expect(appLinks([link])).toEqual([{ ...link, i18n: said }]);
    expect(normalizeAlterGuideLinks([link], { screen: true })).toEqual([{ ...link, i18n: said }]);
    // 도구 결과(Alter가 읽는 글)에 쓰는 기본 모양은 달라지지 않는다
    expect(normalizeAlterGuideLinks([link])).toEqual([link]);
    // 저장할 때(다시 다듬을 때) 붙어 온 종류는 지킨다. 사용자 글 이름(양식 제목)은 종류가 없다
    expect(normalizeAlterGuideLinks([{ ...link, i18n: said }])).toEqual([{ ...link, i18n: said }]);
    expect(appLinks([{ kind: "page", title: "가정통신문 양식", path: "/admin/forms/f1" }])).toEqual([{ kind: "page", title: "가정통신문 양식", path: "/admin/forms/f1" }]);
    expect(appLinks([{ kind: "page", title: "학교 관리 「학기」 탭", path: "/admin/schools/s1" }])[0].i18n).toEqual({ key: "say.link.seasonsTab", params: {} });
  });

  test("활동 만들기 카드: 글자는 그대로이고 종류·공개 상태·문항 줄에 종류와 값이 붙는다", () => {
    const spec = { title: "독서 퀴즈", kind: "quiz", closeAt: "2026-12-30 18:00", questions: [{ label: "주인공은?", type: "radio", options: ["철수", "영희"], answer: "철수", required: true }, { label: "느낀 점", type: "textarea" }] };
    const body = activityBody(spec);
    const card = activityCardTable({ boardName: "1학년 국어", spec, body, publish: false });
    const row = (label) => card.fields.find((field) => field.label === label);
    expect(row("종류")).toEqual({ label: "종류", value: "퀴즈", i18n: { value: { key: "say.word.kind.quiz", params: {} } } });
    expect(row("제목")).toEqual({ label: "제목", value: "독서 퀴즈" });
    expect(row("공개·기간").value).toMatch(/^비공개 초안 · 시작 지정 안 함 · 마감 2026/);
    expect(row("공개·기간").i18n.value).toEqual({ key: "say.value.periodClose", params: { stateSay: "say.word.privateDraft", to: body.settings.closeAt } });
    expect(row("문항 1").value).toMatch(/^\[객관식·필수\] 주인공은\? · 보기: 철수 \/ 영희 · 정답: /);
    expect(row("문항 1").i18n.label).toEqual({ key: "say.label.questionN", params: { n: 1 } });
    expect(row("문항 1").i18n.value.key).toBe("say.value.questionOptionsAnswer");
    expect(row("문항 1").i18n.value.params).toMatchObject({ typeSay: "say.word.qtype.radio", needSay: "say.word.required", label: "주인공은?", options: "철수 / 영희" });
    expect(row("문항 2")).toEqual({ label: "문항 2", value: "[서술형] 느낀 점", i18n: { label: { key: "say.label.questionN", params: { n: 2 } }, value: { key: "say.value.question", params: { typeSay: "say.word.qtype.textarea", need: "", label: "느낀 점" } } } });
  });

  test("보드 만들기·고치기 카드: 시스템 값에는 종류가 붙고 사용자 글(이름·설명)은 그대로다", () => {
    expect(createCard({ name: "학급 소식", description: "우리 반 이야기", view: "blog" }, true).fields).toEqual([
      { label: "보드 이름", value: "학급 소식" },
      { label: "설명", value: "우리 반 이야기" },
      { label: "기간", value: "이번 학기만", i18n: { value: { key: "say.value.thisSeasonOnly", params: {} } } },
      { label: "보기", value: "글 목록", i18n: { value: { key: "say.word.view.blog", params: {} } } },
      { label: "볼 수 있는 사람", value: "구성원을 넣기 전까지 나와 학교 관리자(비공개)", i18n: { value: { key: "say.value.boardPrivate", params: {} } } },
    ]);
    expect(createCard({ name: "자료실" }, false).fields.map((field) => field.value)).toEqual(["자료실", "학기 구분 없음", "표", "구성원을 넣기 전까지 나와 학교 관리자(비공개)"]);
    expect(editCard({ name: "자료실", contentViewMode: "table" }, { description: "" }, [{ label: "보드 채팅", on: false }]).fields).toEqual([
      { label: "보드", value: "자료실" },
      { label: "새 설명", value: "(비움)", i18n: { value: { key: "say.value.emptied", params: {} } } },
      { label: "보드 채팅", value: "끔", i18n: { value: { key: "say.word.off", params: {} } } },
    ]);
  });
});

describe("요약의 조각 목록(sayParts): 글은 도구가 만들고 조각만 붙인다", () => {
  test("옮길 틀이 없는 조각·값이 긴 조각이 있으면 more로 표시해 화면이 원문을 펼쳐 보인다", () => {
    const text = sayParts("가를 나로 바꿉니다: 다, 라.", [["say.part.descriptionCleared"], null]);
    expect(text).toBe("가를 나로 바꿉니다: 다, 라.");
    expect(saidOf(text)).toEqual({ parts: [{ key: "say.part.descriptionCleared", params: {} }], more: true });
    sayParts("긴 값", [["say.part.newTitle", { value: "가".repeat(201) }]]);
    expect(saidOf("긴 값")).toBeUndefined();
    expect(() => sayParts("없는 열쇠", [["say.part.nope"]])).toThrow();
    // say·sayAs도 값이 한도보다 길면 종류를 싣지 않는다(잘린 값으로 그리지 않는다)
    expect(say("say.note.rejectReason", { reason: "가".repeat(201) }).i18n).toBeUndefined();
  });

  test("활동 고치기 요약: 글자는 그대로이고 틀이 있는 조각은 모두 붙는다", () => {
    const plan = { title: "새 제목", description: "", changed: [], removed: [{ id: "q2", number: 2, label: "둘째" }], added: [{ number: 3, label: "셋째" }], fields: null };
    const summary = activityEditSummary({ boardName: "1학년 국어", form: { title: "독서 퀴즈", isDraft: false }, plan, lostAnswers: { q2: 4 } });
    expect(summary).toBe("「1학년 국어」 보드의 「독서 퀴즈」를 고칩니다: 제목을 「새 제목」으로, 설명을 비움, 2번 「둘째」 지움(이 문항에 받은 응답 4개도 함께 지워집니다), 문항 1개 더함(3번 「셋째」). 공개 중인 활동이라 저장하면 응답자에게 바로 보입니다.");
    expect(saidOf(summary)).toEqual({
      parts: [
        { key: "say.summary.activityEdit", params: { board: "1학년 국어", title: "독서 퀴즈" } },
        { key: "say.part.newTitle", params: { value: "새 제목" } },
        { key: "say.part.descriptionCleared", params: {} },
        { key: "say.part.questionRemovedLost", params: { n: 2, label: "둘째", lost: 4 } },
        { key: "say.part.questionsAdded", params: { n: 1, list: "3 “셋째”" } },
        { key: "say.note.editPublic", params: {} },
      ],
    });
    // 문항을 바꾸는 조각: 어느 문항의 어느 칸이 바뀌는지 낱말 목록으로 싣는다(#2728). 모르는 낱말이면 원문을 펼쳐 보인다(감추지 않는다)
    const changed = activityEditSummary({ boardName: "보드", form: { title: "활동", isDraft: true }, plan: { changed: [{ number: 1, label: "첫째", what: "보기·필수로" }], removed: [], added: [] } });
    expect(changed).toBe("「보드」 보드의 「활동」을 고칩니다: 1번 「첫째」 보기·필수로 바꿈.");
    expect(saidOf(changed)).toEqual({ parts: [{ key: "say.summary.activityEdit", params: { board: "보드", title: "활동" } }, { key: "say.part.questionChanged", params: { n: 1, label: "첫째", whatSays: "say.word.changed.options,say.word.changed.required" } }] });
    const odd = activityEditSummary({ boardName: "보드", form: { title: "활동", isDraft: true }, plan: { changed: [{ number: 1, label: "첫째", what: "보기를" }], removed: [], added: [] } });
    expect(saidOf(odd).more).toBe(true);
  });

  test("채점 방식 요약: 틀 문장과 사실 조각이 붙고, 문항별 줄이 있으면 원문을 펼쳐 볼 수 있다", () => {
    const none = gradingSummary({ boardName: "보드", form: { title: "퀴즈" }, plan: { mode: "none" } });
    expect(saidOf(none)).toEqual({ parts: [{ key: "say.summary.gradingNone", params: { board: "보드", title: "퀴즈" } }] });
    const quiz = gradingSummary({ boardName: "보드", form: { title: "퀴즈" }, plan: { mode: "quiz", count: 2, total: 10, manual: 1, lines: ["1번 …"] }, responses: 3 });
    expect(quiz.split("\n")[0]).toBe("「보드」 보드의 「퀴즈」를 퀴즈로 정합니다: 정답으로 자동 채점하는 문항 2개, 총 10점.");
    expect(saidOf(quiz).more).toBe(true);
    expect(saidOf(quiz).parts.map((part) => part.key)).toEqual(["say.summary.gradingQuiz", "say.note.gradingManualLeft", "say.note.gradingExistingQuiz"]);
  });
});

describe("설정 바꾸기 카드: 설정 이름·값·대상이 종류와 값으로 실린다(#2728)", () => {
  const setting = (id) => SETTINGS.find((one) => one.id === id);
  test("목록의 모든 설정 이름이 사전(say.setting.*)과 같은 글자이고, 캘린더 종류 낱말도 같다", () => {
    for (const one of SETTINGS) expect([one.id, SAYINGS[settingNameKey(one.id)]]).toEqual([one.id, one.label]);
    expect(Object.keys(SAYINGS).filter((key) => key.startsWith("say.setting.")).length).toBe(SETTINGS.length);
    for (const one of CALENDAR_CATEGORIES) expect(SAYINGS[`say.word.calendar.${one.key}`]).toBe(one.label);
  });

  test("값: 정해진 보기는 낱말, 요일·종류·시각·한도는 값이 낀 틀이고 한국어 틀을 끼우면 show()와 같은 뜻의 글이다", () => {
    expect(settingValueSay(setting("activity.allowResubmit"), true)).toBe("say.word.switchOn");
    expect(settingValueSay(setting("season.enrollment.student"), false)).toBe("say.word.closed");
    expect(settingValueSay(setting("activity.answerReveal"), "never")).toBe("say.word.reveal.never");
    expect(settingValueSay(setting("activity.closeAt"), null)).toBe("say.word.none");
    expect(settingValueSay(setting("activity.closeAt"), new Date("2026-12-20T09:00:00Z"))).toEqual({ key: "say.value.at", params: { at: "2026-12-20T09:00:00.000Z" } });
    expect(settingValueSay(setting("calendar.visibleDays"), [1, 2, 3, 4, 5]).params.listSays).toBe("say.word.day.1,say.word.day.2,say.word.day.3,say.word.day.4,say.word.day.5");
    expect(settingValueSay(setting("calendar.visibleDays"), [0, 1, 2, 3, 4, 5, 6])).toBe("say.word.everyDay");
    expect(settingValueSay(setting("calendar.referenceTime"), "09:00")).toEqual({ key: "say.value.plain", params: { value: "09:00" } });
    const shown = settingValueSay(setting("calendar.shownCategories"), ["enrollments", "mentorings"]);
    expect(say(shown.key, shown.params).text).toBe(setting("calendar.shownCategories").show(["enrollments", "mentorings"]));
    const alts = settingValueSay(setting("academy.aiDailyUserAlts"), { enabled: true, dailyUserAlts: 12000 });
    expect(say(alts.key, alts.params).text).toBe("12,000 Alt/일");
    expect(settingValueSay(setting("academy.aiDailyUserAlts"), { enabled: false })).toBe("say.word.limitOff");
  });

  test("카드 요약: 글자는 받은 그대로이고, 틀에 값을 끼운 글도 같다. 주석은 조각으로 이어진다", () => {
    const one = setting("activity.visibility");
    const target = { kind: "activity", id: "a", label: "「단원 퀴즈」(1학년 3반)" };
    const text = "「단원 퀴즈」(1학년 3반)의 활동 공개 여부: 비공개 → 공개.";
    expect(settingChangeSaid(text, one, target, "private", "public")).toBe(text);
    const known = saidOf(text);
    expect(known).toEqual({ key: "say.summary.settingOf", params: { settingSay: "say.setting.activity_visibility", target: "「단원 퀴즈」(1학년 3반)", beforeSay: "say.word.private", afterSay: "say.word.public" } });
    expect(say(known.key, known.params).text).toBe(text);
    const whole = sayJoin([text, " 지금 연 화면의 활동입니다.", ` ${one.note({}, target, "public")}`]);
    expect(saidOf(whole)).toEqual({ parts: [known, { key: "say.note.targetOnScreen", params: {} }, { key: "say.note.activityGoesPublic", params: {} }] });
    // 본인 설정은 대상을 적지 않는다. 값이 낀 틀은 cleanSay를 지나도 남는다
    const days = settingChangeSaid("일정 주간 보기 표시 요일: 일~토(매일) → 월~금.", setting("calendar.visibleDays"), { kind: "self", label: "내 설정" }, undefined, [1, 2, 3, 4, 5]);
    expect(saidOf(days).key).toBe("say.summary.settingOwn");
    expect(cleanSay(saidOf(days)).params.afterSay.params.listSays).toContain("say.word.day.5");
    expect(saidOf(settingResultSaid("아카데미 전체의 사용자 일일 Alt 한도를 꺼짐(한도 없음)으로 바꿨습니다.", setting("academy.aiDailyUserAlts"), { kind: "academy", label: "아카데미 전체" }, { enabled: false }))).toEqual({
      key: "say.result.settingOf",
      params: { settingSay: "say.setting.academy_aiDailyUserAlts", targetSay: "say.word.wholeAcademy", valueSay: "say.word.limitOff" },
    });
  });

  test("학기 권한 주석은 지금까지와 같은 글자이고 조각마다 종류가 있다", () => {
    const one = setting("season.enrollment.student");
    const note = one.note({}, { season: { permissionEnrollmentV2: { exceptions: [1, 2] } } });
    expect(note.startsWith("이번 학기 모든 학생에게 적용됩니다. 학생이 스스로 수강신청하게 하는 설정이라")).toBe(true);
    expect(saidOf(note)?.more).toBeUndefined();
    expect(saidOf(note).parts.map((part) => part.key)).toEqual(expect.arrayContaining(["say.note.permScopeStudents", "say.note.enrollSelf"]));
  });
});

describe("2부: 묶음 카드의 합친 요약과 빈 값 낱말", () => {
  test("합친 요약: 글자는 전과 같고 항목 요약의 종류를 조각으로 잇는다(모르는 항목이 있으면 more)", () => {
    const one = say("say.summary.formArchive", { title: "가" }).text;
    const text = batchSummary([{ summary: one }, { summary: "종류가 없는 요약" }]);
    expect(text).toBe(`2가지를 함께 저장합니다.\n1. ${one}\n2. 종류가 없는 요약`);
    expect(saidOf(text)).toEqual({ parts: [{ key: "say.summary.batch", params: { n: 2 } }, { key: "say.summary.formArchive", params: { title: "가" } }], more: true });
    expect(saidOf(batchSummary([{ summary: one }])).more).toBeUndefined();
  });

  test("sayParts는 0·false 조각을 건너뛰고, 빈 값은 낱말 열쇠로 싣는다", () => {
    const text = sayParts("기간 비어 있음 ~ 2027-01-30.", [0, false, ["say.note.seasonPeriod", wordIfEmpty({ start: "", end: "2027-01-30" }, "say.word.blank")]]);
    expect(saidOf(text)).toEqual({ parts: [{ key: "say.note.seasonPeriod", params: { startSay: "say.word.blank", end: "2027-01-30" } }] });
    expect(say("say.note.seasonPeriod", saidOf(text).parts[0].params).text).toBe(text);
  });
});

describe("값이 문장부호로 끝나면 틀의 문장부호를 겹쳐 붙이지 않는다(#2749 시험: 반려 카드의 마침표 두 개)", () => {
  test("값의 문장부호만 남는다. 값이 문장부호로 끝나지 않으면 전과 같다", () => {
    expect(say("say.note.rejectReason", { reason: "날짜를 다시 확인해 주세요" }).text).toBe("반려 사유: 날짜를 다시 확인해 주세요.");
    expect(say("say.note.rejectReason", { reason: "날짜를 다시 확인해 주세요." }).text).toBe("반려 사유: 날짜를 다시 확인해 주세요.");
    expect(say("say.note.rejectReason", { reason: "이 날짜가 맞나요?" }).text).toBe("반려 사유: 이 날짜가 맞나요?");
    // 값은 그대로 싣는다(화면이 같은 규칙으로 그린다)
    expect(say("say.note.rejectReason", { reason: "다시 내 주세요." }).i18n.params.reason).toBe("다시 내 주세요.");
    // 문장부호가 바로 뒤따르지 않는 자리는 건드리지 않는다
    expect(say("say.link.open", { name: "공지." }).text).toBe("「공지.」 열기");
  });
});

describe("확인 카드의 줄 이름이 길면 낱말 사이에서 끊고 줄임표를 붙인다(「[Claude test] Book c」)", () => {
  test("20자 안은 그대로, 넘치면 줄임표", () => {
    const [group] = cardDetails([{ fields: [{ label: "[Claude test] Book club", value: "가" }, { label: "수강정원", value: "나" }, { label: "가".repeat(30), value: "다" }] }]);
    expect(group.fields.map((field) => field.label)).toEqual(["[Claude test] Book…", "수강정원", `${"가".repeat(19)}…`]);
  });
});
