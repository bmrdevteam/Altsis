/**
 * 템플릿 창: 종류와 칸을 고르고, 고른 템플릿의 완성된 모습을 바로 보고, 적용한다.
 * 여는 곳이 맡은 종류는 그 자리에 바로, 다른 종류는 넣을 곳을 물어 적용한다.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "i18n";
import TemplatePage from "./TemplatePage";
import { wornOf } from "./docTemplate";

const mockAPI = { RTemplates: jest.fn(), RTemplate: jest.fn(), RTemplateFile: jest.fn(), DTemplate: jest.fn(), UTemplate: jest.fn(), CApplyTemplate: jest.fn() };
const mockAlertError = jest.fn();
let mockUser: any;
jest.mock("hooks/useTemplateAPI", () => ({ __esModule: true, default: () => mockAPI }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ BoardAPI: { RBoards: async () => ({ boards: [] }) } }), ALERT_ERROR: (err: unknown) => mockAlertError(err) }));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.fn() }));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "" }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: mockUser, currentSchool: { _id: "s1" } }) }));
jest.mock("components/markdown/MarkdownWysiwygView", () => ({
  __esModule: true,
  default: ({ content, runApps }: any) => <article data-runs={String(runApps)}>{content}</article>,
}));

jest.mock("components/template/copy/CopyEditor", () => ({
  __esModule: true,
  default: ({ title }: any) => <div role="dialog" aria-label="사본 만들기">사본 {title}</div>,
}));

const NONE = { edit: false, remove: false };
const activity = (extra: object = {}) => ({ _id: "a1", kind: "boardActivity", title: "독서 기록", version: 1, academyId: "ac", scope: "global", category: "record", createdByName: "한지우", useCount: 3, can: NONE, ...extra });
const doc = (extra: object = {}) => ({ _id: "d1", kind: "boardPost", title: "주간 회의록", version: 1, academyId: "ac", scope: "global", can: NONE, ...extra });
const PAYLOAD: Record<string, any> = {
  boardActivity: { fields: [{ _id: "f1", label: "책 제목", type: "text", order: 0 }] },
  boardPost: { title: "주간 회의록", content: "## 회의 정보\n\n- 장소:" },
  board: { name: "학급 보드", activities: [{ title: "준비물 조사", fields: [{ label: "이름", type: "text" }] }], posts: [{ title: "학급 규칙", content: "## 약속" }] },
  print: { type: "print", title: "생활기록부", data: [{ id: "p1", type: "paragraph", data: { text: "학교생활기록부" } }] },
};
let listed: any[];
const open = (props: Partial<React.ComponentProps<typeof TemplatePage>> = {}) => {
  const onClose = jest.fn();
  const view = render(<TemplatePage tab="activity" onClose={onClose} {...props} />);
  return { onClose, ...view };
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const preview = () => screen.getByRole("region", { name: "미리 보기" });
const shows = (text: string) => waitFor(() => expect(preview()).toHaveTextContent(text));
const menu = (title: string) => {
  press(`${title} 메뉴`);
  return screen.getAllByRole("menuitem").map((one) => one.textContent);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { _id: "me", auth: "manager", schools: [] };
  listed = [activity(), doc()];
  mockAPI.RTemplates.mockImplementation(async () => ({ templates: listed }));
  mockAPI.RTemplate.mockImplementation(async ({ params }: any) => {
    const found = listed.find(({ _id }) => _id === params._id);
    if (!found) throw new Error("404");
    return { template: { ...found, payload: PAYLOAD[found.kind] } };
  });
});
afterEach(async () => {
  await i18n.changeLanguage("ko");
});

test("열면 그 자리의 종류가 먼저 보이고, 첫 템플릿이 예시를 채운 모습으로 그려진다", async () => {
  open();
  await shows("책 제목");
  expect(screen.getByRole("button", { name: "활동" })).toHaveAttribute("aria-pressed", "true");
  expect(mockAPI.RTemplates).toHaveBeenCalledWith({ query: {} });
  expect(preview()).toHaveTextContent("별을 세는 아이");
  expect(screen.getByText("한지우 · 3회 사용")).toBeInTheDocument();
  expect(screen.getByText("내용은 예시입니다")).toBeInTheDocument();
  press("모인 결과");
  expect(within(preview()).getByRole("table")).toHaveTextContent("바람의 지도");
  press("칸 목록");
  expect(within(preview()).getByRole("list")).toHaveTextContent("책 제목");
});

test("종류를 바꾸면 그 종류의 템플릿이 나오고, 이름으로 찾을 수 있다", async () => {
  listed.push(doc({ _id: "d2", title: "행사 계획서" }));
  open();
  await shows("책 제목");
  press("문서");
  await shows("장소");
  expect(screen.queryByRole("button", { name: /독서 기록/ })).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "행사" } });
  expect(screen.queryByRole("button", { name: /^주간 회의록/ })).toBeNull();
  await waitFor(() => expect(mockAPI.RTemplate).toHaveBeenCalledWith({ params: { _id: "d2" } }));
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "없는 이름" } });
  expect(screen.getByText("찾는 템플릿이 없습니다.")).toBeInTheDocument();
});

test("전체에 공개된 것이 없으면 든 것이 있는 칸이 먼저 열린다", async () => {
  listed = [activity({ scope: "school", title: "우리 활동" })];
  open();
  await shows("책 제목");
  expect(screen.getByRole("button", { name: "아카데미" })).toHaveAttribute("aria-pressed", "true");
  press("내 템플릿");
  expect(screen.getByText("템플릿이 없습니다.")).toBeInTheDocument();
});

test("다른 언어로 만든 것은 「전체 언어」를 켜야 보인다", async () => {
  listed.push(activity({ _id: "a2", title: "Reading log", locale: "en" }));
  open();
  await shows("책 제목");
  expect(screen.queryByRole("button", { name: /Reading log/ })).toBeNull();
  fireEvent.click(screen.getByRole("checkbox", { name: "전체 언어" }));
  expect(screen.getByRole("button", { name: /Reading log/ })).toBeInTheDocument();
});

test("문서는 스타일을 골라 볼 수 있고, 고른 스타일의 글로 적용한다. 예시는 넘기지 않는다", async () => {
  const apply = jest.fn().mockResolvedValue(undefined);
  open({ tab: "doc", here: { kinds: ["boardPost"], apply } });
  await shows("장소: ");
  // 다른 학원이 만든 글일 수 있어 HTML 앱을 실행하지 않는다
  expect(preview().querySelector("article")).toHaveAttribute("data-runs", "false");
  press("적용");
  await waitFor(() => expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ _id: "d1" }), undefined));
  await waitFor(() => expect(screen.getByRole("button", { name: "적용" })).toBeEnabled());
  press("청람");
  press("적용");
  await waitFor(() => expect(apply).toHaveBeenCalledTimes(2));
  const content = apply.mock.calls[1][1];
  expect(wornOf(content)).toBe("indigo");
  expect(content).not.toContain("달빛관");
});

test("보드는 첫 모습과 담긴 활동·문서를 하나씩 볼 수 있다", async () => {
  listed = [{ ...activity({ _id: "b1", title: "학급 보드" }), kind: "board" }];
  open({ tab: "board" });
  await shows("학급 규칙");
  expect(preview()).toHaveTextContent("준비물 조사");
  press("준비물 조사");
  await shows("이름");
  press("학급 규칙");
  await shows("약속");
});

test("맡은 종류가 아니면 넣을 곳을 묻는다", async () => {
  const apply = jest.fn();
  open({ here: { kinds: ["boardPost"], apply } });
  await shows("책 제목");
  press("적용");
  expect(await screen.findByText("쓸 수 있는 보드가 없습니다.")).toBeInTheDocument();
  expect(apply).not.toHaveBeenCalled();
});

test("적용이 실패하면 알리고 창을 그대로 둔다", async () => {
  const { onClose } = open({ here: { kinds: ["boardActivity"], apply: jest.fn().mockRejectedValue(new Error("403")) } });
  await shows("책 제목");
  press("적용");
  await waitFor(() => expect(mockAlertError).toHaveBeenCalled());
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "적용" })).toBeEnabled();
});

test("메뉴는 서버가 준 권한대로다. 지우면 목록에서 빠지고, 지우기 전에 묻는다", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  mockAPI.DTemplate.mockResolvedValue({});
  const view = open({ here: { kinds: ["boardActivity"], apply: jest.fn() } });
  await shows("책 제목");
  expect(menu("독서 기록")).toEqual(["여러 보드에 적용", "사본 만들기", "내려받기"]);
  view.unmount();

  listed = [activity({ can: { edit: true, remove: true } })];
  open();
  await shows("책 제목");
  expect(menu("독서 기록")).toEqual(["사본 만들기", "수정", "내려받기", "삭제"]);
  fireEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
  expect(confirm).toHaveBeenCalledWith("「독서 기록」을(를) 삭제할까요?");
  expect(mockAPI.DTemplate).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  menu("독서 기록");
  fireEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
  await waitFor(() => expect(screen.getByText("템플릿이 없습니다.")).toBeInTheDocument());
  expect(mockAPI.DTemplate).toHaveBeenCalledWith({ params: { _id: "a1" } });
  confirm.mockRestore();
});

test("공유 주소로 열면 그 템플릿의 종류와 칸이 열린다", async () => {
  listed.push(doc({ _id: "d9", title: "우리 안내문", scope: "school" }));
  open({ templateId: "d9" });
  await shows("장소");
  expect(screen.getByRole("button", { name: "우리 안내문" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "아카데미" })).toHaveAttribute("aria-pressed", "true");
});

test("볼 수 없는 템플릿의 주소로 열면 알리고, 다른 템플릿은 고를 수 있다", async () => {
  open({ templateId: "gone" });
  expect(await screen.findByRole("alert")).toHaveTextContent("이 템플릿을 열 수 없습니다");
  fireEvent.click(screen.getByRole("button", { name: /독서 기록/ }));
  await shows("책 제목");
});

test("목록을 불러오지 못하면 다시 시도할 수 있다", async () => {
  mockAPI.RTemplates.mockRejectedValueOnce(new Error("offline"));
  open();
  fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
  await shows("책 제목");
});

test("학교 관리자가 아니면 양식과 양식 세트가 없다", async () => {
  mockUser = { _id: "me", auth: "member", schools: [] };
  open();
  await shows("책 제목");
  expect(within(screen.getByRole("group", { name: "종류" })).getAllByRole("button").map((one) => one.textContent)).toEqual(["활동", "문서", "보드"]);
});

test("소유자는 모든 종류를 보고, 적용과 공유 대신 사본을 만든다", async () => {
  mockUser = { _id: "root", auth: "owner" };
  open();
  await shows("책 제목");
  expect(within(screen.getByRole("group", { name: "종류" })).getAllByRole("button").map((one) => one.textContent)).toEqual(["활동", "문서", "보드", "양식", "양식 세트"]);
  for (const name of ["적용", "공유", "아카데미", "내 템플릿"]) expect(screen.queryByRole("button", { name })).toBeNull();
  press("문서");
  await shows("장소");
  press("사본 만들기");
  expect(await screen.findByRole("dialog", { name: "사본 만들기" })).toHaveTextContent("사본 주간 회의록 사본");
});

test("영어 화면에 한국어가 섞이지 않는다", async () => {
  await i18n.changeLanguage("en");
  listed = [activity({ title: "Reading log", locale: "en", createdByName: "Alex" })];
  PAYLOAD.boardActivity.fields[0].label = "Book title";
  open();
  await waitFor(() => expect(screen.getByRole("region")).toHaveTextContent("Book title"));
  expect(document.body.textContent).not.toMatch(/[가-힣]/);
  PAYLOAD.boardActivity.fields[0].label = "책 제목";
});
