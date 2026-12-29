/** 「적용」 창: 보드 여러 곳에 넣고 결과를 보드마다 남긴다. 보드·양식은 이름을 정해 만들고, 끝나면 「열기」가 나온다. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ApplyDialog from "./ApplyDialog";

const mockAPI = { CApplyTemplate: jest.fn(), RTemplate: jest.fn(), CPreviewPack: jest.fn(), CApplyPack: jest.fn() };
const mockRBoards = jest.fn();
const mockRForms = jest.fn();
const mockUPost = jest.fn();
const mockNavigate = jest.fn();
const mockAlertError = jest.fn();
jest.mock("hooks/useTemplateAPI", () => ({ __esModule: true, default: () => mockAPI }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ BoardAPI: { RBoards: mockRBoards }, FormAPI: { RForms: mockRForms }, PostAPI: { UPost: mockUPost }, SeasonAPI: { RSeasons: async () => ({ seasons: [{ _id: "t1", year: "2031학년도", term: "1학기" }] }) } }),
  ALERT_ERROR: (err: unknown) => mockAlertError(err),
}));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => mockNavigate }));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentUser: { _id: "me", userId: "jiwoo", auth: "member", schools: [] }, currentSchool: { _id: "s1" }, currentSeason: { _id: "t1" }, currentRegistration: { role: "teacher", season: "t1" } }),
}));

const board = (id: string, name: string, role?: string) => ({ _id: id, name, school: "s1", altBoardRole: role ? { me: role } : {} });
const template = (kind: string, title = "독서 기록") => ({ _id: "tpl", kind, title, version: 1, academyId: "ac", scope: "global" }) as any;
const open = (one: any, content?: string) => {
  const onUsed = jest.fn();
  const onClose = jest.fn();
  render(<ApplyDialog template={one} content={content} onUsed={onUsed} onClose={onClose} />);
  return { onUsed, onClose };
};
const check = async (name: RegExp) => fireEvent.click(await screen.findByRole("checkbox", { name }));
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const row = (name: string) => within(screen.getByText(name).closest("li") as HTMLElement);

beforeEach(() => {
  jest.clearAllMocks();
  mockRBoards.mockResolvedValue({ boards: [board("b1", "1반", "admin"), board("b2", "2반", "writer"), board("b3", "남의 보드")] });
  mockRForms.mockResolvedValue({ forms: [] });
});

test("쓸 수 있는 보드만 고를 수 있고, 일부가 실패하면 어디에 들어갔는지 보인다. 다시 누르면 실패한 보드에만 넣는다", async () => {
  let fails = true;
  mockAPI.CApplyTemplate.mockImplementation(async ({ data }: any) => {
    if (data.board === "b2" && fails) throw new Error("x");
    return { form: { _id: `made-${data.board}` }, people: { restored: 0, missing: data.board === "b1" ? 2 : 0 } };
  });
  const { onUsed } = open(template("boardActivity"));
  expect(screen.getByRole("button", { name: "적용" })).toBeDisabled();
  await check(/1반/);
  await check(/2반/);
  expect(screen.queryByText("남의 보드")).toBeNull();
  press("적용");
  expect(await screen.findByRole("alert")).toHaveTextContent("2개 보드 중 1개에는 넣지 못했습니다");
  expect(mockAPI.CApplyTemplate).toHaveBeenCalledWith({ params: { _id: "tpl" }, data: { board: "b1", season: "t1" } });
  expect(onUsed).toHaveBeenLastCalledWith(1);
  expect(row("2반").queryByRole("button", { name: "열기" })).toBeNull();

  fails = false;
  mockAPI.CApplyTemplate.mockClear();
  press("적용");
  expect(await screen.findByRole("status")).toHaveTextContent("2개 보드에 넣었습니다");
  expect(mockAPI.CApplyTemplate).toHaveBeenCalledTimes(1);
  expect(mockAPI.CApplyTemplate.mock.calls[0][0].data.board).toBe("b2");
  fireEvent.click(row("2반").getByRole("button", { name: "열기" }));
  expect(mockNavigate).toHaveBeenCalledWith(expect.stringMatching(/^\/boards\/b2.*form=made-b2/));
});

test("스타일을 고른 문서는 생긴 초안의 글을 그 스타일로 바꾼다", async () => {
  mockAPI.CApplyTemplate.mockResolvedValue({ post: { _id: "p1" } });
  mockUPost.mockResolvedValue({ post: { _id: "p1" } });
  const { onUsed } = open(template("boardPost"), "스타일을 입은 글");
  await check(/1반/);
  press("적용");
  await waitFor(() => expect(onUsed).toHaveBeenCalledWith(1));
  expect(mockUPost).toHaveBeenCalledWith({ params: { _id: "p1" }, data: { content: "스타일을 입은 글" } });
});

test("스타일을 입히지 못해도 생긴 초안은 그대로 두고 알린다", async () => {
  mockAPI.CApplyTemplate.mockResolvedValue({ post: { _id: "p1" } });
  mockUPost.mockRejectedValue(new Error("x"));
  open(template("boardPost"), "글");
  await check(/1반/);
  press("적용");
  expect(await screen.findByRole("status")).toHaveTextContent("1개 보드에 넣었습니다");
  expect(mockAlertError).toHaveBeenCalled();
});

test("보드는 이름을 정해 새로 만들고, 끝나면 연다", async () => {
  mockAPI.CApplyTemplate.mockResolvedValue({ board: { _id: "new" } });
  const { onUsed } = open(template("board", "학급 보드"));
  fireEvent.change(screen.getByLabelText("이름"), { target: { value: "3학년 1반" } });
  press("적용");
  fireEvent.click(await screen.findByRole("button", { name: "열기" }));
  expect(mockAPI.CApplyTemplate).toHaveBeenCalledWith({ params: { _id: "tpl" }, data: { school: "s1", title: "3학년 1반", season: "t1" } });
  expect(mockNavigate).toHaveBeenCalledWith("/boards/new");
  expect(onUsed).toHaveBeenCalledWith(1);
});

test("양식은 같은 이름이 있으면 겹치지 않는 이름을 붙인다", async () => {
  mockRForms.mockResolvedValue({ forms: [{ title: "주 5일", type: "timetable" }] });
  mockAPI.CApplyTemplate.mockResolvedValue({ form: { _id: "f" } });
  open(template("timetable", "주 5일"));
  press("적용");
  await screen.findByRole("button", { name: "열기" });
  expect(mockAPI.CApplyTemplate.mock.calls[0][0].data).toEqual({ title: "주 5일 (가져옴)" });
});

test("보드 목록을 불러오지 못하면 알린다", async () => {
  mockRBoards.mockRejectedValue(new Error("x"));
  open(template("boardActivity"));
  await waitFor(() => expect(mockAlertError).toHaveBeenCalled());
  expect(screen.getByText("쓸 수 있는 보드가 없습니다.")).toBeInTheDocument();
});
