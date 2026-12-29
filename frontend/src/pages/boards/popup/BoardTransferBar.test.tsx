/**
 * 보드 메뉴의 「템플릿으로 저장」·「내려받기」(#2822): 담을 활동은 처음에 모두 고르고 문서는 고르지 않는다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import BoardTransferBar from "./BoardTransferBar";

const mockTemplateApi = { CTemplate: jest.fn(), CBoardFile: jest.fn() };
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockTemplateApi,
}));
const mockApi = {
  AltFormAPI: { RAltForms: jest.fn() },
  PostAPI: { RPosts: jest.fn() },
};
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => mockApi,
  ALERT_ERROR: jest.fn(),
}));
jest.mock("contexts/authContext", () => ({
  __esModule: true,
  useAuth: () => ({ currentUser: { _id: "me" } }),
}));
const mockSave = jest.fn();
jest.mock("components/template/templateFiles", () => ({
  __esModule: true,
  saveTemplateFile: (file: unknown) => mockSave(file),
}));

const board: any = { _id: "b1", name: "동아리 보드" };

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const onDuplicate = jest.fn();

beforeEach(async () => {
  mockApi.AltFormAPI.RAltForms.mockReset().mockResolvedValue({
    forms: [
      { _id: "f1", title: "강의실 신청" },
      { _id: "f2", title: "활동 일지" },
      { _id: "f3", title: "웹앱", kind: "app" },
    ],
  });
  mockApi.PostAPI.RPosts.mockReset().mockResolvedValue({
    posts: [
      { _id: "p1", title: "동아리 소개", author: "other" },
      { _id: "p2", title: "남의 초안", author: "other", isDraft: true },
      { _id: "p3", title: "내 초안", author: "me", isDraft: true },
    ],
  });
  mockTemplateApi.CTemplate.mockReset().mockResolvedValue({
    template: { _id: "t1" },
  });
  mockTemplateApi.CBoardFile.mockReset().mockResolvedValue({
    file: { title: "동아리 보드" },
  });
  mockSave.mockReset();
  onDuplicate.mockReset();
  window.alert = jest.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<BoardTransferBar board={board} onDuplicate={onDuplicate} />);
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const buttons = (text: string) =>
  Array.from(document.body.querySelectorAll("button")).filter(
    (b) => b.textContent === text,
  );
const click = async (element: Element | undefined) => {
  await act(async () => {
    element!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};
const choice = (title: string) =>
  Array.from(document.body.querySelectorAll("label"))
    .find((label) => label.textContent === title)!
    .querySelector("input") as HTMLInputElement;
const titles = (part: string) =>
  Array.from(
    document.body.querySelectorAll(`section[aria-label="${part}"] li`),
  ).map((li) => li.textContent);

it("단추 셋이 한 줄에 있다: 복제 · 템플릿으로 저장 · 내려받기", async () => {
  expect(
    Array.from(container.querySelectorAll("button")).map((b) => b.textContent),
  ).toEqual(["복제", "템플릿으로 저장", "내려받기"]);
  await click(buttons("복제")[0]);
  expect(onDuplicate).toHaveBeenCalledTimes(1);
});

it("템플릿으로 저장: 활동은 모두, 문서는 고르지 않은 채로 시작하고 고른 것만 보낸다", async () => {
  await click(buttons("템플릿으로 저장")[0]);
  // 웹앱 활동과 남의 초안은 고를 것에 없다
  expect(titles("활동")).toEqual(["강의실 신청", "활동 일지"]);
  expect(titles("문서")).toEqual(["동아리 소개", "내 초안"]);
  expect(choice("강의실 신청").checked).toBe(true);
  expect(choice("동아리 소개").checked).toBe(false);

  await click(choice("활동 일지"));
  await click(choice("동아리 소개"));
  await click(buttons("저장")[0]);
  expect(mockTemplateApi.CTemplate).toHaveBeenCalledWith({
    data: expect.objectContaining({
      kind: "board",
      source: "b1",
      title: "동아리 보드",
      scope: "private",
      activities: ["f1"],
      posts: ["p1"],
    }),
  });
});

it("내려받기: 같은 방식으로 고르고, 받은 파일을 저장한다", async () => {
  await click(buttons("내려받기")[0]);
  expect(choice("강의실 신청").checked).toBe(true);
  expect(choice("내 초안").checked).toBe(false);
  // 창 안의 「내려받기」(위쪽 실행 단추)
  await click(buttons("내려받기")[1]);
  expect(mockTemplateApi.CBoardFile).toHaveBeenCalledWith({
    params: { _id: "b1" },
    data: { activities: ["f1", "f2"], posts: [] },
  });
  expect(mockSave).toHaveBeenCalledWith({ title: "동아리 보드" });
});
