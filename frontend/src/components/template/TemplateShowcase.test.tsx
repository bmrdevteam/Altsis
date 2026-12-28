/**
 * 템플릿 고르기 창의 첫 화면과 미리 보기(#2813): 묶음 줄과 「모두 보기」, 꾸러미 소개, 찾으면 묶음 대신 결과 카드,
 * 카드의 작은 미리 보기·특징 표시·사용 횟수, 미리 보기의 두 보기(응답 화면 · 칸 목록)와 설정 요약.
 * 목록·적용·삭제·공개 요청은 TemplatePicker.test.tsx가 본다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { TTemplate } from "types/template";
import TemplatePicker from "./TemplatePicker";

const mockApi = { RTemplates: jest.fn(), RTemplate: jest.fn() };
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockApi,
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
}));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentUser: { _id: "u1", auth: "member" } }),
}));

const board = (title: string, extra: Partial<TTemplate> = {}): TTemplate => ({
  _id: title,
  kind: "boardActivity",
  title,
  scope: "global",
  version: 1,
  academyId: "root",
  peek: { fields: [{ label: `${title}의 칸`, type: "text" }], settings: {} },
  ...extra,
});

/** 지어낸 본문: 겹침 방지와 2단계 결재가 있는 신청 */
const ROOM_PAYLOAD = {
  fields: [
    { label: "날짜", type: "date", duplicateCheck: { enabled: true } },
    { label: "교시", type: "multiSelect" },
    {
      label: "결재",
      type: "approval",
      approvalLine: {
        steps: [
          { order: 0, label: "부장" },
          { order: 1, label: "교감" },
        ],
      },
    },
  ],
  settings: { allowResubmit: true },
};

const REQUESTS = ["기안", "조퇴 신청", "외출 신청", "휴가 신청", "출장 신청"];
const TEMPLATES: TTemplate[] = [
  ...REQUESTS.map((title) => board(title, { category: "request" })),
  board("강의실 신청", {
    category: "survey",
    description: "같은 시간에 같은 강의실은 한 건만 신청됩니다.",
    useCount: 7,
    peek: ROOM_PAYLOAD,
  }),
  board("상담 예약", { category: "survey", useCount: 2 }),
  board("옛 템플릿"),
];
const PACK: TTemplate = {
  _id: "pack1",
  kind: "pack",
  title: "프로젝트 학교 방식",
  scope: "global",
  version: 1,
  academyId: "root",
  peek: {
    formArchive: [{ label: "인적 사항" }, { label: "진로 활동" }],
    formEvaluation: [{ label: "교과" }],
    forms: [{ type: "print", title: "생활기록부" }],
  },
};

const previewRows = (payload: any) =>
  (payload?.fields || []).map((field: any, index: number) => ({
    key: String(index),
    label: field.label,
    meta: field.type,
  }));

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  mockApi.RTemplates.mockReset().mockResolvedValue({ templates: TEMPLATES });
  mockApi.RTemplate.mockReset().mockImplementation(async ({ params }: any) => {
    const found = [...TEMPLATES, PACK].find((one) => one._id === params._id);
    return { template: { ...found, payload: found?.peek } };
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const buttons = () => Array.from(container.querySelectorAll("button"));
const byText = (text: string) => buttons().find((b) => b.textContent === text);
const cards = (scope: ParentNode = container) =>
  Array.from(
    scope.querySelectorAll<HTMLButtonElement>("button[data-template-id]"),
  );
const titles = (scope?: ParentNode) =>
  cards(scope).map((card) => card.querySelector(".cardTitle")?.textContent);
const card = (title: string) =>
  cards().find((one) => one.querySelector(".cardTitle")?.textContent === title);
/** 묶음 줄들: [이름, 그 줄의 카드 이름들] */
const sections = () =>
  Array.from(container.querySelectorAll("section.section")).map((section) => [
    section.querySelector("h3")?.textContent,
    titles(section),
  ]);
const click = async (el: Element | undefined | null) => {
  if (!el) throw new Error("element not found");
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};
const search = (value: string) => {
  const input = container.querySelector(
    'input[type="search"]',
  ) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

async function setup(
  props: Partial<React.ComponentProps<typeof TemplatePicker>> = {},
) {
  await act(async () => {
    root.render(
      <TemplatePicker
        kinds={["boardActivity"]}
        previewRows={previewRows}
        onApply={jest.fn().mockResolvedValue(undefined)}
        onClose={jest.fn()}
        {...props}
      />,
    );
  });
}

describe("첫 화면: 묶음", () => {
  it("묶음마다 이름과 카드 줄이 있다. 분류가 없는 옛 템플릿은 기타에, 묶음 안은 많이 쓴 순이다", async () => {
    await setup();
    expect(sections()).toEqual([
      ["신청·결재", REQUESTS.slice(0, 4)],
      ["조사·예약", ["강의실 신청", "상담 예약"]],
      ["기타", ["옛 템플릿"]],
    ]);
  });

  it("줄에 다 놓지 못한 묶음에만 「모두 보기」가 있고, 누르면 그 묶음의 카드가 모두 보인다", async () => {
    await setup();
    expect(buttons().filter((b) => b.textContent === "모두 보기")).toHaveLength(
      1,
    );
    await click(byText("모두 보기"));
    expect(sections()).toEqual([["신청·결재", REQUESTS]]);
    await click(byText("목록"));
    expect(sections()).toHaveLength(3);
  });

  it("카드: 작은 미리 보기에 실제 칸 이름이, 아래에 이름·설명·특징 표시·사용 횟수가 보인다. 0이면 횟수가 없다", async () => {
    await setup();
    const room = card("강의실 신청")!;
    expect(
      Array.from(room.querySelectorAll(".thumbLabel")).map(
        (el) => el.textContent,
      ),
    ).toEqual(["날짜", "교시", "결재"]);
    expect(room.querySelector(".cardDesc")?.textContent).toBe(
      "같은 시간에 같은 강의실은 한 건만 신청됩니다.",
    );
    expect(
      Array.from(room.querySelectorAll(".chip")).map((el) => el.textContent),
    ).toEqual(["결재 2단계", "겹침 방지"]);
    expect(room.querySelector(".uses")?.textContent).toBe("7회 사용");
    expect(card("기안")!.querySelector(".uses")).toBeNull();
    expect(card("기안")!.querySelector(".chip")).toBeNull();
  });

  it("이름을 찾으면 묶음 대신 결과 카드가 나오고, 지우면 묶음으로 돌아온다", async () => {
    await setup();
    search("신청");
    expect(sections()).toEqual([]);
    expect(titles()).toEqual(["강의실 신청", ...REQUESTS.slice(1)]);
    search("없는 이름");
    expect(titles()).toEqual([]);
    expect(container.textContent).toContain("찾는 템플릿이 없습니다.");
    search("");
    expect(sections()).toHaveLength(3);
  });
});

describe("첫 화면: 꾸러미 소개", () => {
  const withPack = () =>
    mockApi.RTemplates.mockResolvedValue({
      templates: [
        { ...PACK, _id: "pack0", title: "덜 쓴 꾸러미" },
        { ...PACK, useCount: 3 },
        board("시간표 (주 5일)", { kind: "timetable" }),
      ],
    });

  it("가장 많이 쓴 꾸러미 하나를 크게 소개한다: 담긴 것 요약과 「담긴 것 보기」. 종류가 곧 묶음이다", async () => {
    withPack();
    await setup({ kinds: ["timetable", "pack"] });
    const hero = container.querySelector("section.hero")!;
    expect(hero.querySelector("h3")?.textContent).toBe("프로젝트 학교 방식");
    expect(hero.querySelector(".heroSum")?.textContent).toBe(
      "기록 양식 2 · 평가 항목 1 · 생활기록부",
    );
    expect(sections()).toEqual([
      ["시간표", ["시간표 (주 5일)"]],
      ["양식 세트", ["프로젝트 학교 방식", "덜 쓴 꾸러미"]],
    ]);
    await click(byText("담긴 것 보기"));
    expect(mockApi.RTemplate).toHaveBeenCalledWith({
      params: { _id: "pack1" },
    });
    expect(container.querySelector("section.detail h4")?.textContent).toBe(
      "프로젝트 학교 방식",
    );
  });

  it("앞에 놓을 묶음을 주면 그 종류가 맨 앞에 온다. 꾸러미가 없으면 소개도 없다", async () => {
    withPack();
    await setup({ kinds: ["timetable", "pack"], firstGroup: "pack" });
    expect(sections().map(([name]) => name)).toEqual(["양식 세트", "시간표"]);
    act(() => root.unmount());
    root = createRoot(container);
    mockApi.RTemplates.mockResolvedValue({ templates: TEMPLATES });
    await setup();
    expect(container.querySelector("section.hero")).toBeNull();
  });
});

describe("미리 보기", () => {
  const renderLook = (detail: any) => (
    <div data-look>
      {detail.payload.fields.map((field: any) => field.label).join("|")}
    </div>
  );
  const views = () =>
    buttons()
      .filter(
        (b) => b.getAttribute("role") === "radio" && b.closest(".viewTabs"),
      )
      .map((b) => `${b.textContent}:${b.getAttribute("aria-checked")}`);

  it("왼쪽에 같은 묶음의 목록, 오른쪽에 이름·설명·특징 표시·사용 횟수와 위쪽의 「적용」", async () => {
    await setup({ renderLook });
    await click(card("강의실 신청"));
    expect(
      Array.from(container.querySelectorAll("ul.side .itemTitle")).map(
        (el) => el.textContent,
      ),
    ).toEqual(["강의실 신청", "상담 예약"]);
    const detail = container.querySelector("section.detail")!;
    expect(detail.querySelector("h4")?.textContent).toBe("강의실 신청");
    expect(detail.querySelector(".detailDesc")?.textContent).toBe(
      "같은 시간에 같은 강의실은 한 건만 신청됩니다.",
    );
    expect(
      Array.from(detail.querySelectorAll(".chip")).map((el) => el.textContent),
    ).toEqual(["결재 2단계", "겹침 방지"]);
    expect(detail.querySelector(".uses")?.textContent).toBe("7회 사용");
    // 실행 단추는 본문보다 위에 있다
    const apply = byText("적용")!;
    expect(
      apply.compareDocumentPosition(detail.querySelector(".detailBody")!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // 왼쪽 목록에서 다른 템플릿으로 옮긴다
    await click(
      Array.from(container.querySelectorAll("ul.side button")).find((b) =>
        b.textContent?.startsWith("상담 예약"),
      ),
    );
    expect(container.querySelector("section.detail h4")?.textContent).toBe(
      "상담 예약",
    );
  });

  it("두 보기: 「응답 화면」으로 시작하고 「칸 목록」으로 바꾼다", async () => {
    await setup({ renderLook });
    await click(card("강의실 신청"));
    expect(views()).toEqual(["응답 화면:true", "칸 목록:false"]);
    expect(container.querySelector("[data-look]")?.textContent).toBe(
      "날짜|교시|결재",
    );
    expect(container.querySelector("ol")).toBeNull();
    await click(byText("칸 목록"));
    expect(views()).toEqual(["응답 화면:false", "칸 목록:true"]);
    expect(container.querySelector("[data-look]")).toBeNull();
    expect(
      Array.from(container.querySelectorAll("ol li")).map(
        (li) => li.textContent,
      ),
    ).toEqual(["날짜date", "교시multiSelect", "결재approval"]);
  });

  it("설정 요약에는 켜진 것만 나온다", async () => {
    await setup({ renderLook });
    await click(card("강의실 신청"));
    expect(
      Array.from(container.querySelectorAll("aside li")).map((li) =>
        Array.from(li.children)
          .map((el) => el.textContent)
          .join(": "),
      ),
    ).toEqual(["결재 단계: 부장 · 교감", "겹침 방지: 날짜", "다시 제출"]);
    await click(byText("목록"));
    await click(card("기안"));
    expect(container.querySelector("aside")).toBeNull();
  });

  it("미리 보기를 따로 그리는 종류(꾸러미)는 두 보기 대신 그것을 보인다. 적용할 것이 없으면 「적용」을 누를 수 없다", async () => {
    mockApi.RTemplates.mockResolvedValue({ templates: [PACK] });
    await setup({
      kinds: ["pack"],
      renderLook,
      renderPreview: (detail) =>
        detail.kind === "pack" ? <div data-pack>담긴 것</div> : undefined,
      canApply: () => false,
    });
    await click(card("프로젝트 학교 방식"));
    expect(container.querySelector("[data-pack]")).toBeTruthy();
    expect(views()).toEqual([]);
    expect((byText("적용") as HTMLButtonElement).disabled).toBe(true);
  });

  it("찾는 글을 바꾸면 미리 보기를 닫고 찾은 카드들을 보인다", async () => {
    await setup();
    await click(card("강의실 신청"));
    expect(container.querySelector("section.detail")).toBeTruthy();
    search("상담");
    expect(container.querySelector("section.detail")).toBeNull();
    expect(titles()).toEqual(["상담 예약"]);
  });
});
