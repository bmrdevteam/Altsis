import { fireEvent, render, screen } from "@testing-library/react";
import type { TAltFormField } from "types/altForm";
import EditorFieldSettings from "./EditorFieldSettings";

jest.mock("./SourceTemplate", () => ({ __esModule: true, default: ({ mode }: any) => <div>{mode} 템플릿</div> }));

const setup = (field: Partial<TAltFormField>) => {
  const onChange = jest.fn();
  const onAddNext = jest.fn();
  render(
    <EditorFieldSettings
      field={{ _id: "f", label: "보고서", type: "docResponse", required: true, ...field } as TAltFormField}
      onChange={onChange}
      onAddNext={onAddNext}
      documentTemplate={<div>문서 템플릿</div>}
      resources={null}
    />
  );
  return { onChange, onAddNext };
};
const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

test("빈 칸은 그 자리에서 시트로 바뀐다", () => {
  const { onChange, onAddNext } = setup({ content: "" });
  expect(screen.getByRole("radio", { name: "문서" })).toHaveAttribute("aria-checked", "true");
  pick("시트");
  expect(onChange).toHaveBeenCalledWith({ type: "file", validation: { editor: "sheet" }, content: "" });
  expect(onAddNext).not.toHaveBeenCalled();
});

test("템플릿이 있으면 그 칸은 두고 새 칸을 만든다", () => {
  const { onChange, onAddNext } = setup({ content: "# 양식" });
  pick("시트");
  expect(onChange).not.toHaveBeenCalled();
  expect(onAddNext).toHaveBeenCalledWith({ type: "file", validation: { editor: "sheet" }, content: "", label: "보고서", required: true });
});

test("자유로 바꾸면 문서 템플릿이 그대로 남고, 자유 칸은 모드마다 템플릿이 있다", () => {
  const { onChange } = setup({ content: "# 양식" });
  pick("자유");
  expect(onChange).toHaveBeenCalledWith({ type: "file", validation: { editor: "free" }, content: "# 양식" });
  setup({ type: "file", validation: { editor: "free" } });
  expect(screen.getAllByText("문서 템플릿")).toHaveLength(2);
  expect(screen.getAllByText("sheet 템플릿")).toHaveLength(1);
  expect(screen.getAllByText("site 템플릿")).toHaveLength(1);
});
