/**
 * 템플릿 고르기 창(#2786): 카드 목록, 이름으로 찾기, 미리 보기, 적용, 삭제.
 * 첫 화면의 묶음·소개·두 보기·특징 표시(#2813)는 TemplateShowcase.test.tsx가 본다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import TemplatePicker from "./TemplatePicker";

const mockApi = {
  RTemplates: jest.fn(),
  RTemplate: jest.fn(),
  DTemplate: jest.fn(),
  UTemplatePublishRequest: jest.fn(),
};
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockApi,
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
}));
let mockUser: any = { _id: "u1", auth: "member" };
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentUser: mockUser }),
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
  },
  {
    _id: "t2",
    kind: "boardActivity",
    title: "독서 기록",
    scope: "private",
    createdBy: "u1",
    createdByName: "시험교사11",
    version: 1,
    academyId: "a",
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
  mockUser = { _id: "u1", auth: "member" };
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
  mockApi.UTemplatePublishRequest.mockReset().mockImplementation(
    async ({ params, data }: any) => ({
      template: {
        ...TEMPLATES.find((one) => one._id === params._id),
        ...(data.requested
          ? { publishRequestedAt: "2031-03-02T00:00:00Z" }
          : {}),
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
/** 카드에 적힌 공유 범위 · 만든 사람 · 요청됨 */
const metaOf = (title: string) =>
  item(title)?.querySelector(".cardMeta")?.textContent;
/** 미리 보기에 적힌 공유 범위 · 만든 사람(또는 언어) · 요청됨 */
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
    version: 1,
    academyId: "other",
  };

  it("공유 범위 「전체」로 보이고, 다른 학원의 것이라 만든 사람은 없다", async () => {
    mockApi.RTemplates.mockResolvedValue({ templates: [GLOBAL] });
    await setup({ kinds: ["pack"] });
    // 「우리 학교」 범위에 함께 보일 때는 카드에 범위를 적는다
    expect(metaOf("프로젝트 학교 방식")).toBe("전체");
    await click(item("프로젝트 학교 방식"));
    expect(detailMeta()).toBe("전체");
  });

  it("여기서는 지울 수 없다: 만든 사람과 학원 관리자에게도 「삭제」가 없다", async () => {
    mockUser = { _id: "u1", auth: "admin" };
    mockApi.RTemplates.mockResolvedValue({
      templates: [{ ...GLOBAL, academyId: "a", createdBy: "u1" }],
    });
    mockApi.RTemplate.mockResolvedValue({
      template: { ...GLOBAL, payload: { fields: [] } },
    });
    await setup({ kinds: ["pack"] });
    await click(item("프로젝트 학교 방식"));
    expect(byText("적용")).toBeTruthy();
    expect(byText("삭제")).toBeUndefined();
  });
});

describe("템플릿 목록", () => {
  it("종류로 목록을 불러와 카드마다 이름과 공유 범위를 보여 준다", async () => {
    await setup();
    expect(mockApi.RTemplates).toHaveBeenCalledWith({
      query: { kind: ["boardActivity"], scope: ["private", "school"] },
    });
    expect(metaOf("현장체험학습 신청")).toBe("우리 학교 · 시험교사12");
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

  it("남이 만든 템플릿에는 삭제 단추가 없다", async () => {
    await setup();
    await click(item("현장체험학습 신청"));
    expect(byText("적용")).toBeTruthy();
    expect(byText("삭제")).toBeUndefined();
  });

  it("학원 관리자는 남이 만든 「우리 학교」 템플릿을 지울 수 있다", async () => {
    mockUser = { _id: "u9", auth: "admin" };
    await setup();
    await click(item("현장체험학습 신청"));
    expect(byText("삭제")).toBeTruthy();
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
    academyId: "other",
    createdBy: "u1",
    createdByName: "시험교사11",
  };
  const tab = (name: string) =>
    buttons().find(
      (b) => b.getAttribute("role") === "radio" && b.textContent === name,
    );

  it("「우리 학교」로 시작하고, 「전체」를 고르면 지금 화면 언어의 공개 템플릿을 읽는다", async () => {
    await setup();
    expect(tab("우리 학교")?.getAttribute("aria-checked")).toBe("true");
    expect(container.textContent).not.toContain("전체 언어");
    mockApi.RTemplates.mockResolvedValue({ templates: [] });
    await click(tab("전체"));
    expect(mockApi.RTemplates).toHaveBeenLastCalledWith({
      query: { kind: ["boardActivity"], scope: "global", locale: "ko" },
    });
    expect(item("독서 기록")).toBeUndefined();
  });

  it("「전체 언어」를 켜면 언어를 가리지 않고, 줄에 언어가 보인다. 만든 사람과 「삭제」·「공개 요청」은 없다", async () => {
    mockUser = { _id: "u1", auth: "admin" };
    await setup();
    mockApi.RTemplates.mockResolvedValue({ templates: [PUBLIC] });
    mockApi.RTemplate.mockResolvedValue({
      template: { ...PUBLIC, payload: { fields: [] } },
    });
    await click(tab("전체"));
    // 「전체」 범위의 카드는 모두 「전체」라 범위를 적지 않는다
    expect(item("Room request")).toBeTruthy();
    expect(metaOf("Room request")).toBeUndefined();
    await click(container.querySelector('input[type="checkbox"]'));
    expect(mockApi.RTemplates).toHaveBeenLastCalledWith({
      query: { kind: ["boardActivity"], scope: "global", locale: undefined },
    });
    expect(metaOf("Room request")).toBe("EN");
    await click(item("Room request"));
    expect(detailMeta()).toBe("전체 · EN");
    expect(byText("적용")).toBeTruthy();
    expect(byText("삭제")).toBeUndefined();
    expect(byText("공개 요청")).toBeUndefined();
  });
});

describe("공개 요청(#2801)", () => {
  it("내 「우리 학교」 템플릿에만 단추가 있다(「나만」과 남의 것에는 없다)", async () => {
    await setup();
    await click(item("독서 기록"));
    expect(byText("공개 요청")).toBeUndefined();
    await click(item("현장체험학습 신청"));
    expect(byText("공개 요청")).toBeUndefined();
  });

  it("요청하면 줄에 「요청됨」이 보이고, 다시 누르면 거둔다", async () => {
    mockUser = { _id: "u2", auth: "member" };
    await setup();
    await click(item("현장체험학습 신청"));
    await click(byText("공개 요청"));
    expect(mockApi.UTemplatePublishRequest).toHaveBeenCalledWith({
      params: { _id: "t1" },
      data: { requested: true, acceptNameCheck: undefined },
    });
    expect(metaOf("현장체험학습 신청")).toContain("요청됨");
    await click(byText("요청 취소"));
    expect(mockApi.UTemplatePublishRequest).toHaveBeenLastCalledWith({
      params: { _id: "t1" },
      data: { requested: false, acceptNameCheck: undefined },
    });
    expect(metaOf("현장체험학습 신청")).not.toContain("요청됨");
    expect(byText("공개 요청")).toBeTruthy();
  });

  it("이름 검사에 걸리면 찾은 것을 보여 주고, 「그대로 진행」을 누르면 요청한다", async () => {
    mockUser = { _id: "u9", auth: "admin" };
    mockApi.UTemplatePublishRequest.mockRejectedValueOnce({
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
    await click(item("현장체험학습 신청"));
    await click(byText("공개 요청"));
    expect(ALERT_ERROR).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "sample@example.com",
    );
    expect(metaOf("현장체험학습 신청")).not.toContain("요청됨");
    await click(byText("그대로 진행"));
    expect(mockApi.UTemplatePublishRequest).toHaveBeenLastCalledWith({
      params: { _id: "t1" },
      data: { requested: true, acceptNameCheck: true },
    });
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(metaOf("현장체험학습 신청")).toContain("요청됨");
  });
});
