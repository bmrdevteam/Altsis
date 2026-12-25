import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import FormTemplatePicker from "./FormTemplatePicker";

const mockAPI = {
  RTemplates: jest.fn(),
  RTemplate: jest.fn(),
  CTemplate: jest.fn(),
  CApplyTemplate: jest.fn(),
  DTemplate: jest.fn(),
  UTemplate: jest.fn(),
};
let mockUser: any;
const mockAlertError = jest.fn();
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockAPI,
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ SchoolAPI: {}, SeasonAPI: {} }),
  ALERT_ERROR: (err: unknown) => mockAlertError(err),
}));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: mockUser,
    currentSchool: { _id: "school-oid", schoolId: "nowhs" },
  }),
}));

const template = (over: Record<string, unknown> = {}) => ({
  _id: "t1",
  kind: "print",
  title: "생활기록부",
  version: 1,
  academyId: "ac",
  scope: "school",
  createdBy: "me",
  createdByName: "김교사",
  can: { edit: true, remove: true },
  ...over,
});

const payload = {
  type: "print",
  title: "생활기록부",
  data: [{ id: "p1", type: "paragraph", data: { text: "학교생활기록부" } }],
};

/** 그 이름의 카드(이름은 카드의 작은 미리 보기와 미리 보기 제목에도 나온다) */
const findCard = (title: string) =>
  waitFor(() => {
    const card = Array.from(
      document.querySelectorAll<HTMLElement>("button[data-template-id]"),
    ).find((one) => one.querySelector(".cardTitle")?.textContent === title);
    if (!card) throw new Error(`카드 없음: ${title}`);
    return card;
  });

const setup = (
  props: Partial<React.ComponentProps<typeof FormTemplatePicker>> = {},
) => {
  const onApplied = jest.fn();
  const onClose = jest.fn();
  const loadForms = jest.fn().mockResolvedValue([]);
  render(
    <FormTemplatePicker
      initialKind="print"
      loadForms={loadForms}
      onApplied={onApplied}
      onClose={onClose}
      {...props}
    />,
  );
  return { onApplied, onClose, loadForms };
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { _id: "me", auth: "manager" };
  mockAPI.RTemplates.mockResolvedValue({ templates: [template()] });
  mockAPI.RTemplate.mockResolvedValue({ template: { ...template(), payload } });
  mockAPI.CApplyTemplate.mockImplementation(async ({ data }: any) => ({
    form: { _id: "f1", title: data.title, type: "print" },
  }));
  mockAPI.DTemplate.mockResolvedValue({});
});

test("종류(시간표·강의계획서·출력·꾸러미)를 한 번에 읽어 종류마다 묶어 보여 주고, 열려 있던 탭의 종류가 맨 앞에 온다", async () => {
  mockAPI.RTemplates.mockResolvedValue({
    templates: [
      template({ _id: "t2", kind: "timetable", title: "주 5일 7교시" }),
      template(),
    ],
  });
  setup();
  await findCard("생활기록부");
  expect(mockAPI.RTemplates).toHaveBeenLastCalledWith({
    query: {
      kind: ["timetable", "syllabus", "print", "pack"],
      scope: ["private", "school"],
    },
  });
  const sections = () =>
    Array.from(document.querySelectorAll("section.section")).map((section) => [
      section.querySelector("h3")?.textContent,
      within(section as HTMLElement)
        .getAllByRole("button")
        .map((card) => card.querySelector(".cardTitle")?.textContent),
    ]);
  expect(sections()).toEqual([
    ["출력", ["생활기록부"]],
    ["시간표", ["주 5일 7교시"]],
  ]);
});

test("고르면 본문을 미리 보고, 출력 양식을 적용하면 지금 학교의 _id를 보낸다", async () => {
  const { onApplied, loadForms } = setup();
  fireEvent.click(await findCard("생활기록부"));
  expect(await screen.findByText("학교생활기록부")).toBeInTheDocument();
  expect(mockAPI.RTemplate).toHaveBeenCalledWith({ params: { _id: "t1" } });

  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  await waitFor(() => expect(onApplied).toHaveBeenCalled());
  expect(loadForms).toHaveBeenCalled();
  expect(mockAPI.CApplyTemplate).toHaveBeenCalledWith({
    params: { _id: "t1" },
    data: { title: "생활기록부", school: "school-oid" },
  });
  expect(onApplied).toHaveBeenCalledWith(
    expect.objectContaining({ title: "생활기록부" }),
    "print",
  );
});

test("같은 종류에 같은 이름이 있으면 파일 올리기와 같은 규칙으로 겹치지 않는 이름을 붙인다", async () => {
  const { onApplied } = setup({
    loadForms: jest.fn().mockResolvedValue([
      { title: "생활기록부", type: "print" },
      { title: "생활기록부 (가져옴)", type: "print" },
      { title: "생활기록부 (가져옴 2)", type: "timetable" },
    ]),
  });
  fireEvent.click(await findCard("생활기록부"));
  await screen.findByText("학교생활기록부");
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  await waitFor(() => expect(onApplied).toHaveBeenCalled());
  expect(mockAPI.CApplyTemplate.mock.calls[0][0].data).toEqual({
    title: "생활기록부 (가져옴 2)",
    school: "school-oid",
  });
});

test("시간표를 적용할 때는 학교를 보내지 않는다", async () => {
  mockAPI.RTemplates.mockResolvedValue({
    templates: [template({ kind: "timetable", title: "주 5일 7교시" })],
  });
  const { onApplied } = setup({ initialKind: "timetable" });
  fireEvent.click(await findCard("주 5일 7교시"));
  await screen.findByText("학교생활기록부");
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  await waitFor(() => expect(onApplied).toHaveBeenCalled());
  expect(mockAPI.CApplyTemplate.mock.calls[0][0].data).toEqual({
    title: "주 5일 7교시",
  });
});

test("적용이 실패하면 창을 그대로 두고 알린다", async () => {
  mockAPI.CApplyTemplate.mockRejectedValue(new Error("409"));
  const { onApplied } = setup();
  fireEvent.click(await findCard("생활기록부"));
  await screen.findByText("학교생활기록부");
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  await waitFor(() => expect(mockAlertError).toHaveBeenCalled());
  expect(onApplied).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "적용" })).toBeEnabled();
});

test("지울 수 있는 템플릿(내가 만든 것)은 한 번 더 눌러 지운다", async () => {
  setup();
  fireEvent.click(await findCard("생활기록부"));
  fireEvent.click(screen.getByRole("button", { name: "삭제" }));
  expect(mockAPI.DTemplate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "삭제 확인" }));
  await waitFor(() =>
    expect(mockAPI.DTemplate).toHaveBeenCalledWith({ params: { _id: "t1" } }),
  );
  await waitFor(() => expect(screen.queryByText("생활기록부")).toBeNull());
});

test("지울 수 없는 템플릿(남이 만든 것)에는 삭제 단추가 없다", async () => {
  mockAPI.RTemplates.mockResolvedValue({
    templates: [
      template({
        createdBy: "someone-else",
        can: { edit: false, remove: false },
      }),
    ],
  });
  setup();
  fireEvent.click(await findCard("생활기록부"));
  await screen.findByText("학교생활기록부");
  expect(screen.queryByRole("button", { name: "삭제" })).toBeNull();
});

test("작성자의 「수정」(#2818): 내용 바꾸기를 켜면 같은 종류의 양식만 고를 수 있고, 고른 양식의 _id를 보낸다", async () => {
  mockAPI.UTemplate.mockResolvedValue({
    template: { ...template(), revision: 2 },
  });
  const loadForms = jest.fn().mockResolvedValue([
    { _id: "f-print", title: "새 생활기록부", type: "print" },
    { _id: "f-old", title: "보관한 양식", type: "print", archived: true },
    { _id: "f-time", title: "주 4일 시간표", type: "timetable" },
  ]);
  setup({ loadForms });
  fireEvent.click(await findCard("생활기록부"));
  fireEvent.click(await screen.findByRole("button", { name: "수정" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "내용 바꾸기" }));
  const select = await screen.findByRole("combobox", {
    name: "담을 것 고르기",
  });
  expect(
    within(select)
      .getAllByRole("option")
      .map((option) => option.textContent),
  ).toEqual(["담을 것 고르기", "새 생활기록부"]);
  // 고르기 전에는 저장할 수 없다
  const save = screen.getByRole("button", { name: "저장" });
  expect(save).toBeDisabled();
  fireEvent.change(select, { target: { value: "f-print" } });
  fireEvent.click(save);
  await waitFor(() => expect(mockAPI.UTemplate).toHaveBeenCalled());
  expect(mockAPI.UTemplate.mock.calls[0][0]).toMatchObject({
    params: { _id: "t1" },
    data: { title: "생활기록부", scope: "school", source: "f-print" },
  });
  expect(mockAPI.UTemplate.mock.calls[0][0].data).not.toHaveProperty(
    "category",
  );
});
