/**
 * #708: 수업 화면의 문서 탭은 Alter 문맥 줄에 「보드」를 섞지 않고 「수업명 · 문서」로 보인다.
 * 보드 화면의 문서 탭은 그대로 「보드 · 보드명 · 문서」다.
 */
import { act } from "react";
import { createRoot } from "react-dom/client";
import AltDocsView from "./AltDocsView";

const labels: string[] = [];
const summaries: string[] = [];

jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentUser: { _id: "u1", academyId: "a", auth: "member" } }),
}));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "classic" }) }));
jest.mock("hooks/useRegisterAlterSnapshot", () => ({
  __esModule: true,
  default: (input: { enabled?: boolean; label?: string; getChatSnapshot?: () => { summary: string } }) => {
    if (input.enabled !== false && input.label) labels.push(input.label);
    if (input.enabled !== false && input.getChatSnapshot) summaries.push(input.getChatSnapshot().summary);
  },
}));
jest.mock("hooks/useAPIv2", () => {
  const api = { PostAPI: { RPosts: () => Promise.resolve({ posts: [] }) } };
  return { __esModule: true, ALERT_ERROR: "ALERT_ERROR", default: () => api };
});
jest.mock("../PostPid", () => ({ __esModule: true, default: () => null }));
jest.mock("../PostCreate", () => ({ __esModule: true, default: () => null }));
jest.mock("../views/PostBlogView", () => ({ __esModule: true, default: () => null }));

const board = { _id: "b1", name: "2학년 과학", school: "s" } as any;

const shown = async (inCourse?: boolean) => {
  labels.length = 0;
  summaries.length = 0;
  const root = createRoot(document.createElement("div"));
  await act(async () => {
    root.render(<AltDocsView board={board} inCourse={inCourse} />);
  });
  act(() => root.unmount());
  return labels[labels.length - 1];
};

test("수업 문서 탭은 「수업명 · 문서」", async () => {
  expect(await shown(true)).toBe("2학년 과학 · 문서");
});

test("보드 화면 문서 탭은 「보드 · 보드명 · 문서」", async () => {
  expect(await shown()).toBe("보드 · 2학년 과학 · 문서");
});

test("수업 문서 탭 요약도 「수업」으로 부르고 「보드」 호칭을 막는다(#708 재시험)", async () => {
  await shown(true);
  const summary = summaries[summaries.length - 1];
  expect(summary).toMatch(/^수업 「2학년 과학」 문서 탭/);
  expect(summary).toContain("「보드」라 하지 마세요");
  await shown();
  expect(summaries[summaries.length - 1]).toMatch(/^보드 「2학년 과학」 문서 탭/);
});
