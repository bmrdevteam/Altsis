/**
 * 소유자의 「공개 템플릿」 관리(#2801, 규칙은 #2818): 「전체」 템플릿 목록(작성자·학원과 함께)과 지우기.
 * 공개 요청·승인(전체로 · 내리기 · 거절)은 없어졌다.
 * 목록은 고르기 창과 같은 묶음으로 나뉘어 접힌 채로 시작하고, 찾는 동안에는 모두 펼쳐진다.
 * 소유자가 직접 추가(#2804): 「올리기」(파일 여럿과 결과), 「기본 템플릿」, 줄마다 「내려받기」.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import i18n from "i18n";
import PublicTemplates from "./PublicTemplates";

const mockApi = {
  RTemplates: jest.fn(),
  DTemplate: jest.fn(),
  RTemplateFile: jest.fn(),
  CTemplateFile: jest.fn(),
  RDefaultTemplates: jest.fn(),
  CDefaultTemplates: jest.fn(),
};
jest.mock("components/template/page/TemplatePage", () => ({
  __esModule: true,
  default: ({ templateId, onClose }: any) => (
    <button onClick={onClose}>열린 것 {templateId}</button>
  ),
}));
jest.mock("components/template/templateFiles", () => ({
  ...jest.requireActual("components/template/templateFiles"),
  saveTemplateFile: jest.fn(),
}));
const { saveTemplateFile } = jest.requireMock(
  "components/template/templateFiles",
);
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockApi,
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
}));
const { ALERT_ERROR } = jest.requireMock("hooks/useAPIv2");

const base = { version: 1, locale: "ko" };
const TEMPLATES = [
  {
    ...base,
    _id: "g1",
    kind: "pack",
    title: "프로젝트 학교 방식",
    scope: "global",
    academyId: "bmr",
    createdByName: "한꾸림",
    can: { edit: false, remove: true },
  },
  {
    ...base,
    _id: "g2",
    kind: "boardActivity",
    title: "강의실 신청",
    scope: "global",
    academyId: "root",
    createdByName: "Altsis",
    can: { edit: false, remove: true },
  },
];
/** 기본 템플릿과 견준 계획: 넣을 것 하나, 바꿀 것 하나, 뺄 것 둘(하나는 사람이 고쳤다) */
const PLAN = {
  add: [{ kind: "boardActivity", title: "New A" }],
  update: [{ ...TEMPLATES[0], untouched: true }],
  remove: [
    { ...TEMPLATES[1], untouched: true },
    { ...TEMPLATES[1], _id: "g3", title: "Mine", untouched: false },
  ],
};
/** 서버가 이름 검사에 걸려 멈춘 응답(409). 사람은 지어낸 것이다 */
const NAME_CHECK_STOP = {
  response: {
    status: 409,
    data: {
      nameCheck: {
        total: 1,
        findings: [
          {
            type: "userName",
            text: "가람솔",
            where: "신청 안내",
            excerpt: "문의: 가람솔 선생님",
            count: 1,
          },
        ],
      },
    },
  },
};

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(async () => {
  mockApi.RTemplates.mockReset().mockResolvedValue({ templates: TEMPLATES });
  mockApi.DTemplate.mockReset().mockResolvedValue({});
  mockApi.RTemplateFile.mockReset();
  mockApi.CTemplateFile.mockReset().mockResolvedValue({ template: {} });
  mockApi.CDefaultTemplates.mockReset();
  mockApi.RDefaultTemplates.mockReset().mockResolvedValue({ plan: PLAN });
  saveTemplateFile.mockReset();
  ALERT_ERROR.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<PublicTemplates />);
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const listOf = (label: string) =>
  container.querySelector(`ul[aria-label="${label}"]`);
const rowsOf = (label: string) =>
  Array.from(listOf(label)?.children ?? []).map((one) =>
    Array.from(one.children)
      .map((child) => child.textContent)
      .join(" | "),
  );
const click = async (el: Element | undefined | null) => {
  if (!el) throw new Error("element not found");
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

/** 단추의 이름: 그림 단추는 aria-label */
const nameOf = (one: Element) =>
  one.getAttribute("aria-label") ?? one.textContent;
const button = (label: string, text: string) =>
  Array.from(listOf(label)?.querySelectorAll("button") ?? []).find(
    (one) => nameOf(one) === text,
  );
const headOf = (label: string) =>
  Array.from(container.querySelectorAll("h4 button")).find((one) =>
    one.textContent?.startsWith(label),
  );
/** 묶음을 모두 펼친다 */
const openAll = async () => {
  for (const one of Array.from(
    container.querySelectorAll('h4 button[aria-expanded="false"]'),
  ))
    await click(one);
};
const type = async (text: string) => {
  const input = container.querySelector(
    'input[type="search"]',
  ) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
/** 결과 줄의 펼치기 단추 */
const resultToggle = () =>
  container.querySelector('[role="status"] ~ button, [role="alert"] ~ button');

const headButton = (text: string) =>
  Array.from(container.querySelectorAll("button")).find(
    (one) => one.textContent === text,
  );
/** 「기본 템플릿」 창 */
const dialog = () => document.querySelector("[data-editor-popup]");
const escape = () =>
  act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  });
const inDialog = (text: string) =>
  Array.from(dialog()?.querySelectorAll("button") ?? []).find(
    (one) => one.textContent === text,
  );

describe("공개 템플릿 관리", () => {
  it("「전체」 템플릿만 읽어 묶음마다 보여 준다(작성자·학원 ID·언어와 함께). 요청 목록과 올리기·내리기는 없다", async () => {
    expect(mockApi.RTemplates).toHaveBeenCalledWith({
      query: { scope: "global" },
    });
    await openAll();
    // 언어는 화면과 다를 때만 적는다
    expect(rowsOf("양식 세트")).toEqual(["프로젝트 학교 방식한꾸림 · bmr | "]);
    expect(rowsOf("기타")).toEqual(["강의실 신청Altsis · root | "]);
    expect(
      Array.from(listOf("양식 세트")?.querySelectorAll("button") ?? []).map(
        nameOf,
      ),
    ).toEqual(["프로젝트 학교 방식한꾸림 · bmr", "내려받기", "삭제"]);
    expect(container.querySelectorAll("ul[aria-label]")).toHaveLength(2);
    for (const gone of ["요청", "학원 꾸러미", "전체로", "내리기", "거절"])
      expect(container.textContent).not.toContain(gone);
  });

  it("이름을 누르면 내용이 열리고, 닫으면 목록을 다시 읽는다", async () => {
    await openAll();
    await click(button("기타", "강의실 신청Altsis · root"));
    const opened = Array.from(document.querySelectorAll("button")).find((one) =>
      one.textContent?.startsWith("열린 것"),
    );
    expect(opened?.textContent).toBe("열린 것 g2");
    await click(opened);
    expect(document.body.textContent).not.toContain("열린 것");
    expect(mockApi.RTemplates).toHaveBeenCalledTimes(2);
  });

  it("접힌 채로 시작하고, 머리를 누르면 그 묶음만 펼쳐진다", async () => {
    expect(container.querySelectorAll("ul[aria-label]")).toHaveLength(0);
    expect(headOf("양식 세트")?.textContent).toBe("양식 세트1");
    await click(headOf("양식 세트"));
    expect(headOf("양식 세트")?.getAttribute("aria-expanded")).toBe("true");
    expect(rowsOf("양식 세트")).toHaveLength(1);
    expect(listOf("기타")).toBeNull();
    await click(headOf("양식 세트"));
    expect(listOf("양식 세트")).toBeNull();
  });

  it("이름으로 찾으면 찾은 묶음만 펼친 채로 남고, 없으면 없다고 알린다", async () => {
    await type("강의실");
    expect(rowsOf("기타")).toHaveLength(1);
    expect(headOf("양식 세트")).toBeUndefined();
    await type("없는 이름");
    expect(container.textContent).toContain("찾는 템플릿이 없습니다.");
    await type("");
    expect(headOf("양식 세트")).toBeDefined();
  });

  it("지우기는 한 번 더 눌러야 한다", async () => {
    await openAll();
    await click(button("양식 세트", "삭제"));
    expect(mockApi.DTemplate).not.toHaveBeenCalled();
    await click(button("양식 세트", "삭제 확인"));
    expect(mockApi.DTemplate).toHaveBeenCalledWith({ params: { _id: "g1" } });
    expect(listOf("양식 세트")).toBeNull();
    expect(rowsOf("기타")).toHaveLength(1);
  });

  it("실패하면 알리고 목록은 그대로 둔다", async () => {
    mockApi.DTemplate.mockRejectedValueOnce(new Error("denied"));
    await openAll();
    await click(button("양식 세트", "삭제"));
    await click(button("양식 세트", "삭제 확인"));
    expect(ALERT_ERROR).toHaveBeenCalled();
    expect(rowsOf("양식 세트")).toHaveLength(1);
    expect(button("양식 세트", "삭제")?.disabled).toBe(false);
  });
});

describe("영어 화면", () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage("ko");
    });
  });

  it("한국어가 섞이지 않는다(템플릿 이름·작성자는 자료다)", async () => {
    mockApi.RTemplates.mockResolvedValue({
      templates: TEMPLATES.map((one, index) => ({
        ...one,
        title: `Template ${index}`,
        createdByName: "Altsis",
      })),
    });
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    await act(async () => {
      root.render(<PublicTemplates key="en" />);
    });
    await openAll();
    await click(button("Pack", "Delete"));
    expect(container.textContent).toBe(
      "2UploadDefault templates" +
        "Other1Template 1Altsis · root · KO" +
        "Pack1Template 0Altsis · bmr · KOConfirm delete",
    );
    const labels = () =>
      Array.from(container.querySelectorAll("[aria-label], [placeholder]"))
        .map((one) =>
          ["aria-label", "placeholder", "title"]
            .map((name) => one.getAttribute(name))
            .join(" "),
        )
        .join(" ");
    expect(labels()).not.toMatch(/[가-힣]/);
    // 올린 결과와 기본 템플릿 결과(#2804)에도 한국어가 없다(파일 이름·템플릿 이름은 자료다)
    mockApi.RDefaultTemplates.mockResolvedValue({
      plan: {
        ...PLAN,
        update: [],
        remove: PLAN.remove.map((one) => ({ ...one, title: "Old" })),
      },
    });
    mockApi.CDefaultTemplates.mockResolvedValue({
      result: {
        items: [
          { key: "a", action: "add", title: "Template A", status: "done" },
          { key: "b", action: "remove", title: "Template B", status: "done" },
          { key: "c", action: "update", status: "failed" },
        ],
      },
    });
    await click(headButton("Default templates"));
    expect(dialog()?.textContent).not.toMatch(/[가-힣]/);
    await click(inDialog("Apply"));
    expect(container.querySelector('[role="alert"]')?.textContent).toMatch(
      /^[A-Za-z]+ 1 · [A-Za-z]+ 1 · [A-Za-z]+ 1$/,
    );
    await click(resultToggle());
    expect(container.textContent).toContain("Template B");
    expect(container.textContent).not.toMatch(/[가-힣]/);
    expect(labels()).not.toMatch(/[가-힣]/);
  });
});

describe("소유자가 템플릿 추가(#2804)", () => {
  const jsonFile = (name: string, value: unknown) =>
    new File(
      [typeof value === "string" ? value : JSON.stringify(value)],
      name,
      { type: "application/json" },
    );
  const pick = async (files: File[]) => {
    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    Object.defineProperty(input, "files", { value: files, configurable: true });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
      // 파일 읽기(FileReader)와 차례로 올리기가 끝나기를 기다린다
      for (let turn = 0; turn < 20; turn += 1)
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };
  const resultRows = () =>
    Array.from(
      resultToggle()?.parentElement?.parentElement?.querySelectorAll(
        ":scope > ul > li",
      ) ?? [],
    ).map((one) =>
      Array.from(one.firstElementChild?.children ?? [])
        .map((child) => child.textContent)
        .join(" | "),
    );
  const summary = () =>
    container.querySelector(
      '[role="status"], section > [role="alert"], div > [role="alert"]',
    )?.textContent;

  it("실행 단추 「올리기」·「기본 템플릿」은 제목 줄(목록 위)에 있다", () => {
    const head = container.querySelector("section")?.firstElementChild;
    expect(head?.textContent).toBe("2올리기기본 템플릿");
    expect(container.querySelector('input[type="file"]')).toHaveProperty(
      "multiple",
      true,
    );
  });

  it("파일 여럿을 차례로 올리고 결과를 보여 준다: 넣음, 이름이 겹쳐 건너뜀, 실패", async () => {
    mockApi.CTemplateFile.mockResolvedValueOnce({ template: {} })
      .mockRejectedValueOnce({
        response: { status: 409, data: { message: "TITLE_IN_USE" } },
      })
      .mockRejectedValueOnce({
        response: { status: 400, data: { message: "FORMDATA_INVALID" } },
      });
    await pick([
      jsonFile("기안.json", { title: "기안", fields: [] }),
      jsonFile("조퇴.json", { title: "조퇴 신청", fields: [] }),
      jsonFile("틀린.json", { hello: "world" }),
      jsonFile("깨진.json", "{ not json"),
    ]);
    // 범위를 보내지 않는다: 서버가 소유자의 것은 「전체」로 넣는다
    expect(mockApi.CTemplateFile.mock.calls.map(([call]) => call.data)).toEqual(
      [
        {
          file: { title: "기안", fields: [] },
          scope: undefined,
          acceptNameCheck: undefined,
        },
        {
          file: { title: "조퇴 신청", fields: [] },
          scope: undefined,
          acceptNameCheck: undefined,
        },
        {
          file: { hello: "world" },
          scope: undefined,
          acceptNameCheck: undefined,
        },
      ],
    );
    expect(summary()).toBe("들어간 것 1 · 건너뛴 것 1 · 실패 2");
    // 볼 것이 있는 줄만 바로 보인다
    expect(resultRows()).toEqual(["틀린.json | 실패", "깨진.json | 실패"]);
    await click(resultToggle());
    expect(resultRows()).toEqual([
      "기안.json | 넣음",
      "조퇴.json | 건너뜀 · 이미 있음",
      "틀린.json | 실패",
      "깨진.json | 실패",
    ]);
    // 들어간 것이 있으면 목록을 다시 읽는다
    expect(mockApi.RTemplates).toHaveBeenCalledTimes(2);
    expect(ALERT_ERROR).not.toHaveBeenCalled();
  });

  it("이름 검사에 걸린 파일은 찾은 것을 보여 주고, 「그대로 진행」을 누르면 올린다", async () => {
    mockApi.CTemplateFile.mockRejectedValueOnce(NAME_CHECK_STOP);
    await pick([jsonFile("안내.json", { title: "안내", fields: [] })]);
    expect(resultRows()).toEqual(["안내.json | 이름 검사 | 그대로 진행"]);
    expect(container.textContent).toContain("문의: 가람솔 선생님");
    expect(mockApi.RTemplates).toHaveBeenCalledTimes(1);
    await click(headButton("그대로 진행"));
    expect(mockApi.CTemplateFile).toHaveBeenLastCalledWith({
      data: {
        file: { title: "안내", fields: [] },
        scope: undefined,
        acceptNameCheck: true,
      },
    });
    expect(resultRows()).toEqual([]);
    expect(summary()).toBe("들어간 것 1 · 건너뛴 것 0");
    expect(mockApi.RTemplates).toHaveBeenCalledTimes(2);
  });

  it("「기본 템플릿」은 넣을 것 · 바꿀 것 · 뺄 것을 보여 주고, 사람이 고치지 않은 것만 골라 둔다", async () => {
    await click(headButton("기본 템플릿"));
    const boxes = Array.from(dialog()?.querySelectorAll("input") ?? []);
    expect(
      boxes.map((one) => [one.closest("label")?.textContent, one.checked]),
    ).toEqual([
      ["새 내용으로 바꾸기1/1", true],
      ["프로젝트 학교 방식양식 세트 · 한꾸림 · bmr", true],
      ["빼기1/2", false],
      ["강의실 신청보드 활동 · Altsis · root", true],
      ["Mine보드 활동 · Altsis · root", false],
    ]);
    expect(dialog()?.textContent).toContain("넣기1New A보드 활동");
    expect(mockApi.CDefaultTemplates).not.toHaveBeenCalled();
  });

  it("고른 것만 보내고, 한 일을 세어 보여 주고 목록을 다시 읽는다", async () => {
    mockApi.CDefaultTemplates.mockResolvedValue({
      result: {
        items: [
          { key: "a", action: "add", title: "New A", status: "done" },
          { key: "g2", action: "remove", title: "강의실 신청", status: "done" },
        ],
      },
    });
    await click(headButton("기본 템플릿"));
    await click(dialog()?.querySelector("input")); // 바꾸기를 모두 뺀다
    await click(inDialog("적용"));
    expect(mockApi.CDefaultTemplates).toHaveBeenCalledWith({
      data: { update: [], remove: ["g2"] },
    });
    expect(dialog()).toBeNull();
    expect(summary()).toBe("넣은 것 1 · 뺀 것 1");
    expect(mockApi.RTemplates).toHaveBeenCalledTimes(2);
    // 결과가 많아도 목록을 밀어내지 않게 접혀 있고, 닫을 수 있다
    expect(resultRows()).toEqual([]);
    await click(resultToggle());
    expect(resultRows()).toEqual(["New A | 넣음", "강의실 신청 | 뺌"]);
    await click(container.querySelector('[aria-label="닫기"]'));
    expect(summary()).toBeUndefined();
  });

  it("맞출 것이 없으면 그렇게 알리고 「적용」이 없다. 실패하면 창을 그대로 둔다", async () => {
    mockApi.CDefaultTemplates.mockRejectedValue(new Error("offline"));
    await click(headButton("기본 템플릿"));
    await click(inDialog("적용"));
    expect(ALERT_ERROR).toHaveBeenCalled();
    expect(inDialog("적용")).toHaveProperty("disabled", false);
    await escape();
    mockApi.RDefaultTemplates.mockResolvedValue({
      plan: { add: [], update: [], remove: [] },
    });
    await click(headButton("기본 템플릿"));
    expect(dialog()?.textContent).toContain("모두 최신입니다.");
    expect(inDialog("적용")).toBeUndefined();
  });

  it("「내려받기」를 누르면 그 템플릿의 파일을 받는다", async () => {
    const file = {
      format: "altsis-template",
      kind: "pack",
      title: "프로젝트 학교 방식",
      version: 1,
      payload: {},
    };
    mockApi.RTemplateFile.mockResolvedValue({ file });
    await openAll();
    await click(button("양식 세트", "내려받기"));
    expect(mockApi.RTemplateFile).toHaveBeenCalledWith({
      params: { _id: "g1" },
    });
    expect(saveTemplateFile).toHaveBeenCalledWith(file);
  });
});
