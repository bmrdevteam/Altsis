import i18n from "i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import AskCard from "./AskCard";
import { askCardOf, askFactsText, askQuestionText, DECIDE_FOR_ME_TEXT } from "./askCard";
import ConfirmationDetails from "./ConfirmationDetails";
import { WithOriginal } from "./OriginalText";
import SaveCheckRow from "./SaveCheckRow";
import { confirmLabel, confirmNote, confirmSummary, confirmTitle, confirmValue } from "./confirmLabels";
import { confirmationBusyLine } from "./confirmationCard";
import { buildHistoryForSkill } from "./historyForSkill";
import { resultOriginal, shownContent } from "./localNotice";
import words from "./serverWords.json";
import { plainSetupWord, setupLineText, setupOptionValue } from "./setupWords";
import { friendlyAlterError, takeSseEvents } from "./sse";
import { stepLineParts, stepLineText, storedStepViews, toolStepView } from "./stepView";
import LiveLine from "./LiveLine";
import ThinkingLine, { foldStep, keptSteps, shownSteps, storedThinking, type TThinkingStep } from "./ThinkingLine";

jest.mock("components/markdown", () => ({ MarkdownViewer: ({ content }: { content: string }) => <div>{content}</div> }));

/**
 * 서버가 준 한국어 고정 글을 화면에 그리는 자리에서만 바꾸는 규칙(confirmLabels·stepView·setupWords).
 * - 한국어 화면: 서버 글 그대로(사전을 거치지 않는다).
 * - 영어 화면: 알려진 이름만 바뀌고, 모르는 글·사용자 글은 그대로.
 * - 서버에서 받은 값, 줄을 묶는 판별, Alter에 가는 기록은 화면 언어와 상관없이 같다.
 */
const HANGUL = /[가-힣]/;
const GROUPS = ["confirmLabel", "confirmTitle", "stepMessage", "stepSummary", "setupWord"] as const;
const DICT = { confirmLabel: "confirm.label", confirmTitle: "confirm.title", stepMessage: "stepLine.message", stepSummary: "stepLine.summary", setupWord: "setup.name" };
const NAMES = GROUPS.flatMap((group) => Object.entries(words[group] as Record<string, string>).map(([name, key]) => [group, name, key] as const));

const card = {
  id: "c1",
  stage: "before_execute",
  skillId: "create_calendar_event",
  title: "내 일정 추가",
  details: [
    { fields: [{ label: "일정명", value: "제목" }, { label: "일시", value: "12월 24일 오후 3시", before: "12월 23일" }, { label: "우리 반 이름표", value: "메모" }] },
  ],
};
const SSE =
  'event: step\ndata: {"message":"설정 확인 중...","transient":true}\n\n' +
  'event: tool\ndata: {"name":"get_my_courses","label":"내 수업","status":"running","activity":"내 수업 확인 중","text":"내 수업 확인 중…"}\n\n' +
  'event: tool\ndata: {"name":"get_my_courses","label":"내 수업","status":"done","summary":"수업 3개","text":"내 수업: 수업 3개"}\n\n' +
  'event: tool\ndata: {"name":"create_calendar_event","label":"내 일정 추가","status":"running","activity":"내 일정 추가 준비 중","text":"내 일정 추가 준비 중…"}\n\n' +
  'event: tool\ndata: {"name":"create_calendar_event","label":"내 일정 추가","status":"done","summary":"확인 카드 준비","text":"내 일정 추가: 확인 카드 준비"}\n\n' +
  'event: tool\ndata: {"name":"web_search","label":"웹 검색","status":"error","text":"웹 검색 실패"}\n\n' +
  'event: step\ndata: {"message":"검토 · 2곳 고침"}\n\n' +
  'event: step\ndata: {"message":"초안을 검토하는 중..."}\n\n';
const stream = () => takeSseEvents(SSE).events;
const fold = (events: ReturnType<typeof stream>) => events.reduce<TThinkingStep[]>((list, event) => (event.item ? foldStep(list, event.item) : list), []);

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("대응표와 사전", () => {
  it.each(NAMES)("%s 「%s」: ko 사전은 같은 글자, en 사전은 한글이 없다", (group, name, key) => {
    expect(i18n.t(`alter:${DICT[group]}.${key}`, { lng: "ko" })).toBe(name);
    const en = i18n.t(`alter:${DICT[group]}.${key}`, { lng: "en" });
    expect(en).not.toMatch(HANGUL);
    expect(en).not.toBe(`${DICT[group]}.${key}`);
  });
});

describe("확인 카드의 이름표·제목", () => {
  it("한국어 화면은 서버 글 그대로다(사전을 거치지 않는다)", () => {
    const spy = jest.spyOn(i18n, "t");
    for (const name of Object.keys(words.confirmLabel)) expect(confirmLabel(name, card)).toBe(name);
    for (const name of Object.keys(words.confirmTitle)) expect(confirmTitle(name)).toBe(name);
    expect(confirmTitle("내 일정 추가")).toBe("내 일정 추가");
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    render(<ConfirmationDetails details={card.details} card={card} />);
    expect(screen.getByRole("rowheader", { name: "일정명" })).toBeInTheDocument();
  });

  it("영어 화면은 알려진 이름표만 바꾸고 값과 모르는 이름표는 그대로 둔다", async () => {
    await i18n.changeLanguage("en");
    render(<ConfirmationDetails details={card.details} card={card} />);
    expect(screen.getByRole("rowheader", { name: "Event name" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Date & time" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "우리 반 이름표" })).toBeInTheDocument();
    // 값은 이름표와 글자가 같아도(「제목」「메모」) 사용자 글이다
    expect(screen.getByText("제목")).toBeInTheDocument();
    expect(screen.getByText("메모")).toBeInTheDocument();
    expect(screen.getByText("12월 24일 오후 3시")).toBeInTheDocument();
    for (const name of Object.keys(words.confirmLabel)) expect(confirmLabel(name, card)).not.toMatch(HANGUL);
  });

  it("이름표를 학교·사용자가 짓는 카드는 글자가 같아도 바꾸지 않는다", async () => {
    await i18n.changeLanguage("en");
    expect(confirmLabel("제목", { skillId: "save_syllabus_info" })).toBe("제목");
    expect(confirmLabel("메모", { skillId: "save_student_records" })).toBe("메모");
    // 새 수업 카드: 기본 항목 덩이는 바꾸고, 강의계획서 덩이(양식 칸 이름)는 그대로
    expect(confirmLabel("수업", { skillId: "create_course" })).toBe("Course");
    expect(confirmLabel("수업", { skillId: "create_course" }, "강의계획서")).toBe("수업");
    // 묶음 카드는 덩이 제목이 그 일의 도구 이름이다
    expect(confirmLabel("제목", { skillId: "write_batch" }, i18n.t("owner:audit.tool.save_syllabus_info", { lng: "ko" }))).toBe("제목");
    expect(confirmLabel("제목", { skillId: "write_batch" }, i18n.t("owner:audit.tool.write_post", { lng: "ko" }))).toBe("Title");
    expect(confirmLabel("제목", { skillId: "write_batch" }, "수업 승인 취소")).toBe("제목");
  });

  it("제목은 고정 제목이나 도구 이름표와 같을 때만 바꾼다", async () => {
    const toolTitle = i18n.t("owner:audit.tool.create_calendar_event", { lng: "ko" });
    await i18n.changeLanguage("en");
    expect(confirmTitle("수업 승인 취소")).toBe("Cancel course approval");
    expect(confirmTitle(toolTitle)).toBe(i18n.t("owner:audit.tool.create_calendar_event"));
    expect(confirmTitle(toolTitle)).not.toMatch(HANGUL);
    // 도구가 지은 이번 일의 이름(대응표에 없는 한국어 제목)은 그 카드·덩이의 도구 이름으로 그린다
    expect(confirmTitle(`${toolTitle} 3건`)).toBe(`${toolTitle} 3건`);
    expect(confirmTitle("우리 반 권한 예외", { skillId: "manage_permission_exceptions" })).toBe(i18n.t("owner:audit.tool.manage_permission_exceptions"));
    expect(confirmTitle("글 지우기", { tool: "manage_post" })).toBe(i18n.t("owner:audit.tool.manage_post"));
    // 서버가 종류를 덧붙인 제목(묶음 카드)
    expect(confirmTitle(`${toolTitle} 3건`, { skillId: "write_batch", i18n: { title: { key: "say.title.batchTool", params: { title: toolTitle, n: 3, tool: "create_calendar_event" } } } })).toBe(`${i18n.t("owner:audit.tool.create_calendar_event")} × 3`);
    expect(confirmTitle("변경 2건", { skillId: "write_batch", i18n: { title: { key: "say.title.batch", params: { n: 2 } } } })).toBe("2 changes");
    expect(confirmTitle("우리 반 소풍")).toBe("우리 반 소풍");
    expect(confirmTitle("")).toBe("");
    expect(confirmationBusyLine({ id: "c", stage: "before_execute", skillId: "confirm_course", title: "수업 승인" })).toContain("Approve course");
  });
});

describe("서버가 덧붙인 종류와 값(i18n 칸)", () => {
  const said = {
    ...card,
    summary: "내 일정에 「제목」을 넣습니다. 올리면 모두가 봅니다.",
    details: [
      {
        title: "내 일정 추가",
        tool: "create_calendar_event",
        note: "같은 시간에 다른 일정이 있습니다.",
        fields: [
          { label: "구분", value: "학교 일정", i18n: { value: { key: "say.value.schoolEvent", params: {} } } },
          { label: "리마인더 2", value: "회의 · 3시", i18n: { label: { key: "say.label.reminderN", params: { n: 2 } } } },
          { label: "메모", value: "학교 일정" },
        ],
      },
    ],
  };

  it("한국어 화면은 서버 글 그대로다(사전을 거치지 않는다)", () => {
    const spy = jest.spyOn(i18n, "t");
    expect(confirmValue("학교 일정", said.details[0].fields[0].i18n?.value)).toBe("학교 일정");
    expect(confirmLabel("리마인더 2", said, undefined, said.details[0].fields[1].i18n?.label)).toBe("리마인더 2");
    expect(confirmNote(said.details[0].note)).toEqual({ text: said.details[0].note });
    expect(confirmSummary(said.summary)).toEqual({ text: said.summary });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    const { container } = render(<ConfirmationDetails details={said.details} card={said} />);
    expect(screen.getByText("같은 시간에 다른 일정이 있습니다.")).toBeInTheDocument();
    // 한국어 화면에는 원문 펼치기가 없다(글이 그대로 보인다)
    expect(container.querySelector("details")).toBeNull();
    expect(screen.getByRole("rowheader", { name: "리마인더 2" })).toBeInTheDocument();
  });

  it("영어 화면은 덧붙인 칸으로 그리고, 옮길 글이 없는 주석·요약은 사라지지 않는다(원문을 펼쳐 볼 수 있다)", async () => {
    await i18n.changeLanguage("en");
    render(<ConfirmationDetails details={said.details} card={said} />);
    expect(screen.getByRole("rowheader", { name: "Reminder 2" })).toBeInTheDocument();
    expect(screen.getByText("School event")).toBeInTheDocument();
    // 종류가 없는 값은 글자가 같아도 사용자 글이다
    expect(screen.getByText("학교 일정")).toBeInTheDocument();
    expect(screen.getByText("회의 · 3시")).toBeInTheDocument();
    // 주석(누르기 전에 봐야 할 사실)은 감추지 않는다: 안내 한 줄 + 원문. 옮긴 글이 하나도 없는 카드 주석은 처음부터 펼쳐 둔다(#2728 —
    // 무엇을 바꾸는지 모른 채 누르지 않게. 번역이 붙으면 사라지는 임시 상태)
    expect(screen.getByText("Details for this change are available in Korean only.")).toBeInTheDocument();
    const original = screen.getByText("같은 시간에 다른 일정이 있습니다.");
    const fold = original.closest("details")!;
    expect(fold).not.toBeNull();
    expect(fold.open).toBe(true);
    expect(fold.querySelector("summary")).toHaveTextContent("Show original");
    expect(original).toBeVisible();
    // 요약도 같다: 일반 문구 아래에 원문
    expect(confirmSummary(said.summary)).toEqual({ text: i18n.t("alter:confirm.genericSummary"), original: said.summary, open: true });
    const view = render(<WithOriginal parts={confirmSummary(said.summary)} />);
    expect(view.container).toHaveTextContent("Review this change, then confirm.");
    expect(view.container.querySelector("details [data-original]")).toHaveTextContent(said.summary);
    expect(confirmSummary("")).toEqual({ text: "" });
    expect(confirmSummary("Saved in English.")).toEqual({ text: "Saved in English." });
  });

  it("영어 화면: 종류가 붙은 주석·요약은 그 언어로 그리고 원문 펼치기를 두지 않는다", async () => {
    await i18n.changeLanguage("en");
    const say = { key: "say.check.recheckOk", params: {} };
    expect(confirmNote("다시 확인해 보니 저장한 대로 들어가 있어요.", say)).toEqual({ text: i18n.t("alter:say.check.recheckOk") });
    expect(confirmSummary("다시 확인해 보니 저장한 대로 들어가 있어요.", say).original).toBeUndefined();
    // 종류의 글이 서버 글의 일부만 옮기면(more) 원문을 함께 둔다
    expect(confirmNote("가. 나.", { ...say, more: true })).toEqual({ text: i18n.t("alter:say.check.recheckOk"), original: "가. 나." });
  });
});

describe("확인 카드 결과 글(contentSay)", () => {
  const one = { content: "「소풍 안내」 글을 고쳤습니다.", contentSay: [{ key: "say.result.postEdited", params: { title: "소풍 안내" } }] };
  const many = {
    content: "1. 개인 일정 「회의」 (12월 24일)을 추가했습니다.\n2. 저장하지 못했습니다. 권한이 없습니다.\n3. 양식을 고쳤습니다.",
    contentSay: [{ key: "say.result.personalEventAdded", params: { title: "회의" } }, { key: "say.result.itemFailed", params: { tool: "write_post" } }, { key: "say.result.saved", params: { tool: "manage_form" } }],
  };

  it("한국어 화면과 종류가 없는 글(Alter의 답·옛 대화)은 본문 그대로다", async () => {
    expect(shownContent(one)).toBe(one.content);
    expect(shownContent(many)).toBe(many.content);
    await i18n.changeLanguage("en");
    expect(shownContent({ content: "네, 정리해 드릴게요." })).toBe("네, 정리해 드릴게요.");
    expect(shownContent({ content: "네", contentSay: [] })).toBe("네");
    expect(shownContent({ content: "네", contentSay: [{ key: "say.none" }] })).toBe("네");
  });

  it("영어 화면은 줄마다 서버가 준 종류로 그린다(사용자 글은 그대로 끼운다)", async () => {
    await i18n.changeLanguage("en");
    expect(shownContent(one)).toBe("Updated the post “소풍 안내”.");
    expect(shownContent(many)).toBe(
      ["1. Added the personal event “회의”.", `2. ${i18n.t("owner:audit.tool.write_post")}: couldn't save.`, `3. ${i18n.t("owner:audit.tool.manage_form")}: done.`].join("\n")
    );
    // Alter에 가는 기록은 본문 그대로다
    const history = buildHistoryForSkill([{ id: "u", role: "user" as const, content: "고쳐 줘", skill: "agent" }, { id: "a", role: "assistant" as const, skill: "agent", ...one }, { id: "u2", role: "user" as const, content: "고마워", skill: "agent" }], "agent");
    expect(JSON.stringify(history)).toContain("「소풍 안내」 글을 고쳤습니다.");
    expect(JSON.stringify(history)).not.toContain("say.result");
  });
});

describe("생각 과정 줄", () => {
  it("서버 줄 글과 묶기·남기기는 화면 언어와 상관없이 같다", async () => {
    const ko = stream();
    await i18n.changeLanguage("en");
    const en = stream();
    expect(en).toEqual(ko);
    expect(en.map((event) => event.step)).toEqual([
      "설정 확인 중...", "내 수업 확인 중…", "내 수업: 수업 3개", "내 일정 추가 준비 중…", "내 일정 추가: 확인 카드 준비", "웹 검색 실패", "검토 · 2곳 고침", "초안을 검토하는 중...",
    ]);
    const kept = ["내 수업: 수업 3개", "내 일정 추가: 확인 카드 준비", "웹 검색 실패", "검토 · 2곳 고침", "초안을 검토하는 중..."];
    expect(keptSteps(fold(en))).toEqual(kept);
    expect(shownSteps(fold(en))).toEqual(kept);
    // 화면용 정보(view)를 뺀 줄도 같은 자리에 접힌다: 판별은 글과 열쇠로만 한다
    expect(keptSteps(fold(en.map((event) => ({ ...event, item: event.item && { ...event.item, view: undefined } }))))).toEqual(kept);
    // 저장됐다 돌아온 줄(글뿐)도 같다
    expect(storedThinking(kept)).toEqual(kept);
  });

  it("도구 이벤트에서 도구 id와 상태를 뽑는다", () => {
    expect(toolStepView({ name: "get_my_courses", label: "내 수업", status: "running", summary: "x" })).toEqual({ tool: "get_my_courses", label: "내 수업", status: "running" });
    expect(toolStepView({ name: "a_b", status: "done", summary: " 3건 " })).toEqual({ tool: "a_b", status: "done", summary: "3건" });
    expect(toolStepView({ name: "a_b", status: "weird" })).toBeUndefined();
    expect(toolStepView({ status: "done" })).toBeUndefined();
  });

  it("한국어 화면은 받은 글 그대로다(사전을 거치지 않는다)", () => {
    const spy = jest.spyOn(i18n, "t");
    for (const item of fold(stream())) expect(stepLineText(item.text, item.view)).toBe(item.text);
    for (const name of Object.keys(words.stepMessage)) expect(stepLineText(name)).toBe(name);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("영어 화면은 도구 줄과 알려진 단계 글만 바꾼다", async () => {
    await i18n.changeLanguage("en");
    const tool = (id: string) => i18n.t(`owner:audit.tool.${id}` as "owner:audit.tool.web_search");
    const running = stream().filter((event) => event.item?.open).map((event) => stepLineText(event.item!.text, event.item!.view));
    expect(running).toEqual([`${tool("get_my_courses")}: working…`, `${tool("create_calendar_event")}: working…`]);
    expect(fold(stream()).map((item) => stepLineText(item.text, item.view))).toEqual([
      `${tool("get_my_courses")}: done`, // 종류가 없는 한국어 결과 글은 보이지 않는다(「완료」 줄)
      `${tool("create_calendar_event")}: confirmation card ready`,
      `${tool("web_search")}: failed`,
      "", // 종류가 없는 한국어 단계 글은 보이지 않는다
      "Reviewing the draft...",
    ]);
    expect(stepLineText("내 수업 완료", { tool: "get_my_courses", label: "내 수업", status: "done" })).toBe(`${tool("get_my_courses")}: done`);
    expect(stepLineText("답 형식: 형식을 다시 확인하는 중", { tool: "_parse", label: "답 형식", status: "error", summary: "형식을 다시 확인하는 중" })).toBe("Answer format: rechecking the format");
    // 사전에 없는 도구는 한국어 이름표·속 이름 대신 일반 이름(12/24 결정: 영어 화면에 한국어가 섞이지 않게, #2728)
    expect(stepLineText("새 도구 완료", { tool: "brand_new_tool", label: "새 도구", status: "done" })).toBe("Task: done");
    for (const name of Object.keys(words.stepMessage)) expect(stepLineText(name)).not.toMatch(HANGUL);
    // 목록은 옮길 글이 없는 줄도 감추지 않는다: 결과 한 줄·줄 전체를 원문으로 펼쳐 볼 수 있다
    expect(fold(stream()).map((item) => stepLineParts(item.text, item.view))).toEqual([
      { text: `${tool("get_my_courses")}: done`, original: "수업 3개" },
      { text: `${tool("create_calendar_event")}: confirmation card ready` },
      { text: `${tool("web_search")}: failed` },
      { text: "This step is available in Korean only.", original: "검토 · 2곳 고침" },
      { text: "Reviewing the draft..." },
    ]);
    expect(stepLineParts("새 도구: 권한이 없습니다", { tool: "brand_new_tool", label: "새 도구", status: "error", summary: "권한이 없습니다" })).toEqual({ text: "Task: failed", original: "권한이 없습니다" });
    // 옛 대화의 저장본(글뿐): 작업 중 한 줄(글만)에는 한국어가 보이지 않는다
    expect(stepLineText("내 수업: 수업 3개")).toBe("");
    expect(stepLineText("내 수업 확인 중…")).toBe("");
    expect(stepLineText("우리 반 회의 준비 중...")).toBe("");
    expect(stepLineText("Fetching https://example.com")).toBe("Fetching https://example.com");
  });

  it("서버가 덧붙인 종류(summaryI18n·i18n)로 값이 낀 줄을 그린다", async () => {
    const sse =
      'event: tool\ndata: {"name":"get_my_courses","label":"내 수업","status":"done","summary":"수업 3개","summaryI18n":{"key":"say.display.courses","params":{"n":3}},"text":"내 수업: 수업 3개"}\n\n' +
      'event: step\ndata: {"message":"검토 · 2곳 고침","i18n":{"key":"say.step.reviewFixed","params":{"n":2}}}\n\n';
    const items = fold(takeSseEvents(sse).events);
    expect(items.map((item) => stepLineText(item.text, item.view))).toEqual(["내 수업: 수업 3개", "검토 · 2곳 고침"]);
    await i18n.changeLanguage("en");
    expect(items.map((item) => stepLineText(item.text, item.view))).toEqual([`${i18n.t("owner:audit.tool.get_my_courses")}: Courses: 3`, "Review · 2 fixed"]);
    // 줄 글(저장·판별하는 값)은 종류가 붙어도 같다
    expect(keptSteps(items)).toEqual(["내 수업: 수업 3개", "검토 · 2곳 고침"]);
  });

  it("다시 연 대화: 저장된 화면용 정보(thinkingViews)로 되살리고, 없는 옛 줄은 줄 수만 남는다", async () => {
    const stored = [
      { text: "내 수업: 수업 3개", tool: "get_my_courses", status: "done", summary: "수업 3개", summaryI18n: { key: "say.display.courses", params: { n: 3 } } },
      { text: "웹 검색 실패", tool: "web_search", status: "error" },
      { text: "검토 · 2곳 고침", i18n: { key: "say.step.reviewFixed", params: { n: 2 } } },
      { text: "", tool: "x", status: "done" },
      { text: "모양이 어긋난 줄", tool: "x", status: "어긋남" },
    ];
    const views = storedStepViews(stored)!;
    expect(views.map((row) => row.text)).toEqual(["내 수업: 수업 3개", "웹 검색 실패", "검토 · 2곳 고침"]);
    expect(storedStepViews(undefined)).toBeUndefined();
    expect(storedStepViews([])).toBeUndefined();
    const lines = ["내 수업: 수업 3개", "웹 검색 실패", "검토 · 2곳 고침"];
    const { unmount } = render(<ThinkingLine steps={lines} views={views} />);
    screen.getByRole("button").click();
    expect((await screen.findAllByRole("listitem"))[0]).toHaveTextContent("내 수업: 수업 3개");
    unmount();
    await i18n.changeLanguage("en");
    const again = render(<ThinkingLine steps={lines} views={views} />);
    screen.getByRole("button").click();
    expect((await screen.findAllByRole("listitem"))[0]).toHaveTextContent(`${i18n.t("owner:audit.tool.get_my_courses")}: Courses: 3`);
    expect(screen.getByText("Review · 2 fixed")).toBeInTheDocument();
    again.unmount();
    // 옛 대화(화면용 정보 없음): 「생각 과정 3단계」 한 줄로 접혀 있고 한국어는 보이지 않는다(펼치면 줄마다 원문을 볼 수 있다)
    render(<ThinkingLine steps={lines} />);
    expect(screen.getByRole("button")).toBeEnabled();
    expect(screen.getByRole("button")).toHaveTextContent(i18n.t("alter:steps.thinkingMany", { n: 3 }));
    expect(document.body.textContent).not.toMatch(HANGUL);
  });

  it("지금 하는 일은 화면용 정보가 있으면 그것으로, 없으면 일반 문구로 말한다", async () => {
    await i18n.changeLanguage("en");
    const items = fold(stream().slice(0, 2));
    const { unmount } = render(<LiveLine steps={shownSteps(items)} views={items} since={0} />);
    expect(screen.getByRole("button")).toHaveTextContent(`${i18n.t("owner:audit.tool.get_my_courses")}: working…`);
    unmount();
    // 화면용 정보가 없는 한국어 줄은 일반 문구로 보인다
    render(<LiveLine steps={shownSteps(items)} since={0} />);
    expect(screen.getByText(i18n.t("alter:stepLine.working"))).toBeInTheDocument();
  });
});

describe("Alter에 가는 기록", () => {
  it("화면용 정보(stepViews)와 화면 언어는 기록(buildHistoryForSkill)을 바꾸지 않는다", async () => {
    const items = fold(stream());
    const base = [
      { id: "u1", role: "user" as const, content: "내일 3시에 회의 넣어 줘", skill: "agent" },
      { id: "a1", role: "assistant" as const, content: "카드를 확인해 주세요.", skill: "agent", thinking: keptSteps(items), confirmation: card },
      { id: "u2", role: "user" as const, content: DECIDE_FOR_ME_TEXT, skill: "agent" },
    ];
    // 화면용 정보(stepViews)와 서버가 덧붙인 종류(카드 i18n)가 있어도 기록은 같다
    const saidCard = { ...card, i18n: { title: { key: "say.title.batch", params: { n: 2 } } }, details: card.details.map((group) => ({ ...group, tool: "create_calendar_event", fields: group.fields.map((field) => ({ ...field, i18n: { value: { key: "say.value.schoolEvent", params: {} } } })) })) };
    const withViews = base.map((msg) => (msg.role === "assistant" ? { ...msg, stepViews: items, confirmation: saidCard } : msg));
    const before = { agent: buildHistoryForSkill(base, "agent"), chat: buildHistoryForSkill(base, "chat") };
    expect(buildHistoryForSkill(withViews, "agent")).toEqual(before.agent);
    await i18n.changeLanguage("en");
    expect(buildHistoryForSkill(withViews, "agent")).toEqual(before.agent);
    expect(buildHistoryForSkill(withViews, "chat")).toEqual(before.chat);
    expect(JSON.stringify(before.agent)).not.toMatch(/stepViews|get_my_courses/);
  });
});

describe("되묻기 카드의 「알아서 정해 줘」", () => {
  const ask = { question: "어느 보드인가요?", options: [{ label: "우리 반" }, { label: "교사회" }], decideForMe: true, allowText: false };

  it("단추는 화면 언어로 「알아서 정하기」, 보내는 말은 서버가 아는 그대로다", async () => {
    const onAnswer = jest.fn();
    const { unmount } = render(<AskCard card={ask} answered={false} onAnswer={onAnswer} />);
    expect(screen.getByRole("button", { name: "알아서 정하기" })).toBeInTheDocument();
    unmount();
    await i18n.changeLanguage("en");
    render(<AskCard card={ask} answered={false} onAnswer={onAnswer} />);
    screen.getByRole("button", { name: "Decide for me" }).click();
    expect(onAnswer).toHaveBeenCalledWith(DECIDE_FOR_ME_TEXT);
    // 보기 이름(서버·모델이 지은 글)은 그대로 보이고 그대로 보낸다
    screen.getByRole("button", { name: "우리 반" }).click();
    expect(onAnswer).toHaveBeenLastCalledWith("우리 반");
  });
});

describe("계획 카드의 「취소」", () => {
  it("누르면 카드만 접고 아무 말도 보내지 않는다", () => {
    const onAnswer = jest.fn();
    render(<AskCard card={{ id: "plan-1", question: "이렇게 할까요?\n1. 공지 쓰기\n2. 일정 추가", options: [{ label: "진행" }], plan: { task: "상담 안내" } }} answered={false} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(screen.getByText("상담 안내 · 취소함")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "진행" })).toBeNull();
    expect(onAnswer).not.toHaveBeenCalled();
  });
});

describe("도구가 만든 되묻기 카드", () => {
  const tool = { question: "어느 보드인지 골라 주세요.", facts: "「우리」에 맞는 보드가 2개입니다.", options: [{ label: "우리 반" }, { label: "우리 학년" }], i18n: { question: { key: "say.ask.whichOne", params: {} }, facts: { key: "say.ask.matches", params: { n: 2 } } } };
  const model = { question: "어느 반 얘기인가요?", facts: "후보가 둘입니다.", options: [{ label: "1반" }, { label: "2반" }] };

  it("한국어 화면은 글 그대로, 영어 화면은 시스템이 만든 질문·사실 줄만 바꾸고 Alter가 지은 카드와 보기는 그대로 둔다", async () => {
    expect([askQuestionText(tool), askFactsText(tool)]).toEqual([tool.question, tool.facts]);
    expect(askCardOf(tool)?.i18n).toEqual(tool.i18n);
    await i18n.changeLanguage("en");
    expect([askQuestionText(tool), askFactsText(tool)]).toEqual(["Which one do you mean?", "Matches found: 2"]);
    expect([askQuestionText(model), askFactsText(model)]).toEqual([model.question, model.facts]);
    // 본문이 그 질문 그대로면 본문도 같은 글로, Alter가 쓴 본문은 그대로
    expect(shownContent({ content: tool.question, ask: tool })).toBe("Which one do you mean?");
    expect(shownContent({ content: "보드를 못 골랐어요. 골라 주세요.", ask: tool })).toBe("보드를 못 골랐어요. 골라 주세요.");
    render(<AskCard card={askCardOf(tool)!} answered={false} onAnswer={jest.fn()} />);
    expect(screen.getByText("Matches found: 2")).toBeInTheDocument();
    expect(screen.getByText("우리 반")).toBeInTheDocument();
  });
});

describe("설정 기록의 고정 이름", () => {
  const stored = Object.keys(words.setupWord);

  it("한국어 화면은 저장된 글 그대로다", () => {
    for (const name of stored) expect(plainSetupWord(name)).toBe(name);
    expect(setupLineText("문서 초안", ["새 작성", "공지", "빈 칸만"])).toBe("문서 초안 · 새로 쓰기 · 공지 · 빈 칸만");
    expect(setupOptionValue({ key: "fillEmptyOnly", value: "아니요 · 덮어쓰기 가능" })).toBe("아니요 · 덮어쓰기 가능");
  });

  it("영어 화면은 알려진 이름·값만 바꾸고 사용자 글은 그대로 둔다", async () => {
    await i18n.changeLanguage("en");
    for (const name of stored) expect(plainSetupWord(name)).not.toMatch(HANGUL);
    expect(setupLineText("문서 초안", ["공지", "빈 칸만", "학생 3", "우리 학교 양식"])).toBe("Document draft · Notice · Empty fields only · Students: 3 · 우리 학교 양식");
    // 수가 끼는 조각
    expect(["항목 4", "학생 12", "지침 2", "지난 응답 3건"].map(plainSetupWord)).toEqual(["Items: 4", "Students: 12", "Guidelines: 2", "Past responses: 3"]);
    expect(["항목 넷", "학생 3명", "지난 응답 3"].map(plainSetupWord)).toEqual(["항목 넷", "학생 3명", "지난 응답 3"]);
    expect(setupOptionValue({ key: "targetFields", value: "학생 3" })).toBe("학생 3");
    expect(setupOptionValue({ key: "scope", value: "미작성 행만" })).toBe("Unwritten rows only");
    // 양식 칸 이름 목록은 글자가 같아도 사용자 글이다
    expect(setupOptionValue({ key: "targetFields", value: "학생" })).toBe("학생");
    expect(setupOptionValue({ key: "contextFields", value: "전체" })).toBe("전체");
  });
});

describe("오류 줄", () => {
  it("한국어 화면은 서버 문장 그대로, 영어 화면은 아는 코드가 있으면 그 코드의 문구", async () => {
    const data = { code: "AI_USAGE_LIMIT_EXCEEDED", message: "오늘 쓸 수 있는 Alt를 모두 썼습니다." };
    expect(friendlyAlterError(data)).toBe(data.message);
    await i18n.changeLanguage("en");
    expect(friendlyAlterError(data)).toBe(i18n.t("alter:error.AI_USAGE_LIMIT_EXCEEDED"));
    expect(friendlyAlterError(data)).not.toMatch(HANGUL);
    // 코드가 없거나 모르는 코드여도 한국어 문장을 그대로 보이지 않는다(12/24 결정). 자리별 문구, 없으면 일반 문구.
    expect(friendlyAlterError({ message: "이번 주 할 일이 없습니다." })).toBe(i18n.t("alter:error.generic"));
    expect(friendlyAlterError({ code: "CONSUMED", message: "이미 사용한 확인입니다. 다시 요청해 주세요." }, "Couldn't finish.")).toBe("Couldn't finish.");
  });
});

/**
 * 영어 화면에서 옮길 글이 없는 서버 글은 **사라지지 않는다**. 확인을 누르는 사람이 판단에 쓰는 사실
 * (다시 읽은 값·확인되지 않은 까닭·저장하지 못한 까닭·단계의 결과)은 그 언어의 글 옆에 원문을 펼쳐 볼 수 있다.
 */
describe("영어 화면에서 빠지던 글: 원문 펼치기", () => {
  const unsure = {
    content: "「소풍 안내」 글을 고쳤습니다.\n\n제목: 소풍 안내\n본문: 내일 9시\n\n글이 목록에 없습니다. 다시 읽어 보니 저장된 내용이 확인되지 않았어요. 화면에서 직접 확인해 주세요.",
    contentSay: [{ key: "say.result.postEdited", params: { title: "소풍 안내" }, more: true, check: "failed" }],
  };
  const batch = {
    content: "1. 「소풍 안내」 글을 고쳤습니다.\n2. 저장하지 못했습니다. 같은 시간에 다른 일정이 있습니다.",
    contentSay: [{ key: "say.result.postEdited", params: { title: "소풍 안내" } }, { key: "say.result.itemFailed", params: { tool: "create_calendar_event" }, more: true }],
  };

  it("한국어 화면은 본문 그대로이고 원문 펼치기가 없다", () => {
    expect(shownContent(unsure)).toBe(unsure.content);
    expect(resultOriginal(unsure)).toBe("");
    expect(resultOriginal(batch)).toBe("");
  });

  it("저장 결과: 확인되지 않은 사실은 그 언어로 잇고, 다시 읽은 값·까닭은 원문으로 펼쳐 볼 수 있다", async () => {
    await i18n.changeLanguage("en");
    expect(shownContent(unsure)).toBe(`${i18n.t("alter:say.result.postEdited", { title: "소풍 안내" })} ${i18n.t("alter:say.check.unconfirmed")}`);
    expect(shownContent(unsure)).toMatch(/couldn't be confirmed/);
    expect(resultOriginal(unsure)).toBe(unsure.content);
    // 여러 건: 저장하지 못한 까닭이 일반 문구에서 빠지므로 원문을 둔다
    expect(resultOriginal(batch)).toBe(batch.content);
    // 종류의 글이 다 옮긴 결과·Alter의 답에는 두지 않는다
    expect(resultOriginal({ content: "「소풍 안내」 글을 고쳤습니다.", contentSay: [{ key: "say.result.postEdited", params: { title: "소풍 안내" } }] })).toBe("");
    expect(resultOriginal({ content: "네, 정리해 드릴게요." })).toBe("");
    // 다시 읽지 못한 저장
    expect(shownContent({ content: "가", contentSay: [{ key: "say.result.saved", params: { tool: "manage_form" }, check: "error" }] })).toContain(i18n.t("alter:say.check.unchecked"));
  });

  it("생각 과정 목록: 옮길 글이 없는 줄도 목록에 남고 원문을 펼칠 수 있다", async () => {
    await i18n.changeLanguage("en");
    const steps = ["내 수업: 수업 3개", "글쓰기: 권한이 없습니다"];
    const views = [{ text: steps[1], view: { tool: "write_post", status: "error" as const, summary: "권한이 없습니다" } }];
    render(<ThinkingLine steps={steps} views={views} />);
    fireEvent.click(screen.getByRole("button"));
    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("This step is available in Korean only.");
    expect(items[0].querySelector("details [data-original]")).toHaveTextContent("내 수업: 수업 3개");
    expect(items[1]).toHaveTextContent(`${i18n.t("owner:audit.tool.write_post")}: failed`);
    expect(items[1].querySelector("details [data-original]")).toHaveTextContent("권한이 없습니다");
    expect(items[1].querySelector("details")).not.toHaveAttribute("open");
  });

  it("「다시 확인」 줄: 결과는 그 언어로, 무엇이 맞지 않는지는 원문으로 펼쳐 볼 수 있다", async () => {
    await i18n.changeLanguage("en");
    const message = "글이 목록에 없습니다. 다시 읽어 보니 저장된 내용이 확인되지 않았어요. 화면에서 직접 확인해 주세요.";
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, recheck: true, check: "failed", message, said: [{ key: "say.check.unconfirmed", params: {}, more: true }] }) });
    const before = global.fetch;
    global.fetch = fetchMock as unknown as typeof fetch;
    try {
      const { container } = render(<SaveCheckRow card={{ id: "c1", stage: "before_execute", status: "consumed", saveCheck: "failed" }} onUndo={() => {}} />);
      fireEvent.click(screen.getByRole("button", { name: "Check again" }));
      expect(await screen.findByText(i18n.t("alter:say.check.unconfirmed"))).toBeInTheDocument();
      expect(container.querySelector("details [data-original]")).toHaveTextContent(message);
    } finally {
      global.fetch = before;
    }
  });
});

describe("이어 만든 글(조각 목록)과 날짜 값", () => {
  const note = "학교 일정이라 이 학교 사람 모두의 캘린더에 보입니다. 학교 전체 알림은 보내지 않습니다. 이 시간과 겹치는 일정: 「회의」(10:00~11:00).";
  const parts = { parts: [{ key: "say.note.schoolEvent", params: {} }, { key: "say.note.clash", params: { list: "「회의」(10:00~11:00)" } }] };

  it("한국어 화면은 서버 글 그대로다", () => {
    expect(confirmNote(note, parts)).toEqual({ text: note });
    expect(confirmValue("12월 24일 (목) 16:00 ~ 17:00", { key: "say.value.timeRange", params: { at: "2026-12-24T07:00:00.000Z", until: "2026-12-24T08:00:00.000Z" } })).toBe("12월 24일 (목) 16:00 ~ 17:00");
  });

  it("영어 화면: 조각을 다 옮기면 그 언어로만, 못 옮긴 조각이 있으면 원문을 함께 둔다", async () => {
    await i18n.changeLanguage("en");
    const shown = confirmNote(note, parts);
    expect(shown.text).toBe(`${i18n.t("alter:say.note.schoolEvent")} ${i18n.t("alter:say.note.clash", { list: "「회의」(10:00~11:00)" })}`);
    expect(shown.text).toMatch(/Overlaps with: 「회의」/);
    expect(shown.original).toBeUndefined();
    // 서버가 표시한 것(more)과 이 화면의 사전에 없는 조각
    expect(confirmNote(note, { ...parts, more: true })).toEqual({ text: shown.text, original: note });
    expect(confirmNote(note, { parts: [parts.parts[0], { key: "say.note.fromNewerServer", params: {} }] })).toEqual({ text: i18n.t("alter:say.note.schoolEvent"), original: note });
    expect(confirmNote(note, { parts: [{ key: "say.note.fromNewerServer" }] })).toEqual({ text: i18n.t("alter:confirm.koreanOnly"), original: note, open: true });
  });

  it("영어 화면: 날짜 값은 그 언어의 날짜로 그리고, 다 옮기지 못하는 값은 서버 글 그대로 둔다", async () => {
    await i18n.changeLanguage("en");
    const timed = confirmValue("12월 24일 (목) 16:00 ~ 17:00", { key: "say.value.timeRange", params: { at: "2026-12-24T07:00:00.000Z", until: "2026-12-24T08:00:00.000Z" } });
    expect(timed).not.toMatch(HANGUL);
    expect(timed).toMatch(/Dec 24/);
    expect(timed).not.toMatch(/AM|PM/);
    const allDay = confirmValue("12월 24일 (목) ~ 12월 25일 (금) 종일", { key: "say.value.allDayRange", params: { day: "2026-12-24", dayTo: "2026-12-25" } });
    expect(allDay).toMatch(/Thu, Dec 24, 2026 – Fri, Dec 25, 2026, all day/);
    expect(confirmValue("(없음)", { key: "say.value.none", params: {} })).toBe("(none)");
    expect(confirmValue("12월 24일, 매주 월", { parts: [{ key: "say.value.allDay", params: { day: "2026-12-24" } }], more: true })).toBe("12월 24일, 매주 월");
  });
});
