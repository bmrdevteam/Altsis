/**
 * 응답 작성의 단추 줄: 단추가 켜지고 꺼져도 자리가 바뀌지 않는다(#2651).
 * 초안을 지우면 같은 자리에 「제출」이 와서, 빠르게 두 번 누르면 빈 응답이 제출됐다.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import AltFormRenderer from "./AltFormRenderer";

const mockSubmit = jest.fn();
const mockSaveDraft = jest.fn();
let mockForm: any;
let mockRows: any[];
let mockDesignStyle: string;

jest.mock("contexts/authContext", () => {
  const auth = {
    currentUser: {
      _id: "u1",
      userId: "u1",
      userName: "교사",
      academyId: "a",
      auth: "member",
    },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "teacher" },
  };
  return { useAuth: () => auth };
});
jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: mockDesignStyle }),
}));
jest.mock("hooks/useRegisterAlterSnapshot", () => ({
  __esModule: true,
  default: () => undefined,
}));
jest.mock("hooks/useRegisterAlterFormResponse", () => ({
  __esModule: true,
  default: () => undefined,
}));
jest.mock("components/markdown", () => ({
  DocumentView: () => null,
  MarkdownEditor: () => null,
  MarkdownWysiwygView: () => null,
}));
jest.mock("./FormAiChatField", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("hooks/useAPIv2", () => {
  const api = {
    AltFormAPI: { RAltForm: () => Promise.resolve({ form: mockForm }) },
    AltSheetRowAPI: {
      RAltSheetRowMy: () => Promise.resolve({ rows: mockRows }),
      CAltSheetRow: (p: any) => mockSubmit(p),
      CAltSheetRowDraft: (p: any) => mockSaveDraft(p),
      DAltSheetRow: () => Promise.resolve({}),
    },
    ChatAPI: {},
    FileAPI: {},
    PostAPI: {},
  };
  return { __esModule: true, default: () => api, ALERT_ERROR: jest.fn() };
});

const board: any = {
  _id: "b",
  school: "s",
  creator: "u1",
  members: { groups: {}, users: [] },
  writers: { groups: {}, users: [] },
};
const form = (settings = {}): any => ({
  _id: "f1",
  title: "독서 기록",
  creator: "u1",
  fields: [
    { _id: "q1", label: "감상", type: "text", permission: "respondent" },
  ],
  settings: { allowResubmit: true, ...settings },
});
const row = (over = {}): any => ({
  _id: "r1",
  form: "f1",
  data: { q1: "저장본" },
  _updatedAt: "2026-12-23T00:00:00.000Z",
  ...over,
});

const open = async (props = {}) => {
  const router = createMemoryRouter([
    {
      path: "/",
      element: (
        <AltFormRenderer
          board={board}
          formId="f1"
          onBack={jest.fn()}
          {...props}
        />
      ),
    },
  ]);
  render(<RouterProvider router={router} />);
  await screen.findByRole("textbox");
};
const write = (value: string) =>
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
/** 기본 디자인의 넓은 화면 단추 줄과 좁은 화면의 안내 카드 단추 줄, 새 디자인의 머리 줄 */
const bars = { rail: ".formActionRail", banner: ".reviewBannerActions", head: ".head .formActionRail" };
const buttons = (bar: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(`${bar} button`));
const words = (bar: string) =>
  buttons(bar).map(
    (b) => b.querySelector(".railActionLabel")?.textContent ?? b.textContent,
  );
/** 화면 같은 자리(순번)를 한 번 더 누른다. */
const clickAt = async (bar: string, at: number) => {
  await act(async () => {
    buttons(bar)[at]?.click();
  });
};

beforeEach(() => {
  localStorage.clear();
  mockForm = form();
  mockRows = [];
  mockDesignStyle = "basic";
  mockSubmit.mockReset().mockResolvedValue({ row: row({ isDraft: false }) });
  mockSaveDraft.mockReset().mockResolvedValue({ row: row({ isDraft: true }) });
  jest.spyOn(window, "alert").mockImplementation(() => {});
  jest.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());

describe.each(Object.entries(bars))("%s", (name, bar) => {
  beforeEach(() => {
    mockDesignStyle = name === "head" ? "modern" : "basic";
  });

  test("「지우기 확인」 자리를 빠르게 더 눌러도 제출되지 않는다", async () => {
    await open();
    write("쓰던 글");
    const at = words(bar).indexOf("새로 작성");
    const fromEnd = words(bar).length - at; // 오른쪽에 붙는 줄은 뒤에서 센 자리가 같은 자리다
    await clickAt(bar, at);
    expect(words(bar)[at]).toBe("지우기 확인");
    await clickAt(bar, at);
    expect(screen.getByRole("textbox")).toHaveValue("");
    await clickAt(bar, at);
    await clickAt(bar, words(bar).length - fromEnd);
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(words(bar)[at]).toBe("새로 작성");
  });

  test("쓰기 시작하고 임시 저장해도 단추 수와 「제출」 자리가 같다", async () => {
    await open();
    const before = words(bar);
    write("쓰던 글");
    expect(words(bar)).toEqual(before);
    const at = before.indexOf("임시 저장");
    await clickAt(bar, at);
    expect(mockSaveDraft).toHaveBeenCalledTimes(1);
    const after = words(bar);
    expect(after[at]).toBe("임시 저장");
    expect(buttons(bar)[at]).toBeDisabled();
    expect(after.length).toBe(before.length);
    expect(after.indexOf("제출")).toBe(before.indexOf("제출"));
    await clickAt(bar, at);
    expect(window.confirm).not.toHaveBeenCalled();
  });

  test("한 번만 내는 활동을 내면 「제출」 자리에 「삭제」가 오지 않는다", async () => {
    await open();
    write("쓰던 글");
    const fromEnd = words(bar).length - words(bar).indexOf("제출");
    await clickAt(bar, words(bar).indexOf("제출"));
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    const after = words(bar);
    expect(after).toContain("삭제");
    expect(after[after.length - fromEnd]).toBe("제출");
    expect(buttons(bar)[after.length - fromEnd]).toBeDisabled();
  });
});

describe("새 디자인: 단추는 화면 위에 붙는 머리 줄 한 곳에만 있다", () => {
  const submits = () => screen.getAllByRole("button", { name: /제출/ });
  const before = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  beforeEach(() => {
    mockDesignStyle = "modern";
  });

  test("뒤로·임시 저장·제출이 첫 문항보다 위에 있고, 저장 상태 글은 문항 위에 남는다", async () => {
    await open();
    write("쓰던 글");
    expect(submits()).toHaveLength(1);
    const bar = submits()[0].closest(".head") as HTMLElement;
    expect(bar.parentElement).toHaveClass("rendererContainer"); // 화면 전체를 구르는 동안 붙어 있으려면 가장 바깥에 있어야 한다
    expect(bar).toContainElement(screen.getByRole("button", { name: "활동 목록으로" }));
    expect(before(bar, screen.getByRole("textbox"))).toBe(true);
    expect(await screen.findByText(/이 브라우저에 저장됨/)).toBeInTheDocument();
  });

  test("낸 응답을 고치는 동안의 취소·제출도 머리 줄에만 있다", async () => {
    mockRows = [row({ isDraft: false })];
    await open({ initialViewMode: "review" });
    await clickAt(bars.head, words(bars.head).indexOf("수정"));
    expect(words(bars.head)).toEqual(["취소", "삭제", "제출"]);
    expect(screen.getAllByRole("button", { name: "취소" })).toHaveLength(1);
  });
});

test("쓰던 답을 지우면 「이 브라우저에 저장됨」도 사라진다(#2516)", async () => {
  await open();
  write("쓰던 글");
  expect(await screen.findByText(/이 브라우저에 저장됨/)).toBeInTheDocument();
  const at = words(bars.rail).indexOf("새로 작성");
  await clickAt(bars.rail, at);
  await clickAt(bars.rail, at);
  await act(async () => { await new Promise((done) => setTimeout(done, 2500)); }); // 임시 저장이 되살리지 않는지
  expect(screen.queryByText(/이 브라우저에 저장됨/)).toBeNull();
});

test("사전 등록으로 하나씩 저장된 「복수 날짜」도 「내 응답」에 보인다(#2662)", async () => {
  mockForm = { ...form(), fields: [...form().fields, { _id: "d1", label: "날짜", type: "multiDate", permission: "respondent" }] };
  mockRows = [row({ isDraft: false, data: { q1: "저장본", d1: "2026-12-30" } })];
  await open({ initialViewMode: "review" });
  expect(document.body.textContent).toMatch(/12월 30일|2026-12-30|12\. 30/);
});

test("퀴즈 정답은 낸 뒤에 서버에서 다시 받아 보인다", async () => {
  mockForm = form({ quizMode: true, quizSettings: { scoreReveal: "immediately", answerReveal: "immediately", showWrongMarks: true } });
  mockSubmit.mockImplementation(async () => {
    mockForm = { ...mockForm, fields: [{ ...mockForm.fields[0], correctAnswer: "맞는 답" }] };
    return { row: row({ isDraft: false }) };
  });
  await open();
  write("내 답");
  expect(screen.queryByText("정답: 맞는 답")).toBeNull();
  await clickAt(bars.rail, words(bars.rail).indexOf("제출"));
  expect(await screen.findByText("정답: 맞는 답")).toBeInTheDocument();
});

describe("다 낸 활동을 쓰는 주소(mode=respond)로 연다", () => {
  const submitted = () => row({ isDraft: false });

  test.each([
    ["고칠 수 없는 활동", { allowResubmit: false }],
    ["고칠 수 있는 활동", { allowResubmit: true }],
    ["목표만큼 낸 필수 복수 응답", { allowMultipleResponses: true, requiredMode: true, requiredResponseCount: 1 }],
  ])("%s: 빈 양식이 아니라 낸 응답이 열린다", async (_name, settings) => {
    mockForm = form(settings);
    mockRows = [submitted()];
    const onViewModeChange = jest.fn();
    await open({ initialViewMode: "compose", onViewModeChange });
    expect(screen.getByRole("textbox")).toHaveValue("저장본");
    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(onViewModeChange).toHaveBeenLastCalledWith("review");
  });

  test.each([
    ["더 낼 수 있는 활동", { allowMultipleResponses: true }],
    ["내 응답을 보이지 않는 활동", { showOwnResponse: false }],
  ])("%s: 전처럼 쓰는 화면이 열린다", async (_name, settings) => {
    mockForm = form(settings);
    mockRows = [submitted()];
    await open({ initialViewMode: "compose" });
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(screen.getByRole("textbox")).toBeEnabled();
  });

  test.each([
    ["다 낸 활동", {}, false],
    ["더 낼 수 있는 활동", { allowMultipleResponses: true }, true],
  ])("%s: 왼쪽 목차의 「새 응답」은 더 낼 수 있을 때만 보인다", async (_name, settings, shown) => {
    mockDesignStyle = "modern";
    mockForm = form(settings);
    mockRows = [submitted()];
    await open({ initialViewMode: "review" });
    const outline = screen.getByRole("navigation", { name: "응답 목차" });
    expect(outline.textContent?.includes("새 응답")).toBe(shown);
  });
});

describe("한 번만 내는 활동의 임시 저장", () => {
  const nav = () => document.querySelector(".reviewNavCount");

  test("저장한 뒤 빈 「새 응답」이 따로 남지 않고 저장본이 열려 있다", async () => {
    await open();
    write("쓰던 글");
    await clickAt(bars.rail, words(bars.rail).indexOf("임시 저장"));
    expect(nav()).toBeNull();
    expect(screen.getByRole("textbox")).toHaveValue("저장본");
    await clickAt(bars.rail, words(bars.rail).indexOf("제출"));
    expect(mockSubmit.mock.calls[0][0].data.data.q1).toBe("저장본");
  });

  test("저장본이 있으면 그것만 열리고, 지우면 새 응답을 쓴다", async () => {
    mockRows = [row({ isDraft: true })];
    await open();
    expect(nav()).toBeNull();
    expect(screen.getByRole("textbox")).toHaveValue("저장본");
    await clickAt(bars.rail, words(bars.rail).indexOf("삭제"));
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  test("여러 번 내는 활동은 「새 응답」과 저장본을 오간다", async () => {
    mockForm = form({ allowMultipleResponses: true });
    mockRows = [row({ isDraft: true })];
    await open();
    expect(nav()).toHaveTextContent("2 / 2");
    await act(async () => fireEvent.click(screen.getByTitle("이전 저장본")));
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(nav()).toHaveTextContent("1 / 2");
  });
});

test.each(["modern", "basic"])("응답 화면 머리에도 목록과 같은 남은 시간을 보인다(%s)", async (designStyle) => {
  mockDesignStyle = designStyle;
  mockRows = [];
  mockForm = form({ closeAt: new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString() });
  await open();
  expect(screen.getByText("마감 1일 남음")).toBeInTheDocument();
});

test("낼 수 없으면 남은 시간을 보이지 않는다", async () => {
  mockRows = [];
  mockForm = form({ openAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(), closeAt: new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString() });
  await open();
  expect(screen.queryByText(/남음/)).toBeNull();
});
