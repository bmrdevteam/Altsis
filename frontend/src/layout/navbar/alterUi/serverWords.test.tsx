import i18n from "i18n";
import { render, screen } from "@testing-library/react";
import AskCard from "./AskCard";
import { askCardOf, askFactsText, askQuestionText, DECIDE_FOR_ME_LABEL, DECIDE_FOR_ME_TEXT } from "./askCard";
import ConfirmationDetails from "./ConfirmationDetails";
import { confirmLabel, confirmNote, confirmSummary, confirmTitle, confirmValue } from "./confirmLabels";
import { confirmationBusyLine } from "./confirmationCard";
import { buildHistoryForSkill } from "./historyForSkill";
import { shownContent } from "./localNotice";
import words from "./serverWords.json";
import { plainSetupWord, setupLineText, setupOptionValue } from "./setupWords";
import { friendlyAlterError, takeSseEvents } from "./sse";
import { stepLineText, storedStepViews, toolStepView } from "./stepView";
import ThinkingLine, { foldStep, keptSteps, shownSteps, storedThinking, type TThinkingStep } from "./ThinkingLine";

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
    expect(confirmNote(said.details[0].note)).toBe(said.details[0].note);
    expect(confirmSummary(said.summary)).toBe(said.summary);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    render(<ConfirmationDetails details={said.details} card={said} />);
    expect(screen.getByText("같은 시간에 다른 일정이 있습니다.")).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "리마인더 2" })).toBeInTheDocument();
  });

  it("영어 화면은 덧붙인 칸으로 그리고, 옮길 글이 없는 시스템 글은 보이지 않는다", async () => {
    await i18n.changeLanguage("en");
    render(<ConfirmationDetails details={said.details} card={said} />);
    expect(screen.getByRole("rowheader", { name: "Reminder 2" })).toBeInTheDocument();
    expect(screen.getByText("School event")).toBeInTheDocument();
    // 종류가 없는 값은 글자가 같아도 사용자 글이다
    expect(screen.getByText("학교 일정")).toBeInTheDocument();
    expect(screen.getByText("회의 · 3시")).toBeInTheDocument();
    // 주석(시스템 문장)은 숨기고, 요약은 일반 문구로
    expect(screen.queryByText("같은 시간에 다른 일정이 있습니다.")).not.toBeInTheDocument();
    expect(confirmSummary(said.summary)).toBe(i18n.t("alter:confirm.genericSummary"));
    expect(confirmSummary("")).toBe("");
    expect(confirmSummary("Saved in English.")).toBe("Saved in English.");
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
      ["1. Added the personal event “회의”.", `2. ${i18n.t("owner:audit.tool.write_post")}: couldn't save.`, `3. ${i18n.t("owner:audit.tool.manage_form")}: saved.`].join("\n")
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
    expect(stepLineText("도구 형식: 형식을 다시 확인하는 중", { tool: "_parse", label: "도구 형식", status: "error", summary: "형식을 다시 확인하는 중" })).toBe("Tool format: rechecking the format");
    // 사전에 없는 도구는 서버 이름표 그대로
    expect(stepLineText("새 도구 완료", { tool: "brand_new_tool", label: "새 도구", status: "done" })).toBe("새 도구: done");
    for (const name of Object.keys(words.stepMessage)) expect(stepLineText(name)).not.toMatch(HANGUL);
    // 옛 대화의 저장본(글뿐): 옮길 글이 없는 한국어 줄은 보이지 않는다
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
    expect(await screen.findByText("내 수업: 수업 3개")).toBeInTheDocument();
    unmount();
    await i18n.changeLanguage("en");
    const again = render(<ThinkingLine steps={lines} views={views} />);
    screen.getByRole("button").click();
    expect(await screen.findByText(`${i18n.t("owner:audit.tool.get_my_courses")}: Courses: 3`)).toBeInTheDocument();
    expect(screen.getByText("Review · 2 fixed")).toBeInTheDocument();
    again.unmount();
    // 옛 대화(화면용 정보 없음): 「생각 과정 3단계」 한 줄만 보이고 한국어 줄은 펼쳐지지 않는다
    render(<ThinkingLine steps={lines} />);
    expect(screen.getByRole("button")).toBeDisabled();
    expect(screen.getByRole("button")).toHaveTextContent(i18n.t("alter:steps.thinkingMany", { n: 3 }));
    expect(document.body.textContent).not.toMatch(HANGUL);
  });

  it("ThinkingLine은 화면용 정보가 있으면 그것으로, 없으면 저장된 줄로 그린다", async () => {
    await i18n.changeLanguage("en");
    const items = fold(stream().slice(0, 2));
    const { unmount } = render(<ThinkingLine steps={shownSteps(items)} views={items} live />);
    expect(screen.getByText(`${i18n.t("owner:audit.tool.get_my_courses")}: working…`)).toBeInTheDocument();
    unmount();
    // 화면용 정보가 없는 한국어 줄은 일반 문구로 보인다
    render(<ThinkingLine steps={shownSteps(items)} live />);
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

  it("한국어 화면은 서버와 같은 글자, 영어 화면은 영어로 보이고 보내는 말은 그대로다", async () => {
    const onAnswer = jest.fn();
    const { unmount } = render(<AskCard card={ask} answered={false} onAnswer={onAnswer} />);
    expect(screen.getByRole("button", { name: DECIDE_FOR_ME_LABEL })).toBeInTheDocument();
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
