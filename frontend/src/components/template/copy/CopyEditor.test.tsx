/** 사본 고치기: 고친 본문의 이름과 설명이 올리는 창으로 이어지고, 올리기 전에는 아무것도 저장되지 않는다. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TTemplateDetail } from "types/template";
import CopyEditor from "./CopyEditor";

const mockAPI = { CTemplateFile: jest.fn() };
const mockAlertError = jest.fn();
const mockAnswers: boolean[] = [];
jest.mock("hooks/useTemplateAPI", () => ({ __esModule: true, default: () => mockAPI }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: (err: unknown) => mockAlertError(err) }));
jest.mock("hooks/useLeaveGuard", () => ({ __esModule: true, default: () => undefined, leaveMessage: () => "나갈까요?" }));
jest.mock("./PartEditor", () => ({
  __esModule: true,
  default: ({ kind, payload, saveLabel, onSave }: any) => (
    <button onClick={async () => mockAnswers.push(await onSave({ ...payload, title: `${payload.title} 고침`, description: "고친 설명" }))}>
      {kind} {saveLabel}
    </button>
  ),
}));

const source = (extra: object) => ({ _id: "t1", kind: "boardActivity", title: "기안", description: "처음", version: 1, academyId: "ac", scope: "global", category: "request", payload: { title: "기안", fields: [] }, ...extra }) as TTemplateDetail;
const show = (extra: object = {}, isOwner = true) => {
  const onSaved = jest.fn();
  const onClose = jest.fn();
  render(<CopyEditor source={source(extra)} title="기안 사본" isOwner={isOwner} onSaved={onSaved} onClose={onClose} />);
  return { onSaved, onClose };
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
/** 제목으로 찾은 팝업 */
const popup = async (title: string) => {
  await screen.findByText(title, { selector: "[data-popup-title]" });
  return document.querySelector("[data-editor-popup]") as HTMLElement;
};
const uploadBox = () => popup("올리기");
const sent = () => mockAPI.CTemplateFile.mock.calls.map(([{ data }]) => data);

beforeEach(() => {
  jest.clearAllMocks();
  mockAnswers.length = 0;
  mockAPI.CTemplateFile.mockResolvedValue({ template: { _id: "new" } });
});

test("고친 활동의 이름과 설명으로 올리고, 창을 닫으면 저장하지 않은 것으로 알린다", async () => {
  const { onSaved } = show();
  press("boardActivity 올리기");
  let box = within(await uploadBox());
  expect(box.getByLabelText("이름")).toHaveValue("기안 사본 고침");
  fireEvent.keyDown(window, { key: "Escape" });
  await waitFor(() => expect(mockAnswers).toEqual([false]));
  expect(sent()).toEqual([]);

  press("boardActivity 올리기");
  box = within(await uploadBox());
  fireEvent.click(box.getByRole("button", { name: "올리기" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ _id: "new" }));
  expect(mockAnswers).toEqual([false, true]);
  expect(sent()).toEqual([
    expect.objectContaining({
      scope: "global",
      file: expect.objectContaining({ title: "기안 사본 고침", description: "고친 설명", category: "request", payload: expect.objectContaining({ title: "기안 사본 고침" }) }),
    }),
  ]);
});

test("같은 이름이 있으면 창에서 알리고, 이름을 고치면 다시 올릴 수 있다", async () => {
  mockAPI.CTemplateFile.mockRejectedValueOnce({ response: { status: 409, data: { message: "TITLE_IN_USE" } } });
  const { onSaved } = show();
  press("boardActivity 올리기");
  const box = within(await uploadBox());
  fireEvent.click(box.getByRole("button", { name: "올리기" }));
  expect(await box.findByRole("alert")).toHaveTextContent("같은 이름");
  expect(onSaved).not.toHaveBeenCalled();
  expect(mockAlertError).not.toHaveBeenCalled();
  fireEvent.change(box.getByLabelText("이름"), { target: { value: "학년 기안" } });
  expect(box.queryByRole("alert")).toBeNull();
  fireEvent.click(box.getByRole("button", { name: "올리기" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(sent()[1].file.title).toBe("학년 기안");
});

test("보드는 담긴 것을 하나씩 고치고 뺀 뒤에 한 번에 올린다. 고친 채로 나가면 묻는다", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  const { onSaved, onClose } = show({ kind: "board", category: undefined, payload: { name: "학급", activities: [{ title: "조사", fields: [] }, { title: "상담", fields: [] }], posts: [] } });
  press("조사 수정");
  press("boardActivity 완료");
  expect(await screen.findByText("조사 고침")).toBeInTheDocument();
  press("상담 빼기");
  expect(screen.queryByText("상담")).toBeNull();
  press("뒤로");
  expect(confirm).toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  press("올리기");
  fireEvent.click(within(await uploadBox()).getByRole("button", { name: "올리기" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(sent()[0].file.payload).toEqual(expect.objectContaining({ name: "기안 사본", activities: [expect.objectContaining({ title: "조사 고침" })], posts: [] }));
  confirm.mockRestore();
});

test("소유자가 아니면 「저장」이고, 처음에는 나만 쓴다", async () => {
  show({}, false);
  press("boardActivity 저장");
  const box = within(await popup("템플릿으로 저장"));
  fireEvent.click(box.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(sent()).toHaveLength(1));
  expect(sent()[0].scope).toBe("private");
});
