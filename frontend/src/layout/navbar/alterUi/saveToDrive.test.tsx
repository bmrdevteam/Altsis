/** 문서 초안·웹 앱 카드의 「드라이브에 저장」 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { DriveAPI } from "hooks/useDriveAPI";
import DocumentDraftCard from "./DocumentDraftCard";

const mockGo = jest.fn();
const mockFeatures = { driveEnabled: true };
jest.mock("contexts/authContext", () => ({ useAuthMaybe: () => ({ currentSchool: { _id: "s1", academyFeatures: mockFeatures } }) }));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => mockGo }));
jest.mock("hooks/useDriveAPI", () => ({ DriveAPI: { CFile: jest.fn() } }));
jest.mock("components/markdown", () => ({
  MarkdownViewer: ({ content }: { content: string }) => <div>{content}</div>,
  MarkdownWysiwygView: ({ content }: { content: string }) => <div>{content}</div>,
  MarkdownEditor: () => null,
  useEditorDraft: () => ({}),
}));
const CFile = DriveAPI.CFile as jest.Mock;

const show = (content: string, docType = "general") =>
  render(<DocumentDraftCard draft={{ kind: "document", title: "안내", content, docType }} applied={false} canApply={false} onApply={() => undefined} />);
const press = (role: string, name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole(role, { name })));

beforeEach(() => {
  CFile.mockReset().mockResolvedValue({ item: { id: "i9", name: "안내 (2).md" } });
  mockGo.mockReset();
  mockFeatures.driveEnabled = true;
});

it("누를 때 내 드라이브에 .md로 저장하고, 그 파일을 여는 단추로 바뀐다", async () => {
  show("## 준비물");
  expect(CFile).not.toHaveBeenCalled();
  await press("button", "드라이브에 저장");
  const [to, file, options] = CFile.mock.calls[0];
  expect([to, file.name, options]).toEqual([{ space: "me", parent: null }, "안내.md", { keepBoth: true }]);
  await press("button", "저장했어요 · 열기");
  expect(mockGo).toHaveBeenCalledWith("/boards?item=i9#materials");
  expect(CFile).toHaveBeenCalledTimes(1);
});

it("웹 앱은 메뉴에서 HTML 파일로 저장한다", async () => {
  jest.useFakeTimers();
  CFile.mockResolvedValue({ item: { id: "i9", name: "안내.html" } });
  show("<!doctype html><html><body><h1>안내</h1><script>go()</script></body></html>", "web");
  fireEvent.click(screen.getByRole("button", { name: "안내 메뉴" }));
  act(() => void jest.advanceTimersByTime(1000));
  await press("menuitem", "드라이브에 저장");
  jest.useRealTimers();
  expect(CFile.mock.calls[0][1].name).toBe("안내.html");
  expect(screen.getByRole("status").textContent).toBe("내 드라이브에 저장했습니다: 안내.html");
});

it("자료를 켜지 않은 학원에는 없다", () => {
  mockFeatures.driveEnabled = false;
  show("글");
  expect(screen.queryByRole("button", { name: "드라이브에 저장" })).toBeNull();
});
