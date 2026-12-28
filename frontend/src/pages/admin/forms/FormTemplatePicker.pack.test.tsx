/**
 * 양식 관리 화면 「템플릿」 창의 꾸러미 보기(#2791): 목록, 담긴 것, 미리 보기(들어갈 것·건너뛸 것), 적용, 만들기.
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
let mockCurrentSeason: { _id: string } | undefined;
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: { _id: "me", auth: "manager" },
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
/** 그 이름의 카드(이름은 소개 띠와 카드의 작은 미리 보기에도 나온다) */
const findCard = (title: string) =>
  waitFor(() => {
    const card = Array.from(
      document.querySelectorAll<HTMLElement>("button[data-template-id]"),
    ).find((one) => one.querySelector(".cardTitle")?.textContent === title);
    if (!card) throw new Error(`카드 없음: ${title}`);
    return card;
  });
const ALL_KINDS = ["timetable", "syllabus", "print", "pack"];
const openPack = async () => {
  fireEvent.click(await findCard("프로젝트 학교 방식"));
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
  expect(mockAPI.RTemplates).toHaveBeenLastCalledWith({
    query: { kind: ALL_KINDS, scope: ["private", "school"] },
  });
  expect(mockSeasonAPI.RSeasons).toHaveBeenCalledWith({
    query: { school: "school-oid" },
  });
  expect(mockAPI.CPreviewPack).toHaveBeenLastCalledWith({
    params: { _id: "p1" },
    data: { school: "school-oid", season: "s1", parts: ALL_PARTS },
  });
  // 미리 보기 안의 갈래들(첫 화면의 소개 띠와 묶음도 구역이라 미리 보기 안에서만 센다)
  expect(
    within(document.querySelector("section.detail") as HTMLElement)
      .getAllByRole("region")
      .map((el) => el.getAttribute("aria-label")),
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
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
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
    expect(screen.getByRole("button", { name: "적용" })).toBeDisabled(),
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
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  const summary = await screen.findByRole("alert");
  expect(summary).toHaveTextContent(
    "들어간 것 1 · 건너뛴 것 0 · 실패 1 · 남은 것 1",
  );
  expect(within(group("시간표")).getByText("실패")).toBeInTheDocument();
  expect(within(group("출력")).getByText("남음")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "적용" })).toBeEnabled();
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
  fireEvent.click(await findCard("프로젝트 학교 방식"));
  await screen.findByText("들어갈 것 0 · 건너뛸 것 1");
  expect(screen.getByRole("button", { name: "적용" })).toBeDisabled();
});

test("미리 보기를 불러오지 못하면 알리고 적용을 막는다", async () => {
  mockAPI.CPreviewPack.mockRejectedValue(new Error("403"));
  setup();
  fireEvent.click(await findCard("프로젝트 학교 방식"));
  expect(
    await screen.findByText("미리 보기를 불러오지 못했습니다."),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "적용" })).toBeDisabled();
  // 담긴 것은 그대로 보인다
  expect(within(group("기록 양식")).getByText("인적 사항")).toBeInTheDocument();
});

test("꾸러미 만들기: 지금 학교의 설정을 읽어 창을 열고, 저장하면 목록을 다시 읽는다", async () => {
  mockAPI.CPackTemplate.mockResolvedValue({ template: { ...pack, _id: "p2" } });
  setup();
  await findCard("프로젝트 학교 방식");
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

test("꾸러미를 고르거나 만들지 않으면 학기를 읽지 않는다. 「양식 세트 만들기」는 늘 위쪽에 있다", async () => {
  mockAPI.RTemplates.mockResolvedValue({ templates: [] });
  setup();
  await waitFor(() =>
    expect(mockAPI.RTemplates).toHaveBeenCalledWith({
      query: { kind: ALL_KINDS, scope: ["private", "school"] },
    }),
  );
  expect(await screen.findByText("템플릿이 없습니다.")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "양식 세트 만들기" }),
  ).toBeEnabled();
  expect(mockSeasonAPI.RSeasons).not.toHaveBeenCalled();
});

test("첫 화면 맨 위에 꾸러미를 크게 소개한다: 「담긴 것 보기」를 누르면 그 꾸러미의 미리 보기가 열린다", async () => {
  setup();
  await findCard("프로젝트 학교 방식");
  const hero = document.querySelector("section.hero") as HTMLElement;
  expect(within(hero).getByRole("heading").textContent).toBe(
    "프로젝트 학교 방식",
  );
  fireEvent.click(within(hero).getByRole("button", { name: "담긴 것 보기" }));
  await screen.findByText("들어갈 것 4 · 건너뛸 것 2");
  expect(mockSeasonAPI.RSeasons).toHaveBeenCalledTimes(1);
});
