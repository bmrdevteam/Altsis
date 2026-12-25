/**
 * 템플릿 고르기 창(#2786): 카드 목록, 이름으로 찾기, 미리 보기, 적용, 삭제, 작성자와 수정(#2818).
 * 누가 고치고 지울 수 있는지는 서버가 준 값(can)대로다 — 화면은 그 규칙을 다시 짜지 않는다.
 * 첫 화면의 묶음·소개·두 보기·특징 표시(#2813)는 TemplateShowcase.test.tsx가 본다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import TemplatePicker from "./TemplatePicker";

const mockApi = {
  RTemplates: jest.fn(),
  RTemplate: jest.fn(),
  DTemplate: jest.fn(),
  UTemplate: jest.fn(),
};
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockApi,
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
}));

const { ALERT_ERROR } = jest.requireMock("hooks/useAPIv2");

const TEMPLATES = [
  {
    _id: "t1",
    kind: "boardActivity",
    title: "현장체험학습 신청",
    scope: "school",
    createdBy: "u2",
    createdByName: "시험교사12",
    version: 1,
    academyId: "a",
    can: { edit: false, remove: false },
  },
  {
    _id: "t2",
    kind: "boardActivity",
    title: "독서 기록",
    scope: "private",
    createdBy: "u1",
    createdByName: "시험교사11",
    description: "읽은 책을 적는다",
    category: "record",
    version: 1,
    academyId: "a",
    can: { edit: true, remove: true },
  },
];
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
  mockApi.RTemplate.mockReset().mockImplementation(async ({ params }: any) => ({
    template: {
      ...TEMPLATES.find((one) => one._id === params._id),
      payload: {
        fields: [
          { label: "책 제목", type: "text" },
          { label: "내 생각", type: "textarea" },
        ],
      },
    },
  }));
  mockApi.DTemplate.mockReset().mockResolvedValue({});
  mockApi.UTemplate.mockReset().mockImplementation(
    async ({ params, data }: any) => ({
      template: {
        ...TEMPLATES.find((one) => one._id === params._id),
        ...data,
        ...(data.source ? { revision: 2 } : {}),
      },
    }),
  );
  ALERT_ERROR.mockReset();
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
/** 그 이름의 카드 */
const item = (title: string) =>
  Array.from(
    container.querySelectorAll<HTMLButtonElement>("button[data-template-id]"),
  ).find((b) => b.querySelector(".cardTitle")?.textContent === title);
/** 카드에 적힌 공유 범위 · 작성자 · 언어 · 버전 */
const metaOf = (title: string) =>
  item(title)?.querySelector(".cardMeta")?.textContent;
/** 미리 보기에 적힌 공유 범위 · 작성자 · 언어 · 버전 */
const detailMeta = () =>
  container.querySelector("section.detail .detailHead .itemMeta")?.textContent;
const click = async (el: Element | undefined | null) => {
  if (!el) throw new Error("element not found");
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};
const type = (input: HTMLInputElement, value: string) => {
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
  const onApply = jest.fn().mockResolvedValue(undefined);
  const onClose = jest.fn();
  await act(async () => {
    root.render(
      <TemplatePicker
        kinds={["boardActivity"]}
        previewRows={previewRows}
        onApply={onApply}
        onClose={onClose}
        {...props}
      />,
    );
  });
  return { onApply, onClose };
}

describe("「전체」 꾸러미(#2798)", () => {
  const GLOBAL = {
    _id: "g1",
    kind: "pack",
    title: "프로젝트 학교 방식",
    scope: "global",
    createdByName: "Altsis",
    version: 1,
    can: { edit: false, remove: false },
  };

  it("공유 범위 「전체」와 작성자(기본 템플릿은 「Altsis」)가 보인다", async () => {
    mockApi.RTemplates.mockResolvedValue({ templates: [GLOBAL] });
    await setup({ kinds: ["pack"] });
    // 「아카데미」 범위에 함께 보일 때는 카드에 범위를 적는다
    expect(metaOf("프로젝트 학교 방식")).toBe("전체 · Altsis");
    await click(item("프로젝트 학교 방식"));
    expect(detailMeta()).toBe("전체 · Altsis");
  });

  it("지울 수 없는 사람(다른 학원)에게는 「삭제」와 「수정」이 없고, 지울 수 있는 사람(작성자 학원의 관리자)에게는 「삭제」만 있다", async () => {
    mockApi.RTemplates.mockResolvedValue({ templates: [GLOBAL] });
    mockApi.RTemplate.mockResolvedValue({
      template: { ...GLOBAL, payload: { fields: [] } },
    });
    await setup({ kinds: ["pack"] });
    await click(item("프로젝트 학교 방식"));
    expect(byText("적용")).toBeTruthy();
    expect(byText("삭제")).toBeUndefined();
    expect(byText("수정")).toBeUndefined();
  });
});

describe("템플릿 목록", () => {
  it("종류로 목록을 불러와 카드마다 이름과 공유 범위를 보여 준다", async () => {
    await setup();
    expect(mockApi.RTemplates).toHaveBeenCalledWith({
      query: { kind: ["boardActivity"], scope: ["private", "school"] },
    });
    expect(metaOf("현장체험학습 신청")).toBe("아카데미 · 시험교사12");
    expect(metaOf("독서 기록")).toBe("나만 · 시험교사11");
  });

  it("이름으로 찾는다", async () => {
    await setup();
    type(
      container.querySelector('input[type="search"]') as HTMLInputElement,
      "독서",
    );
    expect(item("독서 기록")).toBeTruthy();
    expect(item("현장체험학습 신청")).toBeUndefined();
    type(
      container.querySelector('input[type="search"]') as HTMLInputElement,
      "없는 이름",
    );
    expect(container.textContent).toContain("찾는 템플릿이 없습니다.");
  });

  it("템플릿이 없으면 없다고 알린다", async () => {
    mockApi.RTemplates.mockResolvedValue({ templates: [] });
    await setup();
    expect(container.textContent).toContain("템플릿이 없습니다.");
  });

  it("불러오지 못하면 다시 시도할 수 있다", async () => {
    mockApi.RTemplates.mockRejectedValueOnce(new Error("offline"));
    await setup();
    expect(container.textContent).toContain("불러오지 못했습니다.");
    await click(byText("다시 시도"));
    expect(item("독서 기록")).toBeTruthy();
  });
});

describe("미리 보기와 적용", () => {
  it("템플릿을 고르면 칸 구성을 보여 주고, 적용을 누르면 그 템플릿을 넘긴다", async () => {
    const { onApply } = await setup();
    expect(byText("적용")).toBeUndefined();
    await click(item("독서 기록"));
    expect(mockApi.RTemplate).toHaveBeenCalledWith({ params: { _id: "t2" } });
    const rows = Array.from(container.querySelectorAll("ol li")).map(
      (li) => li.textContent,
    );
    expect(rows).toEqual(["책 제목text", "내 생각textarea"]);
    await click(byText("적용"));
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "t2" }),
    );
  });

  it("같은 템플릿을 다시 골라도 본문을 다시 불러오지 않는다", async () => {
    await setup();
    await click(item("독서 기록"));
    await click(byText("목록"));
    await click(item("독서 기록"));
    expect(mockApi.RTemplate).toHaveBeenCalledTimes(1);
  });

  it("적용에 실패하면 알리고 창을 그대로 둔다", async () => {
    const onApply = jest.fn().mockRejectedValue(new Error("denied"));
    const { onClose } = await setup({ onApply });
    await click(item("독서 기록"));
    await click(byText("적용"));
    expect(ALERT_ERROR).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(byText("적용")).toBeTruthy();
  });
});

describe("삭제", () => {
  it("내가 만든 템플릿은 한 번 더 눌러 지우고, 목록에서 사라진다", async () => {
    await setup();
    await click(item("독서 기록"));
    await click(byText("삭제"));
    expect(mockApi.DTemplate).not.toHaveBeenCalled();
    await click(byText("삭제 확인"));
    expect(mockApi.DTemplate).toHaveBeenCalledWith({ params: { _id: "t2" } });
    expect(item("독서 기록")).toBeUndefined();
    expect(item("현장체험학습 신청")).toBeTruthy();
  });

  it("지울 수 없는 템플릿에는 삭제 단추가 없다", async () => {
    await setup();
    await click(item("현장체험학습 신청"));
    expect(byText("적용")).toBeTruthy();
    expect(byText("삭제")).toBeUndefined();
  });

  it("서버가 지울 수 있다고 한 템플릿(학원 관리자가 보는 남의 「아카데미」·「전체」)에는 「삭제」가 있고 「수정」은 없다", async () => {
    mockApi.RTemplates.mockResolvedValue({
      templates: [
        {
          ...TEMPLATES[0],
          scope: "global",
          can: { edit: false, remove: true },
        },
      ],
    });
    await setup();
    await click(item("현장체험학습 신청"));
    expect(byText("삭제")).toBeTruthy();
    expect(byText("수정")).toBeUndefined();
  });
});

describe("범위와 언어(#2801)", () => {
  const PUBLIC = {
    _id: "g2",
    kind: "boardActivity",
    title: "Room request",
    scope: "global",
    locale: "en",
    version: 1,
    createdByName: "한누리",
    can: { edit: false, remove: false },
  };
  const tab = (name: string) =>
    buttons().find(
      (b) => b.getAttribute("role") === "radio" && b.textContent === name,
    );

  it("「아카데미」로 시작하고, 「전체」를 고르면 지금 화면 언어의 공개 템플릿을 읽는다", async () => {
    await setup();
    expect(tab("아카데미")?.getAttribute("aria-checked")).toBe("true");
    expect(container.textContent).not.toContain("전체 언어");
    mockApi.RTemplates.mockResolvedValue({ templates: [] });
    await click(tab("전체"));
    expect(mockApi.RTemplates).toHaveBeenLastCalledWith({
      query: { kind: ["boardActivity"], scope: "global", locale: "ko" },
    });
    expect(item("독서 기록")).toBeUndefined();
  });

  it("「전체」에서도 작성자가 보인다. 「전체 언어」를 켜면 언어를 가리지 않고 줄에 언어가 보인다", async () => {
    await setup();
    mockApi.RTemplates.mockResolvedValue({ templates: [PUBLIC] });
    mockApi.RTemplate.mockResolvedValue({
      template: { ...PUBLIC, payload: { fields: [] } },
    });
    await click(tab("전체"));
    // 「전체」 범위의 카드는 모두 「전체」라 범위를 적지 않는다
    expect(metaOf("Room request")).toBe("한누리");
    await click(container.querySelector('input[type="checkbox"]'));
    expect(mockApi.RTemplates).toHaveBeenLastCalledWith({
      query: { kind: ["boardActivity"], scope: "global", locale: undefined },
    });
    expect(metaOf("Room request")).toBe("한누리 · EN");
    await click(item("Room request"));
    expect(detailMeta()).toBe("전체 · 한누리 · EN");
    expect(byText("적용")).toBeTruthy();
    expect(byText("삭제")).toBeUndefined();
    expect(byText("수정")).toBeUndefined();
  });
});

describe("묶음 색(#2818)", () => {
  it("카드·묶음·미리 보기에 묶음이 적혀 있어 그 묶음의 색을 쓴다", async () => {
    await setup();
    expect(item("독서 기록")?.getAttribute("data-group")).toBe("record");
    expect(item("현장체험학습 신청")?.getAttribute("data-group")).toBe("etc");
    expect(
      Array.from(container.querySelectorAll("section[data-group]")).map((el) =>
        el.getAttribute("data-group"),
      ),
    ).toEqual(["record", "etc"]);
    await click(item("독서 기록"));
    const detail = container.querySelector("section.detail");
    expect(detail?.getAttribute("data-group")).toBe("record");
    expect(detail?.querySelector(".groupTag")?.textContent).toBe("기록·성찰");
  });
});

describe("작성자의 수정(#2818)", () => {
  const dialog = () =>
    Array.from(document.querySelectorAll("form")).find((form) =>
      form.querySelector("textarea"),
    ) as HTMLFormElement;
  const field = (label: string) =>
    Array.from(dialog().querySelectorAll("label"))
      .filter((el) => el.textContent === label)
      .map((el) => document.getElementById(el.getAttribute("for") || ""))[0] as
      HTMLInputElement | undefined;
  const saveBtn = () =>
    Array.from(dialog().querySelectorAll("button")).find(
      (b) => b.getAttribute("type") === "submit",
    ) as HTMLButtonElement;
  const scopeBtn = (name: string) =>
    Array.from(dialog().querySelectorAll('[role="radio"]')).find(
      (b) => b.textContent === name,
    );

  it("작성자가 아닌 사람에게는 「수정」이 보이지 않는다", async () => {
    await setup();
    await click(item("현장체험학습 신청"));
    expect(byText("수정")).toBeUndefined();
    await click(byText("목록"));
    await click(item("독서 기록"));
    expect(byText("수정")).toBeTruthy();
  });

  it("이름·설명·분류·공유 범위를 고쳐 저장하면 목록의 줄이 바뀐다. 내용은 그대로라 본문을 보내지 않는다", async () => {
    await setup();
    await click(item("독서 기록"));
    await click(byText("수정"));
    expect(field("이름")?.value).toBe("독서 기록");
    expect(field("설명")?.value).toBe("읽은 책을 적는다");
    expect((field("분류") as unknown as HTMLSelectElement).value).toBe(
      "record",
    );
    expect(scopeBtn("나만")?.getAttribute("aria-checked")).toBe("true");
    // 내용 바꾸기는 부르는 쪽이 고를 것을 줄 때만 나온다
    expect(dialog().textContent).not.toContain("내용 바꾸기");
    type(field("이름") as HTMLInputElement, " 학급 독서 기록 ");
    await click(scopeBtn("아카데미"));
    await click(saveBtn());
    expect(mockApi.UTemplate).toHaveBeenCalledWith({
      params: { _id: "t2" },
      data: {
        title: "학급 독서 기록",
        description: "읽은 책을 적는다",
        category: "record",
        scope: "school",
        acceptNameCheck: undefined,
      },
    });
    expect(dialog()).toBeUndefined();
    expect(metaOf("학급 독서 기록")).toBe("아카데미 · 시험교사11");
    expect(mockApi.RTemplates).toHaveBeenCalledTimes(1);
  });

  it("「전체」로 바꾸면 이 범위의 목록에서 빠진다(「전체」 범위에 보인다)", async () => {
    await setup();
    await click(item("독서 기록"));
    await click(byText("수정"));
    await click(scopeBtn("전체"));
    await click(saveBtn());
    expect(mockApi.UTemplate.mock.calls[0][0].data.scope).toBe("global");
    expect(item("독서 기록")).toBeUndefined();
    expect(item("현장체험학습 신청")).toBeTruthy();
  });

  it("내용 바꾸기: 고를 것을 골라야 저장할 수 있고, 저장하면 버전이 오른 목록을 다시 읽는다", async () => {
    const editContent = jest.fn((_template, onChange) => (
      <button type="button" onClick={() => onChange({ source: "form9" })}>
        활동 고르기
      </button>
    ));
    await setup({ editContent });
    await click(item("독서 기록"));
    await click(byText("수정"));
    expect(byText("활동 고르기")).toBeUndefined();
    await click(dialog().querySelector('input[type="checkbox"]'));
    expect(saveBtn().disabled).toBe(true);
    await click(
      Array.from(dialog().querySelectorAll("button")).find(
        (b) => b.textContent === "활동 고르기",
      ),
    );
    expect(saveBtn().disabled).toBe(false);
    mockApi.RTemplates.mockResolvedValue({
      templates: [TEMPLATES[0], { ...TEMPLATES[1], revision: 2 }],
    });
    await click(saveBtn());
    expect(mockApi.UTemplate.mock.calls[0][0].data).toMatchObject({
      source: "form9",
      scope: "private",
    });
    expect(mockApi.RTemplates).toHaveBeenCalledTimes(2);
    expect(metaOf("독서 기록")).toBe("나만 · 시험교사11 · v2");
  });

  it("이름 검사에 걸리면 찾은 것을 보여 주고, 「그대로 진행」을 누르면 저장한다", async () => {
    mockApi.UTemplate.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          nameCheck: {
            total: 1,
            findings: [
              {
                type: "email",
                text: "sample@example.com",
                where: "안내",
                excerpt: "문의 sample@example.com",
                count: 1,
              },
            ],
          },
        },
      },
    });
    await setup();
    await click(item("독서 기록"));
    await click(byText("수정"));
    await click(scopeBtn("아카데미"));
    await click(saveBtn());
    expect(ALERT_ERROR).not.toHaveBeenCalled();
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain(
      "sample@example.com",
    );
    expect(saveBtn().textContent).toBe("그대로 진행");
    await click(saveBtn());
    expect(mockApi.UTemplate).toHaveBeenLastCalledWith({
      params: { _id: "t2" },
      data: expect.objectContaining({ scope: "school", acceptNameCheck: true }),
    });
    expect(dialog()).toBeUndefined();
  });
});
