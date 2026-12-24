/**
 * 확인 카드 밖의 화면 글(core/sayingReads.js: 읽기 결과 한 줄·생각 과정·질문 카드)과 프런트 사전(alter:read.*·alter:think.*)의 계약.
 *
 * - 틀은 ko 사전과 같은 글자이고 en 글에는 한글이 없다. 수가 끼는 영어 문구의 …One/…Many 짝은 사전에만 있다(화면이 수로 고른다).
 * - 읽기 도구의 결과 글(Alter·MCP가 읽는 글)은 그대로이고, 화면에 가는 한 줄에만 종류가 붙는다.
 */
import { readFileSync } from "fs";
import { join } from "path";
import { READ_SAYINGS } from "../../core/sayingReads.js";
import { SAYINGS } from "../../core/sayings.js";
import { saidOf, say } from "../../core/say.js";
import { readLine, readLineAs, shownAs } from "../../core/sayLine.js";
import { stepText } from "../../core/stepText.js";
import { createThinkingLog, thinkingField, withSaid } from "../../core/thinkingSteps.js";
import countScreenRows from "../defs/countScreenRows.tool.js";
import readBoardPosts from "../defs/readBoardPosts.tool.js";
import { webAppResult } from "../defs/makeWebApp.tool.js";
import { schoolCoursesResult } from "../lib/courseReach.js";
import { chooseBoardAsk, missingBoardAsk } from "../lib/saidBoard.js";
import { roleAsk } from "../defs/findSettings.tool.js";
import { filingMaterialGap } from "../lib/filingAsk.js";
import { candidateAskOf } from "../../agent/candidateCard.js";
import { normalizeAskCard } from "../../../services/alterAskCard.js";
import { pastedSenderStep } from "../lib/pastedSender.js";
import { FINAL_CHECKS } from "../../agent/finalChecks.js";

const FRONT = join(process.cwd(), "../frontend/src");
const dict = (lng) => JSON.parse(readFileSync(join(FRONT, `i18n/locales/${lng}/alter.json`), "utf8"));
const words = JSON.parse(readFileSync(join(FRONT, "layout/navbar/alterUi/serverWords.json"), "utf8"));
const at = (tree, key) => key.split(".").reduce((node, part) => node?.[part], tree);
const varsOf = (text) => [...String(text).matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]).sort();
// 한글이 섞였는지는 글자 종류로 본다(완성형 범위만 보면 자모·옛 글자를 놓친다).
const HANGUL = /\p{Script=Hangul}/u;
/** 화면에 가는 도구 이벤트(routes/alterTurnHandler.js가 내보내는 꼴): 결과 한 줄과 그 종류. */
const shown = (data, tool) => withSaid("tool", { name: tool.name, status: "done", label: tool.label, summary: stepText(data, tool) });

describe("읽기·생각 과정 틀(sayingReads.js)과 프런트 사전", () => {
  const ko = dict("ko");
  const en = dict("en");
  const keys = Object.keys(READ_SAYINGS);

  test("틀은 read.*·think.* 열쇠이고 sayings에 합쳐져 있다", () => {
    expect(keys.length).toBeGreaterThan(20);
    for (const key of keys) {
      expect([key, /^(read|think)\./.test(key)]).toEqual([key, true]);
      expect([key, SAYINGS[key]]).toEqual([key, READ_SAYINGS[key]]);
    }
  });

  test("모든 틀이 ko 사전과 같은 글자이고, en 글에 한글이 없으며 값 이름이 같다", () => {
    for (const [key, template] of Object.entries(READ_SAYINGS)) {
      expect([key, at(ko, key)]).toEqual([key, template]);
      expect([key, typeof at(en, key)]).toEqual([key, "string"]);
      expect([key, HANGUL.test(at(en, key))]).toEqual([key, false]);
      expect([key, varsOf(at(en, key))]).toEqual([key, varsOf(template)]);
    }
  });

  test("사전의 read.*·think.* 키는 서버 틀이거나 그 틀의 …One/…Many 짝이다(한국어는 같은 글자, 영어는 한글 없음)", () => {
    const leaves = [];
    const walk = (node, path) => (typeof node === "string" ? leaves.push(path) : Object.entries(node).forEach(([name, child]) => walk(child, `${path}.${name}`)));
    walk(ko.read || {}, "read");
    walk(ko.think || {}, "think");
    const extra = leaves.filter((key) => !(key in READ_SAYINGS));
    for (const key of extra) {
      const base = key.replace(/(One|Many)$/, "");
      expect([key, base !== key && base in READ_SAYINGS]).toEqual([key, true]);
      expect([key, at(ko, key)]).toEqual([key, READ_SAYINGS[base]]);
      expect([key, HANGUL.test(at(en, key))]).toEqual([key, false]);
      expect([key, varsOf(at(en, key))]).toEqual([key, varsOf(READ_SAYINGS[base])]);
    }
    expect(leaves.filter((key) => key in READ_SAYINGS).sort()).toEqual([...keys].sort());
  });

  test("대응표에 더한 결과 한 줄(stepSummary)은 서버 소스에 있는 글자다", () => {
    const files = (dir) =>
      require("fs").readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? (entry.name === "__tests__" ? [] : files(join(dir, entry.name))) : entry.name.endsWith(".js") ? [join(dir, entry.name)] : []));
    const source = [...files(join(process.cwd(), "src/alter")), ...files(join(process.cwd(), "src/services"))].map((file) => readFileSync(file, "utf8")).join("\n");
    for (const line of Object.keys(words.stepSummary)) expect([line, source.includes(line)]).toEqual([line, true]);
  });
});

describe("화면 줄에만 종류가 붙는다(core/sayLine.js)", () => {
  test("readLine은 결과 글을 그대로 돌려주고, 화면 줄이 틀과 같은 글자일 때만 종류가 붙는다", () => {
    const summary = "학생 3명. 학년별로 보일 때는 table을 그대로 옮기세요.";
    expect(readLine(summary, "read.students", { n: 3 })).toBe(summary);
    expect(shown({ summary }, { name: "get_my_students", label: "내 학생", readOnly: true })).toMatchObject({ summary: "학생 3명", summaryI18n: { key: "read.students", params: { n: 3 } } });
    // 앞에 다른 말이 붙어 줄이 달라지면 붙지 않는다(원문 그대로 보인다)
    const other = readLine("학교 전체에서 본 학생 4명", "read.students", { n: 4 });
    expect(shown({ summary: other }, { name: "get_my_students", readOnly: true }).summaryI18n).toBeUndefined();
    expect(() => readLine("가", "read.none", {})).toThrow();
  });

  test("readLineAs·shownAs는 글을 받은 그대로 두고 종류만 붙인다", () => {
    expect(shownAs("일정 2건(개인 2)", "read.events", { n: 2, personal: 2, course: 0, school: 0 })).toBe("일정 2건(개인 2)");
    expect(saidOf("일정 2건(개인 2)")).toEqual({ key: "read.events", params: { n: 2, personal: 2, course: 0, school: 0 } });
    expect(readLineAs("조건이 다른 줄입니다. 뒤 문장.", "read.students", { n: 1 }, "학생 ")).toBe("조건이 다른 줄입니다. 뒤 문장.");
    expect(saidOf("조건이 다른 줄입니다")).toBeUndefined();
  });
});

describe("대표 읽기 도구: 모델에 가는 결과 글은 전과 같고, 화면에 가는 줄에 종류가 붙는다", () => {
  test("count_screen_rows", async () => {
    const page = { pageType: "sheet", chatSnapshot: { totalCount: 2, items: [{ title: "강하늘", fields: { 학년: "1", 점수: "9" } }, { title: "도별", fields: { 학년: "2", 점수: "8" } }] } };
    const out = await countScreenRows.handler({ pageContext: page }, { where: [{ field: "학년", equals: "1" }], unit: "명" });
    expect(out.summary).toBe("화면 항목 2명 중 조건(학년 = 1)이 모두 맞는 항목 1명: 강하늘(학년 1). 코드가 센 수이니 이 수로 답하세요.");
    expect(shown(out, countScreenRows)).toMatchObject({ summary: "조건 맞는 항목 1명", summaryI18n: { key: "read.rowsHit", params: { n: 1 } } });
  });

  test("read_board_posts: 글 하나", async () => {
    const board = { _id: "b".repeat(24), name: "과학", schoolId: "s1" };
    const post = { _id: "1".repeat(24), board: board._id, title: "기말고사 범위 안내", content: "광합성", isDraft: false, authorName: "박선생", createdAt: new Date("2026-12-10T01:00:00Z") };
    const ctx = { user: { _id: "u1", academyId: "acad", userId: "t1" }, academyId: "acad", pageContext: {}, deps: { loadReadableBoards: async () => [{ board, role: "teacher" }], findPosts: async () => [post], countComments: async () => new Map(), loadComments: async () => ({ count: 0, rows: [] }) } };
    const out = await readBoardPosts.handler(ctx, { post: post._id });
    expect(out.summary.split("\n")[0]).toBe("「과학」 보드의 글 「기말고사 범위 안내」");
    expect(out.summary).toContain("\n---\n광합성\n---");
    expect(out.i18n).toBeUndefined();
    expect(shown(out, readBoardPosts)).toMatchObject({ summary: "「과학」 보드의 글 「기말고사 범위 안내」", summaryI18n: { key: "read.post", params: { board: "과학", title: "기말고사 범위 안내" } } });
  });

  test("학교 전체 수업·웹 앱 초안: display에 종류가 붙고 결과 글은 그대로다", () => {
    const courses = schoolCoursesResult([{ classTitle: "국어" }, { classTitle: "수학", teaches: true }]);
    expect(courses.summary).toMatch(/^이 학교 이번 학기 전체 수업 2개\(수업 > 전체 목록과 같음\. 내 수업만이 아님\)\./);
    expect(courses.display).toBe("학교 전체 수업 2개");
    expect(saidOf(courses.display)).toEqual({ key: "read.schoolCourses", params: { n: 2 } });
    const app = webAppResult({ title: "구구단", html: "<html></html>", version: 2, writeMode: "refine", verb: "고쳤습니다" });
    expect(app.summary).toMatch(/^「구구단」 웹 앱\(HTML 13자\)을 고쳤습니다\./);
    expect(app.display).toBe("「구구단」 웹 앱 2판 HTML 13자");
    expect(saidOf(app.display)).toEqual({ key: "read.webAppVersion", params: { title: "구구단", chars: "13", version: 2 } });
  });

  test("종류는 줄 옆에 저장돼 다시 연 대화도 같은 글로 그린다(줄 글은 그대로)", () => {
    const log = createThinkingLog();
    const summary = readLine("학교 자료 2건", "read.libraryHits", { n: 2 });
    log.record("tool", withSaid("tool", { name: "search_school_library", status: "done", label: "학교 자료 찾기", summary }));
    expect(thinkingField(log.list(), log.items())).toEqual({
      thinking: ["학교 자료 찾기: 학교 자료 2건"],
      thinkingViews: [{ text: "학교 자료 찾기: 학교 자료 2건", tool: "search_school_library", status: "done", summary: "학교 자료 2건", summaryI18n: { key: "read.libraryHits", params: { n: 2 } } }],
    });
  });
});

describe("도구(코드)가 만든 질문 카드: 글과 보내는 값은 한국어 그대로이고, 물음·사실 줄·보기에 종류가 붙는다", () => {
  const boards = [{ _id: "b1", name: "과학" }, { _id: "b2", name: "국어" }];
  /** 종류의 틀에 값을 끼운 글(사전의 ko 글과 같은 글자다). */
  const filled = (kind) => SAYINGS[kind.key].replace(/\{\{(\w+)\}\}/g, (_, name) => String(kind.params[name] ?? ""));

  test("말한 보드가 없을 때 고르는 카드", () => {
    const { ask } = missingBoardAsk({}, { phrase: "나의 보드", candidates: boards, what: "쓸" });
    expect(ask.question).toBe("「나의 보드」를 찾지 못했어요. 어느 보드에 쓸까요?");
    expect(ask.facts).toBe("고를 수 있는 보드는 2곳이에요.");
    expect(ask.i18n).toEqual({ question: { key: "read.ask.boardMissedWrite", params: { name: "나의 보드" } }, facts: { key: "read.ask.boardCount", params: { n: 2 } } });
    expect(filled(ask.i18n.facts)).toBe(ask.facts);
    expect(ask.options).toEqual([
      { label: "과학", ref: "b1" },
      { label: "국어", ref: "b2" },
      { label: "새 보드 만들기", description: "「나의 보드」 이름으로 새 보드를 만들어요", i18n: { label: { key: "read.ask.newBoard", params: {} }, description: { key: "read.ask.newBoardDesc", params: { name: "나의 보드" } } } },
    ]);
    expect(filled(ask.options[2].i18n.label)).toBe(ask.options[2].label);
    expect(filled(ask.options[2].i18n.description)).toBe(ask.options[2].description);
    // 모르는 동사면 물음의 종류를 싣지 않는다(원문 그대로 보인다)
    expect(missingBoardAsk({}, { phrase: "가", candidates: boards, what: "올릴" }).ask.i18n).toEqual({ facts: { key: "read.ask.boardCount", params: { n: 2 } } });
  });

  test("보드를 말하지 않았을 때 고르는 카드", () => {
    const { ask } = chooseBoardAsk({}, { candidates: boards, what: "만들" });
    expect(ask.question).toBe("어느 보드에 만들까요?");
    expect(ask.i18n.question).toEqual({ key: "read.ask.boardWhichMake", params: {} });
    expect(filled(ask.i18n.question)).toBe(ask.question);
    expect(chooseBoardAsk({}, { candidates: boards, what: "만들", query: "수학", missed: true }).ask.i18n.question).toEqual({ key: "read.ask.boardMissedMake", params: { name: "수학" } });
  });

  test("교사·학생 중 누구 것인지 묻는 카드: 보기의 값은 그대로이고 이름·설명에 종류가 붙는다", () => {
    const ask = roleAsk({ base: "보드 채팅", target: "", teacher: { current: "켬" }, student: { current: "끔" } });
    expect(ask.question).toBe("교사·학생 중 누구의 보드 채팅인가요?");
    expect(ask.facts).toBe("지금: 교사 켬, 학생 끔");
    expect(filled(ask.i18n.question)).toBe(ask.question);
    expect(filled(ask.i18n.facts)).toBe(ask.facts);
    expect(ask.options.map((option) => option.label)).toEqual(["교사", "학생", "둘 다"]);
    for (const option of ask.options) {
      expect(filled(option.i18n.label)).toBe(option.label);
      expect(filled(option.i18n.description)).toBe(option.description);
    }
  });

  test("양식 재료를 묻는 카드·후보가 많은 카드", () => {
    const gap = filingMaterialGap({ page: { formTitle: "체험학습 신청", fields: [{ label: "사유" }] }, material: "" });
    if (gap) {
      expect(filled(gap.ask.i18n.question)).toBe(gap.ask.question);
      expect(gap.ask.options[0]).toMatchObject({ label: "견본으로 먼저 써 줘", i18n: { label: { key: "read.ask.sample" } } });
    }
    const who = candidateAskOf({ query: "김", total: 9, more: false, options: [{ label: "김가(1)" }, { label: "김나(2)" }] });
    expect(who.question).toBe("「김」에 맞는 사람이 9명입니다. 누구인가요?");
    expect(who.facts).toBe("「김」 후보가 9명이라 2명만 보기로 보입니다. 다른 사람은 이름과 번호를 직접 입력해 주세요.");
    expect(filled(who.i18n.question)).toBe(who.question);
    expect(filled(who.i18n.facts)).toBe(who.facts);
  });

  test("저장할 때 보기의 종류가 남고, 모양이 어긋난 종류는 버린다", () => {
    const { ask } = missingBoardAsk({}, { phrase: "나의 보드", candidates: boards, what: "쓸" });
    const stored = normalizeAskCard({ ...ask, options: [...ask.options, { label: "가", i18n: { label: { key: "나쁜 키" } } }] });
    expect(stored.i18n).toEqual(ask.i18n);
    expect(stored.options[2]).toMatchObject({ label: "새 보드 만들기", i18n: ask.options[2].i18n });
    expect(stored.options[3].i18n).toBeUndefined();
    expect(stored.options[0].i18n).toBeUndefined();
  });
});

describe("생각 과정의 단계 줄(think.*): 글자는 그대로이고 종류가 붙는다", () => {
  const step = (message) => withSaid("step", { message });

  test("진행 이름표가 틀이면 「이름표 (대기 중… n초)」 줄에 이름표의 종류가 값으로 실린다", () => {
    const label = saidOf("문서 점검 중");
    expect(label).toEqual({ key: "think.label.docReview", params: {} });
    const waiting = say("think.waiting", { labelSay: label, seconds: 8 }).text;
    expect(waiting).toBe("문서 점검 중 (대기 중… 8초)");
    expect(step(waiting).i18n).toEqual({ key: "think.waiting", params: { labelSay: label, seconds: 8 } });
    const chunk = say("think.label.evalChunk", { done: 1, total: 3 });
    expect(say("think.received", { labelSay: chunk.i18n, chars: 120 }).text).toBe("평가 초안 작성 중 (1/3묶음) (120자 수신)");
  });

  test("미리 읽기·다시 하기 줄", () => {
    expect(step(pastedSenderStep("가학생", [])).i18n).toEqual({ key: "think.senderNone", params: { name: "가학생" } });
    // 상태가 낀 줄은 종류가 없다(원문 그대로 보인다)
    expect(step(pastedSenderStep("가학생", ["국어: 평가 있음"])).i18n).toBeUndefined();
    const redo = FINAL_CHECKS.find((one) => one.id === "redo").check("", { pendingRedo: { name: "write_document", label: "문서 작성", next: "" } });
    expect(redo.step).toBe("문서 작성 다시 하는 중…");
    expect(step(redo.step).i18n).toEqual({ key: "think.redo", params: { tool: "write_document" } });
  });
});
