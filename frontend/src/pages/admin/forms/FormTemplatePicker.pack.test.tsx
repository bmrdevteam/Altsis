/**
 * 양식 관리 화면 「템플릿」 창의 양식 세트(#2791): 담긴 것을 보고, 「적용」에서 들어갈 것·건너뛸 것을 확인해 넣는다. 만들기도 여기서 한다.
 */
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
  CPackTemplate: jest.fn(),
  CPreviewPack: jest.fn(),
  CApplyPack: jest.fn(),
  DTemplate: jest.fn(),
};
const mockSchoolAPI = { RSchool: jest.fn() };
const mockSeasonAPI = { RSeasons: jest.fn() };
const mockAlertError = jest.fn();
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockAPI,
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ SchoolAPI: mockSchoolAPI, SeasonAPI: mockSeasonAPI }),
  ALERT_ERROR: (err: unknown) => mockAlertError(err),
}));
jest.mock("hooks/useAppNavigate", () => ({
  useAppNavigate: () => jest.fn(),
}));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "" }));
let mockCurrentSeason: { _id: string } | undefined;
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: {
      _id: "me",
      auth: "manager",
      schools: [{ school: "school-oid", schoolAuth: "manager" }],
    },
    currentSchool: { _id: "school-oid", schoolId: "nowhs" },
    currentSeason: mockCurrentSeason,
  }),
}));

const pack = {
  _id: "p1",
  kind: "pack",
  title: "프로젝트 학교 방식",
  version: 1,
  academyId: "ac",
  scope: "school",
  createdBy: "me",
  createdByName: "김교사",
};
const payload = {
  pack: "프로젝트 학교 방식",
  formArchive: [{ label: "학적 등록" }, { label: "인적 사항" }],
  formEvaluation: [{ label: "자기평가" }],
  forms: [
    { type: "timetable", title: "주 4일 시간표" },
    { type: "print", title: "생활기록부" },
  ],
};
const ALL_PARTS = [
  "formArchive",
  "formEvaluation",
  "timetable",
  "syllabus",
  "print",
];
const planItems = [
  { part: "formArchive", name: "학적 등록", action: "add" },
  { part: "formArchive", name: "인적 사항", action: "skip", reason: "exists" },
  { part: "formEvaluation", name: "자기평가", action: "add" },
  { part: "timetable", name: "주 4일 시간표", action: "add" },
  {
    part: "seasonTimetable",
    name: "주 4일 시간표",
    action: "skip",
    reason: "assigned",
  },
  { part: "print", name: "생활기록부", action: "add" },
];
const planOf = (data: any) => ({
  school: { _id: data.school },
  season: data.season ? { _id: data.season } : null,
  items: planItems
    .filter((item) =>
      data.parts.includes(
        item.part.replace(/^season(.)/, (_m, c) => c.toLowerCase()),
      ),
    )
    .map((item) =>
      item.part === "formEvaluation" && !data.season
        ? { ...item, action: "skip", reason: "noSeason" }
        : item,
    ),
});

const setup = () => {
  const onApplied = jest.fn();
  const onClose = jest.fn();
  const loadForms = jest.fn().mockResolvedValue([
    { _id: "f-print", title: "생활기록부", type: "print" },
    { _id: "f-old", title: "옛 양식", type: "print", archived: true },
    { _id: "f-time", title: "주 4일 시간표", type: "timetable" },
  ]);
  render(
    <FormTemplatePicker
      initialKind="print"
      loadForms={loadForms}
      onApplied={onApplied}
      onClose={onClose}
    />,
  );
  return { onApplied, onClose, loadForms };
};
/** 템플릿 창에서 「양식 세트」 갈래로 */
const openTab = async () => {
  fireEvent.click(screen.getByRole("button", { name: "양식 세트" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "적용" })).toBeEnabled(),
  );
};
/** 「적용」 창(들어갈 것을 먼저 보인다). 뒤의 템플릿 창에도 「적용」이 있어 창 안에서 찾는다 */
const openDialog = async () => {
  await openTab();
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  await screen.findByRole("region", { name: "기록 양식" });
};
const applyButton = () =>
  screen.getAllByRole("button", { name: "적용" }).pop() as HTMLElement;
const openPack = async () => {
  await openDialog();
  await screen.findByText("들어갈 것 4 · 건너뛸 것 2");
};
const group = (name: string) => screen.getByRole("region", { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockCurrentSeason = { _id: "s1" };
  jest.spyOn(window, "alert").mockImplementation(() => {});
  mockAPI.RTemplates.mockResolvedValue({ templates: [pack] });
  mockAPI.RTemplate.mockResolvedValue({ template: { ...pack, payload } });
  mockAPI.CPreviewPack.mockImplementation(async ({ data }: any) => ({
    plan: planOf(data),
  }));
  mockSeasonAPI.RSeasons.mockResolvedValue({
    seasons: [
      {
        _id: "s2",
        year: "2031학년도",
        term: "2학기",
        formEvaluation: [{ label: "세특" }],
      },
      {
        _id: "s1",
        year: "2031학년도",
        term: "1학기",
        formEvaluation: [{ label: "자기평가" }],
      },
    ],
  });
  mockSchoolAPI.RSchool.mockResolvedValue({
    school: { _id: "school-oid", formArchive: [{ label: "학적 등록" }] },
  });
});

test("꾸러미를 고르면 담긴 것과, 지금 학교·학기에 들어갈 것·건너뛸 것을 보여 준다", async () => {
  setup();
  await openPack();
  expect(mockSeasonAPI.RSeasons).toHaveBeenCalledWith({
    query: { school: "school-oid" },
  });
  expect(mockAPI.CPreviewPack).toHaveBeenLastCalledWith({
    params: { _id: "p1" },
    data: { school: "school-oid", season: "s1", parts: ALL_PARTS },
  });
  expect(
    screen
      .getAllByRole("region")
      .map((el) => el.getAttribute("aria-label"))
      .filter((name) => name !== "미리 보기"),
  ).toEqual(["기록 양식", "평가 항목", "시간표", "출력"]);
  expect(within(group("기록 양식")).getByText("넣기")).toBeInTheDocument();
  expect(
    within(group("기록 양식")).getByText("건너뛰기 · 이미 있음"),
  ).toBeInTheDocument();
  expect(
    within(group("시간표")).getByText("학기에 지정: 주 4일 시간표"),
  ).toBeInTheDocument();
  expect(
    within(group("시간표")).getByText("건너뛰기 · 이미 지정됨"),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("학기")).toHaveValue("s1");
  // 미리 보기만으로는 적용하지 않는다
  expect(mockAPI.CApplyPack).not.toHaveBeenCalled();
});

test("지금 학기가 이 학교의 학기가 아니면 가장 최근 학기로 시작한다", async () => {
  mockCurrentSeason = undefined;
  setup();
  await openPack();
  expect(screen.getByLabelText("학기")).toHaveValue("s2");
  expect(mockAPI.CPreviewPack).toHaveBeenLastCalledWith({
    params: { _id: "p1" },
    data: { school: "school-oid", season: "s2", parts: ALL_PARTS },
  });
});

test("학기를 바꾸거나 갈래를 끄면 미리 보기를 다시 불러온다", async () => {
  setup();
  await openPack();
  fireEvent.change(screen.getByLabelText("학기"), { target: { value: "" } });
  expect(
    await screen.findByText("들어갈 것 3 · 건너뛸 것 3"),
  ).toBeInTheDocument();
  expect(
    within(group("평가 항목")).getByText("건너뛰기 · 학기 없음"),
  ).toBeInTheDocument();

  fireEvent.click(within(group("출력")).getByRole("checkbox"));
  expect(
    await screen.findByText("들어갈 것 2 · 건너뛸 것 3"),
  ).toBeInTheDocument();
  expect(mockAPI.CPreviewPack).toHaveBeenLastCalledWith({
    params: { _id: "p1" },
    data: {
      school: "school-oid",
      season: undefined,
      parts: ["formArchive", "formEvaluation", "timetable", "syllabus"],
    },
  });
  // 끈 갈래는 담긴 이름만 보인다
  expect(within(group("출력")).getByText("생활기록부")).toBeInTheDocument();
  expect(within(group("출력")).queryByText("넣기")).toBeNull();
});

test("적용하면 창을 닫지 않고 결과(들어간 것·건너뛴 것)를 보여 주며, 뒤의 양식 목록을 다시 읽는다", async () => {
  mockAPI.CApplyPack.mockImplementation(async ({ data }: any) => {
    const plan = planOf(data);
    return {
      result: {
        ...plan,
        complete: true,
        items: plan.items.map((item) => ({
          ...item,
          status: item.action === "add" ? "done" : "skipped",
        })),
      },
    };
  });
  const { onApplied, onClose, loadForms } = setup();
  await openPack();
  fireEvent.click(applyButton());
  expect(
    await screen.findByText("들어간 것 4 · 건너뛴 것 2"),
  ).toBeInTheDocument();
  expect(mockAPI.CApplyPack).toHaveBeenCalledWith({
    params: { _id: "p1" },
    data: { school: "school-oid", season: "s1", parts: ALL_PARTS },
  });
  expect(
    within(group("기록 양식")).getByText("건너뜀 · 이미 있음"),
  ).toBeInTheDocument();
  expect(within(group("기록 양식")).getByText("넣음")).toBeInTheDocument();
  expect(loadForms).toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(onApplied).not.toHaveBeenCalled();
  // 다 들어갔으면 다시 적용할 것이 없다
  await waitFor(() =>
    expect(applyButton()).toBeDisabled(),
  );
});

test("도중에 실패한 결과는 어디까지 들어갔는지 보여 주고, 다시 적용할 수 있다", async () => {
  mockAPI.CApplyPack.mockResolvedValue({
    result: {
      school: { _id: "school-oid" },
      season: { _id: "s1" },
      complete: false,
      failed: { part: "timetable" },
      items: [
        {
          part: "formArchive",
          name: "학적 등록",
          action: "add",
          status: "done",
        },
        {
          part: "timetable",
          name: "주 4일 시간표",
          action: "add",
          status: "failed",
        },
        { part: "print", name: "생활기록부", action: "add", status: "pending" },
      ],
    },
  });
  setup();
  await openPack();
  fireEvent.click(applyButton());
  const summary = await screen.findByRole("alert");
  expect(summary).toHaveTextContent(
    "들어간 것 1 · 건너뛴 것 0 · 실패 1 · 남은 것 1",
  );
  expect(within(group("시간표")).getByText("실패")).toBeInTheDocument();
  expect(within(group("출력")).getByText("남음")).toBeInTheDocument();
  expect(applyButton()).toBeEnabled();
});

test("들어갈 것이 없으면 적용할 수 없다", async () => {
  mockAPI.CPreviewPack.mockResolvedValue({
    plan: {
      school: { _id: "school-oid" },
      season: null,
      items: [
        {
          part: "formArchive",
          name: "학적 등록",
          action: "skip",
          reason: "exists",
        },
      ],
    },
  });
  setup();
  await openDialog();
  await screen.findByText("들어갈 것 0 · 건너뛸 것 1");
  expect(applyButton()).toBeDisabled();
});

test("미리 보기를 불러오지 못하면 알리고 적용을 막는다", async () => {
  mockAPI.CPreviewPack.mockRejectedValue(new Error("403"));
  setup();
  await openDialog();
  expect(
    await screen.findByText("미리 보기를 불러오지 못했습니다."),
  ).toBeInTheDocument();
  expect(applyButton()).toBeDisabled();
  // 담긴 것은 그대로 보인다
  expect(within(group("기록 양식")).getByText("인적 사항")).toBeInTheDocument();
});

test("꾸러미 만들기: 지금 학교의 설정을 읽어 창을 열고, 저장하면 목록을 다시 읽는다", async () => {
  mockAPI.CPackTemplate.mockResolvedValue({ template: { ...pack, _id: "p2" } });
  setup();
  await openTab();
  const listed = mockAPI.RTemplates.mock.calls.length;
  fireEvent.click(
    await screen.findByRole("button", { name: "양식 세트 만들기" }),
  );
  const dialogTitle = await screen.findByLabelText("이름");
  expect(mockSchoolAPI.RSchool).toHaveBeenCalledWith({
    params: { _id: "school-oid" },
  });
  // 보관된 양식은 고를 수 없다
  expect(screen.queryByText("옛 양식")).toBeNull();

  fireEvent.change(dialogTitle, { target: { value: "새 꾸러미" } });
  fireEvent.click(screen.getByRole("checkbox", { name: /학적 등록/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: /생활기록부/ }));
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(mockAPI.CPackTemplate).toHaveBeenCalled());
  expect(mockAPI.CPackTemplate.mock.calls[0][0].data).toEqual({
    title: "새 꾸러미",
    scope: "private",
    school: "school-oid",
    season: undefined,
    formArchive: ["학적 등록"],
    formEvaluation: [],
    forms: ["f-print"],
  });
  await waitFor(() =>
    expect(mockAPI.RTemplates.mock.calls.length).toBe(listed + 1),
  );
  expect(screen.queryByLabelText("이름")).toBeNull();
});

test("넣기 전에는 학기를 읽지 않는다. 「양식 세트 만들기」는 그 갈래의 위쪽에만 있다", async () => {
  mockAPI.RTemplates.mockResolvedValue({ templates: [] });
  setup();
  expect(await screen.findByText("템플릿이 없습니다.")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "양식 세트 만들기" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "양식 세트" }));
  expect(
    screen.getByRole("button", { name: "양식 세트 만들기" }),
  ).toBeEnabled();
  expect(mockSeasonAPI.RSeasons).not.toHaveBeenCalled();
});

test("고르면 담긴 양식을 하나씩 그려 보고, 「담긴 것」에서 전부 본다", async () => {
  setup();
  await openTab();
  const preview = screen.getByRole("region", { name: "미리 보기" });
  fireEvent.click(screen.getByRole("button", { name: "담긴 것" }));
  expect(within(preview).getAllByRole("listitem").length).toBeGreaterThan(0);
  expect(preview).toHaveTextContent("학적 등록");
  expect(screen.getByRole("button", { name: "생활기록부" })).toBeInTheDocument();
});
