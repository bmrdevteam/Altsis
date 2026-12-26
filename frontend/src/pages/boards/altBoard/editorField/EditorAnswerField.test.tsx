import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { TAltFormField } from "types/altForm";
import EditorAnswerField from "./EditorAnswerField";
import useEditorAnswers, { editorAnswerOf, TEditorAnswers } from "./useEditorAnswers";

const mockUpload = jest.fn();
const mockRead = jest.fn();
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ FileAPI: { CUploadFileForm: mockUpload } }), ALERT_ERROR: jest.fn() }));
jest.mock("hooks/useSourceFileAPI", () => {
  const api = { RFormFile: (key: string) => mockRead(key) };
  return { __esModule: true, default: () => api };
});
let mockWide = true;
jest.mock("../recordSheet/useWideScreen", () => ({ useWideScreen: () => mockWide }));
jest.mock("components/sitePage/SiteEditor", () => {
  const { forwardRef, useImperativeHandle } = require("react");
  return {
    __esModule: true,
    default: forwardRef(({ html, onEdit }: any, ref: any) => {
      useImperativeHandle(ref, () => ({ read: async () => html }));
      return <button onClick={onEdit}>홈페이지 고치기</button>;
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
        <button
          onClick={() => {
            now.current = bookOfTables([{ name: "답", rows: [["적은 값"]] }], "시트1");
            onEdit();
          }}
        >
          시트 고치기
        </button>
      );
    }),
  };
});
jest.mock("components/sheetBook/bookFile", () => ({
  ...jest.requireActual("components/sheetBook/bookFile"),
  bookToFile: async (_book: unknown, name: string) => new File(["x"], name),
}));

const field = (editor: string, extra = {}) => ({ _id: "f1", label: "보고서", type: "file", validation: { editor }, ...extra } as TAltFormField);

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
    </>
  );
};

beforeEach(() => {
  mockWide = true;
  onEdit.mockClear();
  mockRead.mockReset();
  mockUpload.mockReset();
  let n = 0;
  mockUpload.mockImplementation(async ({ data: form }: { data: FormData }) => {
    n += 1;
    return { originalName: (form.get("file") as File).name, key: `a/forms/${n}`, mimeType: "", size: 1 };
  });
});

const tab = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("tab", { name }));
  });
};

test("고정한 칸에는 모드 탭이 없고, 고치지 않으면 답이 생기지 않는다", async () => {
  render(<Screen of={field("sheet")} />);
  expect(screen.queryByRole("tab")).toBeNull();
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
  expect(editorAnswerOf(data.f1)).toMatchObject({ editor: "sheet", key: "a/forms/1", originalName: "보고서.xlsx", text: expect.stringContaining("적은 값") });
  expect(screen.getByText("시트 고치기")).toBe(button);
  expect(answers.hasEdits()).toBe(false);

  fireEvent.click(button);
  await act(() => save());
  expect(data.f1).toHaveLength(1);
  expect(data.f1[0].key).toBe("a/forms/2");
});

test("자유 칸은 탭을 오가도 쓴 것이 남고, 연 모드의 답만 낸다", async () => {
  render(<Screen of={field("free", { content: "시작 글" })} />);
  expect(screen.getByLabelText("글")).toHaveValue("시작 글");
  fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓴 글" } });
  await tab("시트");
  fireEvent.click(screen.getByText("시트 고치기"));
  await tab("문서");
  expect(screen.getByLabelText("글")).toHaveValue("쓴 글");
  await act(() => save());
  expect(data.f1).toHaveLength(1);
  expect(data.f1[0]).toMatchObject({ editor: "document", text: "쓴 글", originalName: "보고서.md" });
});

test("다른 모드를 열어만 보았으면 쓴 모드의 답을 낸다", async () => {
  render(<Screen of={field("free")} />);
  fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓴 글" } });
  await tab("시트");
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

test("홈페이지 칸은 HTML 파일로 내고, 저장한 뒤에는 앞서 쓰던 다른 모드가 답을 바꾸지 않는다", async () => {
  render(<Screen of={field("free")} />);
  fireEvent.change(screen.getByLabelText("글"), { target: { value: "쓴 글" } });
  await tab("홈페이지");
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

test("휴대폰의 자유 칸에는 거기서 쓸 수 있는 모드와 지금 모드만 보인다", async () => {
  mockWide = false;
  const names = () => screen.getAllByRole("tab").map((item) => item.textContent);
  const { unmount } = render(<Screen of={field("free")} />);
  expect(names()).toEqual(["문서", "홈페이지"]);
  await tab("홈페이지");
  expect(screen.getByText("홈페이지 고치기")).toBeInTheDocument();
  unmount();
  render(<Screen of={field("sheet")} />);
  expect(screen.queryByRole("tab")).toBeNull();
  expect(screen.getByText("시트는 컴퓨터처럼 넓은 화면에서 고칠 수 있습니다.")).toBeInTheDocument();
});
