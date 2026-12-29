import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import AnswerActions from "./AnswerActions";
import {
  answerCardMeta,
  answerLayout,
  answerPlainText,
  answerShape,
  answerTitle,
  copyAnswer,
  filenameFromDisposition,
} from "./answerExport";

const TABLE_ANSWER = "**2학년 1반 점수**\n\n| 이름 | 점수 |\n|---|---:|\n| 김하늘 | 85 |";

describe("답 모양", () => {
  it("짧은 답은 문서·표가 아니다", () => {
    expect(answerShape("네, 내일 3교시예요.")).toEqual({ hasTable: false, isDocument: false });
  });
  it("표가 있는 답은 표이면서 문서다", () => {
    expect(answerShape(TABLE_ANSWER)).toEqual({ hasTable: true, isDocument: true });
    expect(answerShape("<table><tr><td>a</td></tr></table>").hasTable).toBe(true);
  });
  it("세 줄 넘는 목록이나 긴 글은 문서다", () => {
    expect(answerShape("- 하나\n- 둘\n- 셋").isDocument).toBe(true);
    expect(answerShape("가".repeat(300)).isDocument).toBe(true);
    expect(answerShape("| 표처럼 | 보이는 줄 |").hasTable).toBe(false);
  });
});

describe("파일 제목", () => {
  it("첫 제목, 없으면 첫 줄의 꾸밈 없는 글", () => {
    expect(answerTitle("## 평가 요약\n\n본문")).toBe("평가 요약");
    expect(answerTitle(TABLE_ANSWER)).toBe("2학년 1반 점수");
    expect(answerTitle("- [링크](https://a.b) 안내")).toBe("링크 안내");
    expect(answerTitle("")).toBe("");
  });
  it("Content-Disposition의 UTF-8 이름을 먼저 읽는다", () => {
    expect(filenameFromDisposition(`attachment; filename="___.docx"; filename*=UTF-8''%EC%95%88%EB%82%B4.docx`)).toBe("안내.docx");
    expect(filenameFromDisposition('attachment; filename="a.xlsx"')).toBe("a.xlsx");
    expect(filenameFromDisposition(null)).toBe("");
  });
});

describe("복사", () => {
  const original = navigator.clipboard;
  afterEach(() => {
    Object.defineProperty(navigator, "clipboard", { value: original, configurable: true });
  });

  it("서식을 넣지 못하면 글만이라도 넣는다", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const root = document.createElement("div");
    root.innerHTML = "<p><strong>안내</strong> 본문</p>";
    await expect(copyAnswer(root, "**안내** 본문")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).not.toContain("**");
  });

  it("빈 답은 복사하지 않는다", async () => {
    await expect(copyAnswer(null, "  ")).resolves.toBe(false);
  });
});

describe("답 아래 동작 줄", () => {
  it("짧은 답에는 복사만, 표 답에는 Word·엑셀·PDF도 둔다", () => {
    const ref = createRef<HTMLDivElement>();
    const { rerender } = render(<AnswerActions content="네, 내일이에요." bodyRef={ref} />);
    expect(screen.getByRole("button", { name: /복사/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Word/ })).toBeNull();
    rerender(<AnswerActions content={TABLE_ANSWER} bodyRef={ref} />);
    expect(screen.getByRole("button", { name: /Word/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /엑셀/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /PDF/ })).toBeTruthy();
    rerender(<AnswerActions content={TABLE_ANSWER} bodyRef={ref} copyOnly />);
    expect(screen.queryByRole("button", { name: /엑셀/ })).toBeNull();
  });

  it("누르면 복사했다고 바뀐다", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const ref = createRef<HTMLDivElement>();
    render(<AnswerActions content="네, 내일이에요." bodyRef={ref} />);
    fireEvent.click(screen.getByRole("button", { name: /복사/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /복사했어요/ })).toBeTruthy());
  });

  it("파일을 못 만들면 까닭을 보인다", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: false, json: async () => ({ message: "답이 너무 길어 파일로 바꾸지 못했어요." }) });
    const saved = global.fetch;
    global.fetch = fetchMock as unknown as typeof fetch;
    const ref = createRef<HTMLDivElement>();
    render(<AnswerActions content={TABLE_ANSWER} bodyRef={ref} />);
    fireEvent.click(screen.getByRole("button", { name: /엑셀/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("답이 너무 길어");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ content: TABLE_ANSWER, format: "xlsx" });
    global.fetch = saved;
  });
});

describe("말풍선에 그릴지, 카드로 접을지", () => {
  it("짧은 답과 표 하나는 그대로 그린다", () => {
    expect(answerLayout("네, 내일 3교시예요.").mode).toBe("inline");
    expect(answerLayout(TABLE_ANSWER).mode).toBe("inline");
  });
  it("표가 둘이어도 짧으면 그대로 보인다(부탁받은 채점표가 카드에 숨지 않게)", () => {
    const rows = ["장예린", "하은서", "임도현", "안서준", "송지우", "홍시우"].map((name) => `| ${name} | 80 | 18 | 상 | 기준과 근거를 두 가지 모두 바르게 썼습니다 |`).join("\n");
    const table = `| 이름 | 객관식 | 서술형 | 등급 | 까닭 |\n|---|---:|---:|---|---|\n${rows}`;
    expect(answerLayout(`**채점 결과 (6명)**\n\n${table}\n\n${table}`).mode).toBe("inline");
  });
  it("제목 줄이 붙고 칸 글이 길어도 부탁받은 채점표는 그대로 보인다", () => {
    const rows = (n: number) => Array.from({ length: n }, (_, i) => `| ${i + 1} | 학생${i} | 25 | 25 | 0 | 18 | 68 | 정답 근거를 바르게 들었으나 두 번째 조건의 까닭이 빠졌습니다 |`).join("\n");
    const table = (n: number) => `| 순위 | 학생 | 1번 | 2번 | 3번 | 4번 | 합계 | 까닭 |\n|---|---|---:|---:|---:|---:|---:|---|\n${rows(n)}`;
    expect(answerLayout(`## 채점 결과\n\n${table(7)}\n\n${table(7)}\n\n4번은 초안입니다.`).mode).toBe("inline");
    expect(answerLayout(`## 채점 결과\n\n${table(45)}`).mode).toBe("card");
  });
  it("표가 둘이고 길면 카드로 접고 첫 문단을 남긴다", () => {
    const layout = answerLayout(`두 반 점수를 정리했어요. 아래를 보세요.\n\n${TABLE_ANSWER}\n\n${TABLE_ANSWER}\n\n${"반마다 고르게 올랐어요. ".repeat(80)}`);
    expect(layout.mode).toBe("card");
    expect(layout.lead).toBe("두 반 점수를 정리했어요. 아래를 보세요.");
    expect(layout.title).toBe("답 전체");
    expect(layout.tableCount).toBe(2);
    expect(answerCardMeta(layout)).toBe("문서 · 표 2개");
  });
  it("제목 있는 긴 글은 카드, 제목이 첫 줄이면 요약 문단이 없다", () => {
    const long = `## 학기 평가 안내\n\n${"평가 기준을 설명합니다. ".repeat(60)}`;
    const layout = answerLayout(long);
    expect(layout.mode).toBe("card");
    expect(layout.lead).toBe("");
    expect(layout.title).toBe("학기 평가 안내");
    expect(answerCardMeta(layout)).toBe("문서");
  });
  it("HTML 문서는 늘 카드", () => {
    expect(answerLayout("<h1>안내</h1>", true).mode).toBe("card");
  });
});

describe("그리지 않은 답의 복사 글", () => {
  it("기호를 걷고 표 칸은 탭, 목록은 점으로", () => {
    const text = answerPlainText(`## 제목\n\n- **하나**\n- 둘\n\n${TABLE_ANSWER}`);
    expect(text).toContain("제목");
    expect(text).toContain("• 하나");
    expect(text).toContain("이름\t점수");
    expect(text).toContain("김하늘\t85");
    expect(text).not.toContain("|");
    expect(text).not.toContain("**");
    expect(text).not.toContain("---");
  });
  it("rendered:false면 화면 글 대신 답 글로 복사한다", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    const saved = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await expect(copyAnswer(null, TABLE_ANSWER, { rendered: false })).resolves.toBe(true);
    expect(writeText.mock.calls[0][0]).toContain("김하늘\t85");
    Object.defineProperty(navigator, "clipboard", { value: saved, configurable: true });
  });
});
