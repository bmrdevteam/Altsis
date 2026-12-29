import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { TAltFormField } from "types/altForm";
import EditorAnswerField from "./EditorAnswerField";
import useEditorAnswers, { editorAnswerOf, TEditorAnswers } from "./useEditorAnswers";

const mockUpload = jest.fn();
const mockRead = jest.fn();
const mockDrafts = new Map<string, any>();
// jsdom에는 IndexedDB가 없다
jest.mock("utils/deviceDrafts", () => ({
  readDraft: async (_user: string, place: string) => mockDrafts.get(place),
  storeDraft: async (_user: string, place: string, draft: any) => void mockDrafts.set(place, { ...draft, savedAt: Date.now() }),
  dropDraft: async (_user: string, place: string) => void mockDrafts.delete(place),
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ FileAPI: { CUploadFileForm: mockUpload } }),
  ALERT_ERROR: jest.fn(),
}));
jest.mock("hooks/useSourceFileAPI", () => {
  const api = { RFormFile: (key: string) => mockRead(key) };
  return { __esModule: true, default: () => api };
});
/** 진짜 편집기처럼 화면이 준 「파일」 도구를 그린다 */
const mockFileTools = () => {
  const { createElement } = require("react");
  const { useRibbonHost } = require("components/editorRibbon/ribbonHost");
  const Tools = () => useRibbonHost().file ?? null;
  return createElement(Tools);
};
jest.mock("components/drive/file/lostParts", () => ({
  ...jest.requireActual("components/drive/file/lostParts"),
  findLost: async () => [],
}));
jest.mock("components/sitePage/SiteEditor", () => {
  const { forwardRef, useImperativeHandle } = require("react");
  return {
    __esModule: true,
    default: forwardRef(({ html, onEdit }: any, ref: any) => {
      useImperativeHandle(ref, () => ({ read: async () => html }));
      return (
        <>
          {mockFileTools()}
          <button onClick={onEdit}>홈페이지 고치기</button>
        </>
      );
    }),
  };
});
// 시트 엔진은 캔버스라 jsdom에서 못 그린다. 고치기와 읽기만 흉내 낸다.
jest.mock("components/sheetBook/SheetEditor", () => {
  const { forwardRef, useImperativeHandle, useRef } = require("react");
  const { bookOfTables } = require("components/sheetBook/book");
  return {
    __esModule: true,
    default: forwardRef(({ book, onEdit }: any, ref: any) => {
      const now = useRef(book);
      useImperativeHandle(ref, () => ({ read: async () => now.current }));
      return (
        <>
          {mockFileTools()}
          <button
            onClick={() => {
              now.current = bookOfTables([{ name: "답", rows: [["적은 값"]] }], "시트1");
              onEdit();
            }}
          >
            시트 고치기
          </button>
        </>
      );
    }),
  };
});
jest.mock("components/sheetBook/bookFile", () => ({
  ...jest.requireActual("components/sheetBook/bookFile"),
  bookToFile: async (_book: unknown, name: string) => Object.assign(new File(["x"], name), { arrayBuffer: async () => new ArrayBuffer(1) }),
  bookFromBytes: async () =>
    jest.requireActual("components/sheetBook/book").bookOfTables([{ name: "답", rows: [["임시로 둔 값"]] }], "시트1"),
}));

const field = (editor: string, extra = {}) =>
  ({ _id: "f1", label: "보고서", type: "file", validation: { editor }, ...extra }) as TAltFormField;

let answers: TEditorAnswers;
let data: Record<string, any>;
let save: () => Promise<void>;
const onEdit = jest.fn();

const Screen = ({ of, slot = "a", first = {} }: { of: TAltFormField; slot?: string; first?: Record<string, any> }) => {
  const [values, setValues] = useState(first);
  answers = useEditorAnswers(slot, [of]);
  data = values;
  save = async () => setValues(await answers.flush(values));
  return (
    <>
      <output>{answers.hasEdits() ? "안 올림" : "올림"}</output>
      <EditorAnswerField
        field={of}
        value={values.f1}
        answers={answers}
        onEdit={onEdit}
        keep={{ userId: "u1", place: `form:f-${slot}-f1` }}
        renderDocument={({ value, onChange, onUserEdit }) => (
          <>
            {mockFileTools()}
            <textarea
              aria-label="글"
              value={value}
              onChange={(e) => {
                onUserEdit();
                onChange(e.target.value);
              }}
            />
          </>
        )}
      />
    </>
  );
};

beforeEach(() => {
  onEdit.mockClear();
  mockDrafts.clear();
  mockRead.mockReset();
  mockUpload.mockReset();
  let n = 0;
  mockUpload.mockImplementation(async ({ data: form }: { data: FormData }) => {
    n += 1;
    return { originalName: (form.get("file") as File).name, key: `a/forms/${n}`, mimeType: "", size: 1 };
  });
});

const press = (role: string, name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole(role, { name }));
  });
/** 처음에 고르거나, 쓰는 중이면 「다른 형태로」에서 고른다 */
const pick = async (name: string) => {
  const change = screen.queryByRole("button", { name: "다른 형태로" });
  if (!change) return press("button", name);
  await press("button", "다른 형태로");
  return press("menuitem", name);
};
const openFile = (name: string, text = "x") => {
  const file = Object.assign(new File([text], name), { arrayBuffer: async () => new TextEncoder().encode(text).buffer });
  return act(async () => {
    fireEvent.change(screen.getByTestId("doc-file"), { target: { files: [file] } });
    await new Promise((done) => setTimeout(done, 10));
  });
};

test("고정한 칸에는 형태를 고르는 단추가 없고, 고치지 않으면 답이 생기지 않는다", async () => {
  render(<Screen of={field("sheet")} />);
  expect(screen.queryByRole("button", { name: "다른 형태로" })).toBeNull();
  expect(answers.hasEdits()).toBe(false);
  await act(() => save());
  expect(mockUpload).not.toHaveBeenCalled();
  expect(data.f1).toBeUndefined();
});

test("고친 시트는 저장할 때 파일 하나로 올라가고, 이어서 고쳐도 화면이 새로 열리지 않는다", async () => {
  render(<Screen of={field("sheet")} />);
  const button = screen.getByText("시트 고치기");
  fireEvent.click(button);
  expect(onEdit).toHaveBeenCalled();
  await act(() => save());
  expect(editorAnswerOf(data.f1)).toMatchObject({
    editor: "sheet",
    key: "a/forms/1",
    originalName: "보고서.xlsx",
    text: expect.stringContaining("적은 값"),
  });
  expect(screen.getByText("시트 고치기")).toBe(button);
  expect(answers.hasEdits()).toBe(false);

  fireEvent.click(button);
  await act(() => save());
  expect(data.f1).toHaveLength(1);
  expect(data.f1[0].key).toBe("a/forms/2");
});

test("자유 칸은 형태를 오가도 쓴 것이 남고, 연 모드의 답만 낸다", async () => {
  render(<Screen of={field("free", { content: "시작 글" })} />);
  expect(screen.getByLabelText("글")).toHaveValue("시작 글");
  fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓴 글" } });
  await pick("시트");
  fireEvent.click(screen.getByText("시트 고치기"));
  await pick("문서");
  expect(screen.getByLabelText("글")).toHaveValue("쓴 글");
  await act(() => save());
  expect(data.f1).toHaveLength(1);
  expect(data.f1[0]).toMatchObject({ editor: "document", text: "쓴 글", originalName: "보고서.md" });
});

test("다른 모드를 열어만 보았으면 쓴 모드의 답을 낸다", async () => {
  render(<Screen of={field("free")} />);
  await pick("문서");
  fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓴 글" } });
  await pick("시트");
  await act(() => save());
  expect(data.f1[0]).toMatchObject({ editor: "document", text: "쓴 글" });
});

test("쓰는 자리가 바뀌거나 비우면 들고 있던 답을 버린다", async () => {
  const { rerender } = render(<Screen of={field("sheet")} />);
  fireEvent.click(screen.getByText("시트 고치기"));
  rerender(<Screen of={field("sheet")} slot="b" />);
  expect(answers.hasEdits()).toBe(false);
  fireEvent.click(screen.getByText("시트 고치기"));
  answers.clear();
  expect(answers.hasEdits()).toBe(false);
});

test("첫 저장으로 자리가 옮겨 가면 고치던 칸을 새로 열지 않고, 그다음에 바뀐 자리에서는 버린다", async () => {
  const { rerender } = render(<Screen of={field("sheet")} />);
  const button = screen.getByText("시트 고치기");
  fireEvent.click(button);
  answers.moveTo("b");
  rerender(<Screen of={field("sheet")} slot="b" />);
  expect(screen.getByText("시트 고치기")).toBe(button);
  expect(answers.hasEdits()).toBe(true);
  rerender(<Screen of={field("sheet")} slot="a" />);
  expect(answers.hasEdits()).toBe(false);
});

test("홈페이지 칸은 HTML 파일로 내고, 저장한 뒤에는 앞서 쓰던 다른 모드가 답을 바꾸지 않는다", async () => {
  render(<Screen of={field("free")} />);
  await pick("문서");
  fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓴 글" } });
  await pick("홈페이지");
  fireEvent.click(screen.getByText("홈페이지 고치기"));
  await act(() => save());
  expect(data.f1[0]).toMatchObject({ editor: "site", originalName: "보고서.html", text: expect.stringContaining("소제목") });
  expect(answers.hasEdits()).toBe(false);
  await act(() => save());
  expect(mockUpload).toHaveBeenCalledTimes(1);
});

test("올리지 못하면 쓴 것이 남아 다시 저장할 수 있다", async () => {
  render(<Screen of={field("site")} />);
  fireEvent.click(screen.getByText("홈페이지 고치기"));
  mockUpload.mockRejectedValueOnce(new Error("끊김"));
  await act(async () => {
    await expect(save()).rejects.toThrow("끊김");
  });
  expect(answers.hasEdits()).toBe(true);
  await act(() => save());
  expect(data.f1[0]).toMatchObject({ editor: "site" });
});

test("고치면 안 올린 답이 있다고 바로 보이고, 저장하면 사라진다", async () => {
  render(<Screen of={field("sheet")} />);
  const shown = () => screen.getByRole("status").textContent;
  expect(shown()).toBe("올림");
  fireEvent.click(screen.getByText("시트 고치기"));
  expect(shown()).toBe("안 올림");
  await act(() => save());
  expect(shown()).toBe("올림");
  fireEvent.click(screen.getByText("시트 고치기"));
  expect(shown()).toBe("안 올림");
});

test("빈 자유 칸은 다섯 형태 가운데 먼저 고르고, 정해진 칸은 그 모드로 바로 쓴다", async () => {
  const { unmount } = render(<Screen of={field("free")} />);
  expect(screen.getAllByRole("button").map((item) => item.textContent)).toEqual(["문서", "시트", "발표", "한글", "홈페이지", "파일 불러오기"]);
  expect(screen.queryByLabelText("글")).toBeNull();
  await pick("홈페이지");
  expect(screen.getByText("홈페이지 고치기")).toBeInTheDocument();
  unmount();
  render(<Screen of={field("sheet")} />);
  expect(screen.queryByRole("button", { name: "다른 형태로" })).toBeNull();
  expect(await screen.findByText("시트 고치기")).toBeInTheDocument();
});

describe("파일 불러오기", () => {
  test("빈 자유 칸에서 파일을 열면 그 형태로 열리고, 그것을 답으로 낸다", async () => {
    render(<Screen of={field("free")} />);
    await openFile("모둠 예산.xlsx");
    expect(screen.getByText("시트 고치기")).toBeInTheDocument();
    await act(() => save());
    expect(data.f1[0]).toMatchObject({ editor: "sheet", text: expect.stringContaining("임시로 둔 값") });
  });

  test("쓰던 것이 있으면 바꿀지 묻고, 그만두면 그대로다", async () => {
    window.confirm = jest.fn(() => false);
    render(<Screen of={field("free")} />);
    await pick("문서");
    fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓴 글" } });
    await openFile("안내.md", "연 글");
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("글")).toHaveValue("쓴 글");
    (window.confirm as jest.Mock).mockReturnValue(true);
    await openFile("안내.md", "연 글");
    expect(screen.getByLabelText("글")).toHaveValue("연 글");
  });

  test("고정한 칸은 그 형태의 파일만 연다", async () => {
    window.alert = jest.fn();
    render(<Screen of={field("sheet")} />);
    await openFile("발표.pptx");
    expect(window.alert).toHaveBeenCalledWith(expect.stringContaining(".xlsx"));
    expect(answers.hasEdits()).toBe(false);
    await openFile("예산.xlsx");
    expect(answers.hasEdits()).toBe(true);
  });
});

describe("임시글", () => {
  const PLACE = "form:f-a-f1";
  const flushAll = () => act(async () => void (await new Promise((done) => setTimeout(done, 10))));

  test("고친 시트는 화면이 사라져도 남고, 복원해 저장하면 그 답을 낸다", async () => {
    const first = render(<Screen of={field("sheet")} />);
    await flushAll();
    fireEvent.click(screen.getByText("시트 고치기"));
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    await flushAll();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    expect(mockDrafts.get(PLACE)).toMatchObject({ mode: "sheet" });
    first.unmount();

    render(<Screen of={field("sheet")} />);
    fireEvent.click(await screen.findByRole("button", { name: "복원" }));
    await flushAll();
    expect(screen.queryByRole("button", { name: "복원" })).toBeNull();
    await act(() => save());
    expect(data.f1[0]).toMatchObject({ editor: "sheet", text: expect.stringContaining("임시로 둔 값") });
  });

  test("자유 칸에 쓴 글도 화면을 떠날 때 남고, 복원하면 문서로 연다", async () => {
    const first = render(<Screen of={field("free")} />);
    await flushAll();
    await pick("문서");
    fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓰던 글" } });
    first.unmount();
    await flushAll();
    expect(mockDrafts.get(PLACE)).toMatchObject({ mode: "document" });

    render(<Screen of={field("free")} />);
    fireEvent.click(await screen.findByRole("button", { name: "복원" }));
    await flushAll();
    expect(screen.getByLabelText("글")).toHaveValue("쓰던 글");
    expect(answers.hasEdits()).toBe(true);
  });

  test("저장했거나 버린 답은 화면을 떠나도 남기지 않는다", async () => {
    const saved = render(<Screen of={field("free")} />);
    await flushAll();
    await pick("문서");
    fireEvent.change(screen.getByLabelText("글"), { target: { value: "낸 글" } });
    await act(() => save());
    saved.unmount();
    await flushAll();
    expect(mockDrafts.size).toBe(0);

    const dropped = render(<Screen of={field("free")} />);
    await flushAll();
    await pick("문서");
    fireEvent.change(screen.getByLabelText("글"), { target: { value: "버릴 글" } });
    answers.clear();
    dropped.unmount();
    await flushAll();
    expect(mockDrafts.size).toBe(0);
  });

  test("칸이 가려졌다 다시 나오면 쓰던 것을 그대로 이어 쓰고 묻지 않는다", async () => {
    const Toggle = () => {
      const [shown, setShown] = useState(true);
      const kept = useEditorAnswers("a", [field("free")]);
      return (
        <>
          <button onClick={() => setShown(!shown)}>가리기</button>
          {shown && (
            <EditorAnswerField
              field={field("free")}
              value={undefined}
              answers={kept}
              onEdit={onEdit}
              keep={{ userId: "u1", place: PLACE }}
              renderDocument={({ value, onChange, onUserEdit }) => (
                <textarea
                  aria-label="글"
                  value={value}
                  onChange={(e) => {
                    onUserEdit();
                    onChange(e.target.value);
                  }}
                />
              )}
            />
          )}
        </>
      );
    };
    render(<Toggle />);
    await flushAll();
    await pick("문서");
    fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓰던 글" } });
    fireEvent.click(screen.getByText("가리기"));
    await flushAll();
    fireEvent.click(screen.getByText("가리기"));
    await flushAll();
    expect(screen.getByLabelText("글")).toHaveValue("쓰던 글");
    expect(screen.queryByRole("button", { name: "복원" })).toBeNull();
  });
});

test("두 칸 가운데 하나를 올리지 못하면, 다시 저장할 때 먼저 올린 칸의 답도 함께 간다", async () => {
  const two = ["f1", "f2"].map((_id) => field("site", { _id }));
  let now: TEditorAnswers;
  const Two = () => {
    now = useEditorAnswers("a", two);
    return (
      <>
        {two.map((one) => (
          <EditorAnswerField key={one._id} field={one} value={undefined} answers={now} onEdit={onEdit} keep={{ userId: "u1", place: `form:f-a-${one._id}` }} renderDocument={() => <i />} />
        ))}
      </>
    );
  };
  render(<Two />);
  screen.getAllByText("홈페이지 고치기").forEach((button) => fireEvent.click(button));
  const upload = mockUpload.getMockImplementation()!;
  mockUpload.mockImplementationOnce(upload).mockRejectedValueOnce(new Error("끊김"));
  await act(async () => {
    await expect(now.flush({})).rejects.toThrow("끊김");
  });
  expect(now!.hasEdits()).toBe(true);
  let saved: Record<string, any> = {};
  await act(async () => {
    saved = await now.flush({});
  });
  expect(saved).toMatchObject({ f1: [{ editor: "site" }], f2: [{ editor: "site" }] });
  // 첫 칸은 다시 올리지 않는다
  expect(mockUpload).toHaveBeenCalledTimes(3);
  expect(now!.hasEdits()).toBe(false);
});
