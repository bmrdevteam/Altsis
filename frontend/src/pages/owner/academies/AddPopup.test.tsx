/**
 * 학원 추가 창(#2798): 시작 양식을 골라 만들면 그 값을 함께 보내고, 결과(들어간 것 · 실패한 것)를 보여 준다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import i18n from "i18n";
import AddPopup from "./AddPopup";

const mockApi = {
  RTemplates: jest.fn(),
  RTemplate: jest.fn(),
  CAcademyWithStarter: jest.fn(),
};
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockApi,
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
}));

const PACK = {
  _id: "p1",
  kind: "pack",
  title: "프로젝트 학교 방식",
  scope: "global",
  version: 1,
  academyId: "bmr",
};
const ACADEMY = {
  academyId: "saebom",
  academyName: "새봄학원",
  adminId: "saebomAdmin",
  adminName: "새봄관리자",
};

let container: HTMLDivElement;
let root: Root;
let alerts: string[];
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).SUCCESS_MESSAGE = "ok";

beforeEach(async () => {
  alerts = [];
  jest.spyOn(window, "alert").mockImplementation((text?: string) => {
    alerts.push(String(text));
  });
  mockApi.RTemplates.mockReset().mockResolvedValue({ templates: [PACK] });
  mockApi.RTemplate.mockReset().mockResolvedValue({
    template: {
      ...PACK,
      payload: {
        formArchive: [{ label: "학적 등록" }],
        forms: [{ type: "print", title: "생활기록부" }],
      },
    },
  });
  mockApi.CAcademyWithStarter.mockReset().mockResolvedValue({
    academy: ACADEMY,
    admin: { password: "pw-once" },
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <AddPopup setPopupActive={jest.fn()} setIsLoading={jest.fn()} />,
    );
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

const type = (el: HTMLInputElement | null | undefined, value: string) => {
  if (!el) throw new Error("input not found");
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )!.set!;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const inputOf = (label: string) =>
  Array.from(container.querySelectorAll("label"))
    .find((one) => (one.textContent || "").replace("*", "") === label)
    ?.parentElement?.querySelector("input");
const click = async (el: Element | undefined | null) => {
  if (!el) throw new Error("element not found");
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};
const byText = (text: string) =>
  Array.from(container.querySelectorAll("button, [role=button], div")).find(
    (one) => one.textContent === text && one.children.length === 0,
  );
const fillAcademy = () => {
  type(inputOf("아카데미 ID"), ACADEMY.academyId);
  type(inputOf("아카데미 이름"), ACADEMY.academyName);
  type(inputOf("관리자 ID"), ACADEMY.adminId);
  type(inputOf("관리자 이름"), ACADEMY.adminName);
};

describe("학원 추가", () => {
  it("빈 학원으로 만들면 시작 양식을 보내지 않는다", async () => {
    fillAcademy();
    await click(byText("생성"));
    expect(mockApi.CAcademyWithStarter).toHaveBeenCalledWith({
      data: {
        ...ACADEMY,
        email: undefined,
        tel: undefined,
        starter: undefined,
      },
    });
    expect(container.textContent).toContain("pw-once");
    expect(container.textContent).not.toContain("시작 양식 ·");
  });

  it("꾸러미를 고르면 고른 갈래와 첫 학교·학기를 함께 보낸다. 학교 칸을 비우면 학원의 ID·이름이다", async () => {
    fillAcademy();
    await click(
      Array.from(container.querySelectorAll('[role="radio"]')).find(
        (one) => one.textContent === PACK.title,
      ),
    );
    await click(container.querySelectorAll('input[type="checkbox"]')[1]);
    await click(byText("생성"));
    const { starter } = mockApi.CAcademyWithStarter.mock.calls[0][0].data;
    expect(starter).toMatchObject({
      template: "p1",
      parts: ["formArchive", "formEvaluation", "timetable", "syllabus"],
      school: { schoolId: "saebom", schoolName: "새봄학원" },
      season: { term: "1학기" },
    });
  });

  it("학원은 만들어졌는데 꾸러미 적용이 실패했으면 관리자 비밀번호와 함께 실패한 항목을 보여 준다", async () => {
    mockApi.CAcademyWithStarter.mockResolvedValue({
      academy: ACADEMY,
      admin: { password: "pw-once" },
      starter: {
        template: { _id: "p1", title: PACK.title },
        school: { _id: "s", schoolId: "saebom", schoolName: "새봄학원" },
        season: { _id: "t", year: "2031학년도", term: "1학기" },
        result: {
          school: { _id: "s" },
          season: { _id: "t" },
          complete: false,
          failed: { part: "print" },
          items: [
            {
              part: "formArchive",
              name: "학적 등록",
              action: "add",
              status: "done",
            },
            {
              part: "print",
              name: "생활기록부",
              action: "add",
              status: "failed",
            },
          ],
        },
      },
    });
    fillAcademy();
    await click(
      Array.from(container.querySelectorAll('[role="radio"]')).find(
        (one) => one.textContent === PACK.title,
      ),
    );
    await click(byText("생성"));
    expect(container.textContent).toContain("pw-once");
    expect(container.textContent).toContain(`시작 양식 · ${PACK.title}`);
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      "들어간 것 1 · 건너뛴 것 0 · 실패 1",
    );
    expect(container.textContent).toContain("생활기록부실패");
  });

  it("결과 없이 멈췄으면 어디서 멈췄는지 알린다", async () => {
    mockApi.CAcademyWithStarter.mockResolvedValue({
      academy: ACADEMY,
      admin: { password: "pw-once" },
      starter: {
        template: { _id: "p1", title: PACK.title },
        school: null,
        season: null,
        stoppedAt: "school",
      },
    });
    fillAcademy();
    await click(
      Array.from(container.querySelectorAll('[role="radio"]')).find(
        (one) => one.textContent === PACK.title,
      ),
    );
    await click(byText("생성"));
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      "첫 학교를 만들지 못했습니다.",
    );
  });

  it("첫 학교·학기 칸이 틀리면 보내지 않고 알린다", async () => {
    fillAcademy();
    await click(
      Array.from(container.querySelectorAll('[role="radio"]')).find(
        (one) => one.textContent === PACK.title,
      ),
    );
    type(
      Array.from(container.querySelectorAll("label"))
        .find((one) => one.textContent === "학기")
        ?.parentElement?.querySelector("input"),
      " ",
    );
    await click(byText("생성"));
    expect(mockApi.CAcademyWithStarter).not.toHaveBeenCalled();
    expect(alerts).toEqual(["학기를 입력해주세요."]);
  });
});

describe("영어 화면", () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage("ko");
    });
  });

  it("시작 양식 고르기와 결과에 한국어가 섞이지 않는다", async () => {
    const pack = { ...PACK, title: "Project school" };
    mockApi.RTemplates.mockResolvedValue({ templates: [pack] });
    mockApi.RTemplate.mockResolvedValue({
      template: {
        ...pack,
        payload: {
          formArchive: [{ label: "Enrollment" }],
          formEvaluation: [{ label: "Self review" }],
          forms: [
            { type: "timetable", title: "Week" },
            { type: "syllabus", title: "Plan" },
            { type: "print", title: "Report" },
          ],
        },
      },
    });
    mockApi.CAcademyWithStarter.mockResolvedValue({
      academy: { ...ACADEMY, academyName: "Saebom", adminName: "Admin" },
      admin: { password: "pw-once" },
      starter: {
        template: { _id: "p1", title: pack.title },
        school: null,
        season: null,
        stoppedAt: "apply",
        result: {
          school: { _id: "s" },
          season: { _id: "t" },
          complete: false,
          failed: { part: "print" },
          items: [
            {
              part: "formArchive",
              name: "Enrollment",
              action: "skip",
              reason: "exists",
              status: "skipped",
            },
            {
              part: "formEvaluation",
              name: "Self review",
              action: "add",
              status: "done",
            },
            { part: "timetable", name: "Week", action: "add", status: "done" },
            {
              part: "seasonTimetable",
              name: "Week",
              action: "add",
              status: "done",
            },
            { part: "syllabus", name: "Plan", action: "add", status: "failed" },
            { part: "print", name: "Report", action: "add", status: "pending" },
          ],
        },
      },
    });
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    await act(async () => {
      root.render(
        <AddPopup
          key="en"
          setPopupActive={jest.fn()}
          setIsLoading={jest.fn()}
        />,
      );
    });
    await click(
      Array.from(container.querySelectorAll('[role="radio"]')).find(
        (one) => one.textContent === pack.title,
      ),
    );
    const picker = container.querySelector(
      '[role="radiogroup"]',
    )?.parentElement;
    expect(picker?.textContent).toContain("Starter forms");
    expect(picker?.textContent).toContain("Empty academy");
    expect(picker?.textContent).not.toMatch(/[가-힣]/);
    const values = Array.from(
      picker?.querySelectorAll<HTMLInputElement>(
        "input:not([type=checkbox])",
      ) ?? [],
    ).map((one) => one.value);
    expect(values.join("|")).toMatch(/^\|\|\d{4}\|Season 1$/);

    type(inputOf("Academy ID"), "saebom");
    type(inputOf("Academy name"), "Saebom");
    type(inputOf("Admin ID"), "saebomAdmin");
    type(inputOf("Admin name"), "Admin");
    await click(byText("Create"));
    expect(mockApi.CAcademyWithStarter).toHaveBeenCalled();
    const result = container.querySelector('[role="alert"]')?.parentElement;
    expect(result?.textContent).toContain("Starter forms · Project school");
    expect(result?.textContent).toContain("Could not add the starter forms.");
    expect(result?.textContent).toContain(
      "Added 3 · Skipped 1 · Failed 1 · Left 1",
    );
    expect(result?.textContent).not.toMatch(/[가-힣]/);
  });
});
