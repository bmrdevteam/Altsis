/**
 * #708: 수업 화면의 문서 탭은 Alter 문맥 줄에 「보드」를 섞지 않고 「수업명 · 문서」로 보인다.
 * 보드 화면의 문서 탭은 그대로 「보드 · 보드명 · 문서」다.
 */
import { MemoryRouter } from "react-router-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import AltDocsView from "./AltDocsView";

const labels: string[] = [];
let mockPosts: any[] = [];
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
  const api = { PostAPI: { RPosts: () => Promise.resolve({ posts: mockPosts }) } };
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
    root.render(
      <MemoryRouter>
        <AltDocsView board={board} inCourse={inCourse} />
      </MemoryRouter>
    );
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

test("최근 20개만 불러온 문서 탭은 보드 전체 수가 아니라고 밝힌다(#1699)", async () => {
  mockPosts = Array.from({ length: 20 }, (_, i) => ({ _id: `p${i}`, title: `글 ${i}`, createdAt: "2026-12-17" }));
  await shown();
  const summary = summaries[summaries.length - 1];
  expect(summary).toContain("문서 탭에 불러온 최근 글 20개(화면은 최근 20개만 불러온다. 보드 전체 글 수·안 읽은 글 수가 아니니");
  mockPosts = [];
});
