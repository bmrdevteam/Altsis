import i18n from "i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import AskCard from "./AskCard";
import { AI_TASK_NAME, PLAN_GO_LABEL, planGoName } from "./aiTask";
import { askAnswerShown, askCardOf, askHistoryLine, askOptionName, askQuestionText, type TAlterAskCard } from "./askCard";
import { confirmLabel, confirmSummary, confirmValue, runButtonName } from "./confirmLabels";
import GuideLinkChips from "./GuideLinkChips";
import { buildHistoryForSkill } from "./historyForSkill";
import { shownContent } from "./localNotice";
import { guideLinkName, normalizeClientGuideLinks } from "./normalizeGuideLinks";
import { outcomeLineText } from "./OutcomeLine";
import { stepLineText, storedStepViews } from "./stepView";

/**
 * #2728 — 영어 화면의 Alter 계획 카드·모드 바꾸기 물음·저장 안내에 한국어가 남던 여섯 가지.
 * 한 가지마다: 한국어 화면은 글자 그대로, 영어 화면에는 시스템이 만든 한글이 없고,
 * 서버로 보내는 값과 Alter에 가는 기록은 화면 언어와 상관없이 한국어 그대로다.
 */
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.fn() }));

const HANGUL = /[가-힣]/;
const en = () => i18n.changeLanguage("en");

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

// 서버 agent/agentPlan.js planCardResult가 보내는 모양(단계 글·줄 값은 Alter가 지은 글이다)
const planCard = askCardOf({
  id: "plan-1766500000000",
  question: "이렇게 할까요?\n1. Create the board\n2. Post the notice",
  options: [{ label: "진행", ref: "eyJ0IjpbIm1hbmFnZV9ib2FyZCJdfQ" }],
  multiple: false,
  allowText: false,
  aiTask: "document",
  plan: { task: "Create a board and post", place: "Staff room board" },
}) as TAlterAskCard;
// 서버 routes/alterTurnSkill.js handoffAsk가 보내는 모양(스킬 칩 보기 + 「에이전트로」)
const handoffCard = askCardOf({
  id: "handoff-1766500000000",
  question: "에이전트로 이어서 할까요?",
  options: [{ label: "응답", skill: "form-response-draft" }, { label: "에이전트로" }],
  multiple: false,
  allowText: false,
}) as TAlterAskCard;
// Alter(모델)가 ask_user로 지은 카드: 보기 글이 같아도 Alter의 글이라 바꾸지 않는다
const modelCard = askCardOf({ id: "ask-1", question: "이렇게 할까요?", options: [{ label: "진행" }, { label: "취소" }] }) as TAlterAskCard;

describe("1) 계획 카드", () => {
  it("한국어 화면: 단추·낭독기 이름·내 말풍선이 서버 글 그대로다", () => {
    const onAnswer = jest.fn();
    render(<AskCard card={planCard} answered={false} onAnswer={onAnswer} />);
    expect(screen.getByRole("group").getAttribute("aria-label")).toBe(planCard.question);
    fireEvent.click(screen.getByRole("button", { name: "진행" }));
    expect(onAnswer).toHaveBeenCalledWith("진행");
    expect(askAnswerShown("진행", planCard)).toBe("진행");
    expect(planGoName()).toBe(PLAN_GO_LABEL);
  });

  it("영어 화면: 단추와 낭독기 이름은 영어, 누르면 보내는 값은 「진행」 그대로다", async () => {
    await en();
    const onAnswer = jest.fn();
    render(<AskCard card={planCard} answered={false} onAnswer={onAnswer} />);
    // 물음만 화면 언어로, 뒤의 단계 글은 Alter가 지은 글 그대로
    expect(screen.getByRole("group").getAttribute("aria-label")).toBe("Go ahead with this plan?\n1. Create the board\n2. Post the notice");
    expect(screen.queryByText("진행")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go ahead" }));
    expect(onAnswer).toHaveBeenCalledWith("진행");
    expect(document.body.textContent).not.toMatch(HANGUL);
    expect(planGoName()).toBe("Go ahead");
  });

  it("영어 화면: 누른 뒤의 내 말풍선은 영어로 보이고, 직접 쓴 말과 Alter가 지은 카드의 보기는 그대로다", async () => {
    await en();
    expect(askAnswerShown("진행", planCard)).toBe("Go ahead");
    expect(askAnswerShown(AI_TASK_NAME, planCard)).toBe(i18n.t("alter:aiTask.name"));
    expect(askAnswerShown("진행해 주세요", planCard)).toBe("진행해 주세요");
    expect(askAnswerShown("진행", modelCard)).toBe("진행");
    expect(askAnswerShown("진행", null)).toBe("진행");
    expect(askOptionName(modelCard, modelCard.options[0])).toBe("진행");
    expect(askQuestionText(modelCard)).toBe("이렇게 할까요?");
  });

  it("저장·기록은 화면 언어와 상관없이 한국어 그대로다(다음 요청을 읽는 표시)", async () => {
    const messages = [
      { id: "u1", role: "user" as const, content: "보드 만들고 공지 올려 줘", skill: "agent" },
      { id: "a1", role: "assistant" as const, content: planCard.question, skill: "agent", ask: planCard },
      { id: "u2", role: "user" as const, content: "진행", skill: "agent" },
    ];
    const before = buildHistoryForSkill(messages, "agent");
    const line = askHistoryLine(planCard);
    await en();
    expect(buildHistoryForSkill(messages, "agent")).toEqual(before);
    expect(askHistoryLine(planCard)).toBe(line);
    expect(line).toBe("[보인 보기] 진행(ref eyJ0IjpbIm1hbmFnZV9ib2FyZCJdfQ)");
    expect(JSON.stringify(before)).toContain("이렇게 할까요?");
    expect(JSON.stringify(before)).not.toContain("Go ahead");
  });
});

describe("2) 챗봇 모드의 「에이전트로」 넘김 카드", () => {
  const message = { content: handoffCard.question, ask: handoffCard };

  it("한국어 화면은 물음·단추·말풍선이 서버 글 그대로다", () => {
    const onAnswer = jest.fn();
    render(<AskCard card={handoffCard} answered={false} onAnswer={onAnswer} onSkill={jest.fn()} />);
    expect(shownContent(message)).toBe("에이전트로 이어서 할까요?");
    expect(screen.getByRole("group").getAttribute("aria-label")).toBe("에이전트로 이어서 할까요?");
    expect(screen.getByRole("button", { name: "응답" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "에이전트로" }));
    expect(onAnswer).toHaveBeenCalledWith("에이전트로");
    expect(askAnswerShown("에이전트로", handoffCard)).toBe("에이전트로");
  });

  it("영어 화면은 물음·단추·말풍선이 영어이고, 보내는 값은 「에이전트로」 그대로다", async () => {
    await en();
    const onAnswer = jest.fn();
    const onSkill = jest.fn();
    render(<AskCard card={handoffCard} answered={false} onAnswer={onAnswer} onSkill={onSkill} />);
    expect(shownContent(message)).toBe("Continue in Agent mode?");
    expect(screen.getByRole("group").getAttribute("aria-label")).toBe("Continue in Agent mode?");
    expect(document.body.textContent).not.toMatch(HANGUL);
    fireEvent.click(screen.getByRole("button", { name: "Use Agent" }));
    expect(onAnswer).toHaveBeenCalledWith("에이전트로");
    // 스킬 칩 보기는 그 스킬의 화면 이름으로 보이고, 누르면 스킬 id를 넘긴다
    fireEvent.click(screen.getByRole("button", { name: i18n.t("alter:skill.form-response-draft") }));
    expect(onSkill).toHaveBeenCalledWith("form-response-draft");
    expect(askAnswerShown("에이전트로", handoffCard)).toBe("Use Agent");
    expect(askHistoryLine(handoffCard)).toBe("[보인 보기] 응답 / 에이전트로");
  });
});

describe("3) 카드 위 안내가 실제 단추와 같은 이름을 쓴다", () => {
  const card = { id: "c1", skillId: "create_calendar_event", title: "일정 추가" };
  const outcome = { state: "pending" as const, card: "일정 추가 — 12월 25일 10:00 회의를 개인 일정으로 추가합니다." };
  const setting = { state: "pending" as const, card: "설정 바꾸기 — 교사 보드 만들기를 끕니다. 지금은 켜져 있습니다. 끄면 학교 관리자만 보드를 만들 수 있습니다." };

  it("한국어 화면은 전과 같은 글자다", () => {
    expect(runButtonName(card)).toBe("일정 추가 진행");
    expect(runButtonName({ title: "" })).toBe("스킬 진행");
    expect(outcomeLineText(outcome, true, runButtonName(card))).toBe(`아직 저장하지 않았어요. 「${outcome.card} 진행」을 누르면 반영돼요.`);
    expect(outcomeLineText({ state: "pending" }, true, runButtonName(card))).toBe("아직 저장하지 않았어요. 카드를 누르면 반영돼요.");
  });

  it("영어 화면은 화면의 단추 이름을 그대로 말하고, 서버의 한국어 카드 글(제목·설명)을 끼우지 않는다", async () => {
    await en();
    const button = runButtonName(card);
    expect(button).toBe(`Run ${i18n.t("owner:audit.tool.create_calendar_event")}`);
    expect(outcomeLineText(outcome, true, button)).toBe(`Not saved yet. Press “${button}” to apply it.`);
    expect(outcomeLineText(setting, true, runButtonName({ skillId: "change_setting", title: "설정 바꾸기" }))).not.toMatch(HANGUL);
    expect(outcomeLineText(outcome, false, button)).toBe("");
    expect(outcomeLineText({ state: "unsaved" }, false, "")).not.toMatch(HANGUL);
  });
});

describe("4) 보드·활동 만들기 카드의 값과 저장 뒤 바로가기", () => {
  // 서버 tools/lib/boardSettings.js createCard·activitySpec.js activityCardTable이 싣는 칸
  const period = { key: "say.value.periodClose", params: { stateSay: "say.word.privateDraft", to: "2026-12-30T09:00:00.000Z" } };
  const question = { key: "say.value.questionOptions", params: { typeSay: "say.word.qtype.radio", needSay: "say.word.required", label: "주인공은?", options: "철수 / 영희" } };
  const link = { kind: "page" as const, title: "「학급 소식」 열기", path: "/boards/b1", i18n: { key: "say.link.open", params: { name: "학급 소식" } } };

  it("한국어 화면은 서버 글 그대로다", () => {
    expect(confirmValue("이번 학기만", { key: "say.value.thisSeasonOnly", params: {} })).toBe("이번 학기만");
    expect(confirmValue("[객관식·필수] 주인공은? · 보기: 철수 / 영희", question)).toBe("[객관식·필수] 주인공은? · 보기: 철수 / 영희");
    expect(confirmLabel("문항 1", { skillId: "create_activity" }, undefined, { key: "say.label.questionN", params: { n: 1 } })).toBe("문항 1");
    expect(guideLinkName(link)).toBe("「학급 소식」 열기");
  });

  it("영어 화면: 시스템 값은 영어로, 사용자 글(이름·문항·보기)은 값으로 그대로 끼운다", async () => {
    await en();
    expect(confirmValue("이번 학기만", { key: "say.value.thisSeasonOnly", params: {} })).toBe("This season only");
    expect(confirmValue("글 목록", { key: "say.word.view.blog", params: {} })).toBe("Post list");
    expect(confirmValue("끔", { key: "say.word.off", params: {} })).toBe("Off");
    expect(confirmValue("퀴즈", { key: "say.word.kind.quiz", params: {} })).toBe("Quiz");
    expect(confirmValue("구성원을 넣기 전까지 나와 학교 관리자(비공개)", { key: "say.value.boardPrivate", params: {} })).not.toMatch(HANGUL);
    expect(confirmValue("비공개 초안 · 시작 지정 안 함 · 마감 12월 30일 (수) 18:00", period)).toMatch(/^Private draft · no opening time · closes .*2026/);
    expect(confirmValue("비공개 초안 · 시작 지정 안 함 · 마감 12월 30일 (수) 18:00", period)).not.toMatch(HANGUL);
    expect(confirmValue("[객관식·필수] 주인공은? · 보기: 철수 / 영희", question)).toBe("[Multiple choice · required] 주인공은? · Options: 철수 / 영희");
    expect(confirmValue("[서술형] 느낀 점", { key: "say.value.question", params: { typeSay: "say.word.qtype.textarea", need: "", label: "느낀 점" } })).toBe("[Long answer] 느낀 점");
    expect(confirmLabel("문항 1", { skillId: "create_activity" }, undefined, { key: "say.label.questionN", params: { n: 1 } })).toBe("Question 1");
    // 사용자 글(보드 이름·설명)에는 종류가 없다 — 그대로 보인다
    expect(confirmValue("학급 소식", undefined)).toBe("학급 소식");
    // 이 화면의 사전에 없는 낱말이면 옮기지 못한 글이다(서버 글 그대로)
    expect(confirmValue("[새 유형] 문항", { key: "say.value.question", params: { typeSay: "say.word.qtype.unknown", need: "", label: "문항" } })).toBe("[새 유형] 문항");
  });

  it("영어 화면: 바로가기 칩은 「Open “이름”」으로 보이고 주소·저장 글은 그대로다", async () => {
    await en();
    expect(guideLinkName(link)).toBe("Open “학급 소식”");
    expect(guideLinkName({ title: "학교 관리 「학기」 탭", i18n: { key: "say.link.seasonsTab", params: {} } })).toBe("School admin “Seasons” tab");
    // 종류가 없는 이름(문서·양식 제목)은 그대로
    expect(guideLinkName({ title: "가정통신문 양식" })).toBe("가정통신문 양식");
    expect(normalizeClientGuideLinks([link])).toEqual([link]);
    render(<GuideLinkChips links={[link]} />);
    expect(screen.getByRole("button", { name: "Open “학급 소식”" })).toBeTruthy();
  });
});

describe("5) 다시 연 대화의 생각 과정에 도구 속 이름이 보이지 않는다", () => {
  const stored = storedStepViews([
    { text: "업무 도구 열기 완료", tool: "open_work", status: "done" },
    { text: "새도구 완료", tool: "brand_new_tool", status: "done" },
    { text: "새도구 실패", tool: "brand_new_tool", status: "error" },
  ])!;

  it("한국어 화면은 저장된 줄 그대로다", () => {
    expect(stored.map((row) => stepLineText(row.text, row.view))).toEqual(["업무 도구 열기 완료", "새도구 완료", "새도구 실패"]);
  });

  it("영어 화면: open_work는 사전의 이름으로, 사전에 없는 id는 일반 이름으로 그린다", async () => {
    await en();
    const lines = stored.map((row) => stepLineText(row.text, row.view));
    expect(lines).toEqual(["Open work tools: done", "Tool: done", "Tool: failed"]);
    expect(lines.join(" ")).not.toMatch(/open_work|brand_new_tool/);
    // 서버가 한국어 이름표만 준 도구(사전에 없는 id)도 한국어 이름표 대신 일반 이름
    expect(stepLineText("새도구 조회 중…", { tool: "brand_new_tool", label: "새도구", status: "running" })).toBe("Tool: working…");
  });
});

describe("6) 계획 카드의 줄 값은 서버가 줄임표를 붙여 보낸 그대로 보인다", () => {
  it("화면은 줄임표가 붙은 값을 더 자르지 않는다", () => {
    const place = "Staff room board · document for the…";
    const card = askCardOf({ id: "plan-1", question: "이렇게 할까요?\n1. a", options: [{ label: "진행", ref: "abcdefgh" }], plan: { task: "t", place } }) as TAlterAskCard;
    expect(card.plan?.place).toBe(place);
    render(<AskCard card={card} answered={false} onAnswer={jest.fn()} />);
    expect(screen.getByText(place)).toBeTruthy();
  });
});

describe("확인 카드 요약의 조각 목록(활동·응답·결재)", () => {
  const copy = "「1학년 국어」 보드의 「독서 퀴즈」를 「독서 퀴즈 (복사)」로 복제합니다. 문항·채점 방식·설정은 그대로이고 응답은 옮기지 않습니다. 복사본은 비공개로 만들어집니다.";
  const copySay = { parts: [{ key: "say.summary.activityCopy", params: { board: "1학년 국어", title: "독서 퀴즈", copy: "독서 퀴즈 (복사)" } }, { key: "say.note.activityCopyKeeps", params: {} }, { key: "say.note.copyPrivate", params: {} }] };
  const approve = "결재 3건을 승인합니다: 「현장체험 신청서」 담임 단계 홍길동01, 홍길동02 외 1명. 제출한 사람에게 결과 알림이 갑니다.";
  const approveSay = { parts: [{ key: "say.summary.approvalsApprove", params: { n: 3, list: "“현장체험 신청서” (담임) 홍길동01, 홍길동02 +1" } }, { key: "say.note.approvalNotifyResult", params: {} }] };
  const edit = { parts: [{ key: "say.summary.activityEdit", params: { board: "보드", title: "활동" } }], more: true };

  it("한국어 화면은 서버 글 그대로이고 원문 펼치기가 없다", () => {
    expect(confirmSummary(copy, copySay)).toEqual({ text: copy });
    expect(confirmSummary(approve, approveSay)).toEqual({ text: approve });
  });

  it("영어 화면: 조각이 다 옮겨지면 영어로만(이름은 값 그대로), 옮기지 못한 조각이 있으면 원문을 펼쳐 볼 수 있다", async () => {
    await en();
    expect(confirmSummary(copy, copySay)).toEqual({ text: "Copy “독서 퀴즈” on the “1학년 국어” board as “독서 퀴즈 (복사)”. Questions, grading and settings are kept; responses are not copied. The copy is created as private." });
    expect(confirmSummary(approve, approveSay)).toEqual({ text: "Approve 3 approval request(s): “현장체험 신청서” (담임) 홍길동01, 홍길동02 +1. The submitter is notified of the result." });
    const shown = confirmSummary("「보드」 보드의 「활동」을 고칩니다: 1번 「첫째」 보기를 바꿈.", edit);
    expect(shown).toEqual({ text: "Edit “활동” on the “보드” board:", original: "「보드」 보드의 「활동」을 고칩니다: 1번 「첫째」 보기를 바꿈." });
  });
});
