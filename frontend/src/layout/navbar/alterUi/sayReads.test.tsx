import i18n from "i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import AskCard from "./AskCard";
import { askAnswerShown, askCardOf, askFactsText, askOptionDesc, askOptionName, askQuestionText } from "./askCard";
import words from "./serverWords.json";
import { sayText } from "./say";
import { messageStepView, stepLineParts, stepLineText, storedStepViews, toolStepView } from "./stepView";

/**
 * 확인 카드 밖의 서버 글(읽기 도구의 결과 한 줄 — 서버 core/sayingReads.js·core/sayLine.js)을 화면 언어로 그린다.
 * 한국어 화면은 서버 글 그대로이고, 영어 화면은 덧붙인 종류(`alter:read.*`)나 대응표로 그린다. 종류가 없는 줄은 원문을 접어 둔다.
 */
// 한글이 섞였는지는 글자 종류로 본다(완성형 범위만 보면 자모를 놓친다).
const HANGUL = /\p{Script=Hangul}/u;
const tool = (summary: string, summaryI18n?: object) => toolStepView({ name: "get_my_students", label: "내 학생", status: "done", summary, ...(summaryI18n ? { summaryI18n } : {}) });

describe("읽기 도구의 결과 한 줄", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("한국어 화면은 종류가 붙어도 서버 글 그대로다", () => {
    const view = tool("학생 3명", { key: "read.students", params: { n: 3 } });
    expect(stepLineText("내 학생: 학생 3명", view)).toBe("내 학생: 학생 3명");
    expect(stepLineParts("내 학생: 학생 3명", view)).toEqual({ text: "내 학생: 학생 3명" });
  });

  test("영어 화면: 종류가 붙은 줄은 영어로, 종류가 없는 줄은 「완료」 줄에 원문을 접어 둔다", async () => {
    await i18n.changeLanguage("en");
    const said = stepLineText("내 학생: 학생 3명", tool("학생 3명", { key: "read.students", params: { n: 3 } }));
    expect(said).toMatch(/Students: 3$/);
    expect(HANGUL.test(said)).toBe(false);
    // 사용자 자료(보드·글 이름)는 그대로 끼운다
    expect(sayText({ key: "read.post", params: { board: "과학", title: "기말 범위" } })).toBe("Post “기말 범위” on the “과학” board");
    const plain = stepLineParts("내 학생: 학교 전체에서 본 학생 4명", tool("학교 전체에서 본 학생 4명"));
    expect(HANGUL.test(plain.text)).toBe(false);
    expect(plain.original).toBe("학교 전체에서 본 학생 4명");
  });

  test("수가 끼는 틀은 …One/…Many 짝이 있으면 수로 고른다(짝이 없으면 그 틀 그대로)", async () => {
    await i18n.changeLanguage("en");
    expect(sayText({ key: "read.guide", params: { query: "board", n: 1 } })).toBe("Searched “board”: 1 guide");
    expect(sayText({ key: "read.guide", params: { query: "board", n: 2 } })).toBe("Searched “board”: 2 guides");
    expect(sayText({ key: "read.libraryHits", params: { n: 1 } })).toBe("School materials: 1");
    await i18n.changeLanguage("ko");
    expect(sayText({ key: "read.guide", params: { query: "보드", n: 1 } })).toBe("‘보드’ 찾음: 안내 1건");
  });

  test("값이 끼지 않는 결과 줄은 대응표로 옮긴다(다시 연 옛 대화의 줄도 같다)", async () => {
    await i18n.changeLanguage("en");
    for (const [line, key] of Object.entries(words.stepSummary)) {
      const shown = stepLineText(`내 할 일: ${line}`, tool(line));
      expect([line, HANGUL.test(shown)]).toEqual([line, false]);
      expect([line, shown.endsWith(i18n.t(`alter:stepLine.summary.${key}` as "alter:stepLine.summary.checked"))]).toEqual([line, true]);
    }
    const stored = storedStepViews([{ text: "내 할 일: 할 일 없음", tool: "get_my_todos", status: "done", summary: "할 일 없음" }]);
    expect(stepLineText("내 할 일: 할 일 없음", stored?.[0].view)).toMatch(/No to-dos$/);
  });
});

/** 서버 tools/lib/saidBoard.js의 missingBoardAsk가 만드는 카드(말한 보드가 없을 때 고르기). */
const boardAsk = {
  id: "a1",
  question: "「나의 보드」를 찾지 못했어요. 어느 보드에 쓸까요?",
  facts: "고를 수 있는 보드는 2곳이에요.",
  i18n: { question: { key: "read.ask.boardMissedWrite", params: { name: "나의 보드" } }, facts: { key: "read.ask.boardCount", params: { n: 2 } } },
  options: [
    { label: "과학", ref: "b1" },
    { label: "새 보드 만들기", description: "「나의 보드」 이름으로 새 보드를 만들어요", i18n: { label: { key: "read.ask.newBoard", params: {} }, description: { key: "read.ask.newBoardDesc", params: { name: "나의 보드" } } } },
  ],
  multiple: false,
  allowText: true,
};

describe("도구(코드)가 만든 질문 카드", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("한국어 화면은 서버 글 그대로다", () => {
    const card = askCardOf(boardAsk)!;
    expect(askQuestionText(card)).toBe(boardAsk.question);
    expect(askFactsText(card)).toBe(boardAsk.facts);
    expect(card.options.map((option) => [askOptionName(card, option), askOptionDesc(option)])).toEqual([["과학", ""], ["새 보드 만들기", "「나의 보드」 이름으로 새 보드를 만들어요"]]);
    expect(askAnswerShown("새 보드 만들기", card)).toBe("새 보드 만들기");
  });

  test("영어 화면: 물음·사실 줄·시스템 보기는 영어로, 사용자 자료(보드 이름)는 그대로 — 누르면 보내는 값은 한국어 그대로다", async () => {
    await i18n.changeLanguage("en");
    const card = askCardOf(boardAsk)!;
    expect(askQuestionText(card)).toBe("Couldn't find “나의 보드”. Which board should I write it on?");
    expect(askFactsText(card)).toBe("Boards you can choose from: 2");
    const onAnswer = jest.fn();
    render(<AskCard card={card} answered={false} onAnswer={onAnswer} />);
    expect(screen.getByText("과학")).toBeInTheDocument();
    expect(screen.getByText("Creates a new board named “나의 보드”")).toBeInTheDocument();
    expect(screen.queryByText("새 보드 만들기")).toBeNull();
    fireEvent.click(screen.getByText("Create a new board"));
    expect(onAnswer).toHaveBeenCalledWith("새 보드 만들기");
    // 누른 값으로 생긴 내 말풍선도 화면 이름으로 보인다(기록은 한국어 그대로). 사용자 자료를 고른 말과 직접 쓴 말은 그대로다.
    expect(askAnswerShown("새 보드 만들기", card)).toBe("Create a new board");
    expect(askAnswerShown("과학", card)).toBe("과학");
    expect(askAnswerShown("새 보드 만들기 — 이름은 실험", card)).toBe("새 보드 만들기 — 이름은 실험");
  });

  test("Alter가 지은 카드(종류 없음)와 모르는 종류는 글 그대로다", async () => {
    await i18n.changeLanguage("en");
    const own = askCardOf({ question: "어느 반인가요?", options: [{ label: "1반", description: "담임 반" }, { label: "2반", i18n: { label: { key: "read.ask.none" } } }] })!;
    expect(askQuestionText(own)).toBe("어느 반인가요?");
    expect(own.options.map((option) => [askOptionName(own, option), askOptionDesc(option)])).toEqual([["1반", "담임 반"], ["2반", ""]]);
  });
});

describe("생각 과정의 단계 줄(think.*)", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });
  const waiting = { key: "think.waiting", params: { labelSay: { key: "think.label.docReview", params: {} }, seconds: 8 } };

  test("한국어 화면은 받은 줄 그대로, 영어 화면은 종류의 글로(이름표도 그 언어로 끼운다)", async () => {
    const text = "문서 점검 중 (대기 중… 8초)";
    expect(stepLineText(text, messageStepView({ i18n: waiting }))).toBe(text);
    expect(sayText(waiting)).toBe(text);
    await i18n.changeLanguage("en");
    expect(stepLineText(text, messageStepView({ i18n: waiting }))).toBe("Reviewing the document (waiting… 8s)");
    expect(sayText({ key: "think.photos", params: { n: 1 } })).toBe("Looking at 1 attached photo...");
    // 도구 id가 값으로 오면 그 언어의 도구 이름을 끼운다
    const redo = sayText({ key: "think.redo", params: { tool: "write_document" } });
    expect(redo).toMatch(/^Redoing: .+…$/);
    expect(HANGUL.test(redo)).toBe(false);
    // 다시 연 대화: 줄 옆에 저장된 종류로 같은 글을 그린다. 종류가 없는 옛 줄은 원문을 접어 둔다.
    const stored = storedStepViews([{ text, i18n: waiting }]);
    expect(stepLineText(text, stored?.[0].view)).toBe("Reviewing the document (waiting… 8s)");
    expect(stepLineParts("국어 평가 초안 작성 중 (대기 중… 8초)", null).original).toBe("국어 평가 초안 작성 중 (대기 중… 8초)");
  });
});
