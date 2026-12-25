/**
 * 보드 활동 템플릿(#2786): 활동 만들기 메뉴의 「템플릿」(고르기·적용)과
 * 활동 카드 메뉴의 「템플릿으로 저장」(수정할 수 있는 사람에게만).
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import AltFormList from "./AltFormList";
import { boardActivityPreviewRows } from "./ActivityTemplateDialogs";

jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: { _id: "u1", academyId: "a", auth: "member" },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "teacher", season: "season1" },
  }),
}));
jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: "modern", theme: "light" }),
}));
jest.mock("hooks/useAPIv2", () => {
  const domain = () =>
    new Proxy(
      {},
      {
        get: () => () =>
          Promise.resolve({ rows: [], forms: [], count: 0, approvals: [] }),
      },
    );
  const api = new Proxy({}, { get: () => domain() });
  return { __esModule: true, default: () => api, ALERT_ERROR: jest.fn() };
});
const mockTemplateApi = {
  RTemplates: jest.fn(),
  RTemplate: jest.fn(),
  CTemplate: jest.fn(),
  CApplyTemplate: jest.fn(),
  DTemplate: jest.fn(),
};
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockTemplateApi,
}));
jest.mock("./PendingApprovalsPanel", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    __esModule: true,
    // 결재 목록을 다 불러온 것처럼 알려 활동 목록이 그려지게 한다
    default: ({ onSettled }: { onSettled?: () => void }) => {
      useEffect(() => {
        onSettled?.();
      }, [onSettled]);
      return null;
    },
  };
});

const board: any = {
  _id: "b1",
  name: "보드",
  school: "s",
  members: [{ user: "u1", role: "writer" }],
};
const forms: any[] = [
  {
    _id: "mine",
    title: "내 활동",
    creator: "u1",
    isDraft: false,
    fields: [],
    settings: {},
  },
  {
    _id: "theirs",
    title: "남의 활동",
    creator: "u2",
    isDraft: false,
    fields: [],
    settings: {},
  },
];
const TEMPLATE = {
  _id: "t1",
  kind: "boardActivity",
  title: "독서 기록",
  scope: "school",
  createdBy: "u2",
  createdByName: "시험교사12",
  version: 1,
  academyId: "a",
};

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  mockTemplateApi.RTemplates.mockReset().mockResolvedValue({
    templates: [TEMPLATE],
  });
  mockTemplateApi.RTemplate.mockReset().mockResolvedValue({
    template: {
      ...TEMPLATE,
      payload: {
        fields: [{ _id: "f1", label: "책 제목", type: "text", order: 0 }],
      },
    },
  });
  mockTemplateApi.CTemplate.mockReset().mockResolvedValue({
    template: { ...TEMPLATE, _id: "t2" },
  });
  mockTemplateApi.CApplyTemplate.mockReset().mockResolvedValue({
    form: { _id: "new1", title: "독서 기록", isDraft: true },
    people: { restored: 1, missing: 2 },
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
const startsWith = (text: string) =>
  buttons().find((b) => (b.textContent || "").startsWith(text));
const menuItems = () =>
  Array.from(container.querySelectorAll(`[class*="formActionItem"]`)).map(
    (el) => el.textContent,
  );
const menuItem = (text: string) =>
  Array.from(container.querySelectorAll(`[class*="formActionItem"]`)).find(
    (el) => el.textContent === text,
  );
const moreButtons = () => buttons().filter((b) => b.title === "더보기");
const click = async (el: Element | undefined | null) => {
  if (!el) throw new Error("element not found");
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

function setup(props: Record<string, any> = {}) {
  const handlers = {
    onTemplateApplied: jest.fn(),
    onNotice: jest.fn(),
    onRefresh: jest.fn(),
  };
  act(() => {
    root.render(
      <MemoryRouter>
        <AltFormList
          board={board}
          forms={forms}
          isLoading={false}
          myRole="writer"
          canManage
          canModifyForm={(form) => String(form.creator) === "u1"}
          onFormClick={jest.fn()}
          onRespondForm={jest.fn()}
          onOpenSheet={jest.fn()}
          onCreateForm={jest.fn()}
          onCopyFormLink={jest.fn()}
          {...handlers}
          {...props}
        />
      </MemoryRouter>,
    );
  });
  return handlers;
}

describe("활동 만들기 메뉴의 「템플릿」", () => {
  it("메뉴에 「템플릿」이 있고, 누르면 보이는 템플릿 목록이 열린다", async () => {
    setup();
    await click(container.querySelector('button[aria-label="활동 만들기"]'));
    expect(menuItems()).toEqual([
      "새로 만들기",
      "템플릿",
      "파일로 만들기 (JSON)",
    ]);
    await click(byText("템플릿"));
    expect(mockTemplateApi.RTemplates).toHaveBeenCalledWith({
      query: { kind: ["boardActivity"], scope: ["private", "school"] },
    });
    expect(startsWith("독서 기록")).toBeTruthy();
    expect(byText("새로 만들기")).toBeUndefined();
  });

  it("고르면 응답 화면과 칸 목록을 미리 보고, 적용하면 이 보드에 만들어 편집 화면으로 넘긴다(되살리지 못한 수와 함께)", async () => {
    const { onTemplateApplied } = setup();
    await click(container.querySelector('button[aria-label="활동 만들기"]'));
    await click(byText("템플릿"));
    await click(startsWith("독서 기록"));
    // 「응답 화면」: 응답자가 보는 모양(칸 이름과 빈 입력 칸)
    expect(container.querySelector(".look")?.textContent).toContain("책 제목");
    expect(container.querySelector("ol")).toBeNull();
    await click(byText("칸 목록"));
    expect(container.querySelector("ol")?.textContent).toContain("책 제목");
    await click(byText("적용"));
    expect(mockTemplateApi.CApplyTemplate).toHaveBeenCalledWith({
      params: { _id: "t1" },
      data: { board: "b1", season: "season1" },
    });
    expect(onTemplateApplied).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "new1" }),
      { restored: 1, missing: 2 },
    );
    // 창은 닫힌다
    expect(byText("적용")).toBeUndefined();
  });

  it("활동을 만들 수 없는 사람에게는 만들기 단추(와 「템플릿」)가 없다", () => {
    setup({ canManage: false, myRole: "reader" });
    expect(
      container.querySelector('button[aria-label="활동 만들기"]'),
    ).toBeNull();
    expect(byText("템플릿")).toBeUndefined();
  });
});

describe("활동 카드 메뉴의 「템플릿으로 저장」", () => {
  it("그 활동을 수정할 수 있는 사람에게만 보인다", async () => {
    setup();
    const [mine, theirs] = moreButtons();
    await click(mine);
    expect(menuItems()).toContain("템플릿으로 저장");
    await click(mine);
    await click(theirs);
    expect(menuItems()).toContain("복제");
    expect(menuItems()).not.toContain("템플릿으로 저장");
  });

  it("이름과 공유 범위를 정해 저장하고, 저장했다고 한 줄로 알린다", async () => {
    const { onNotice } = setup();
    await click(moreButtons()[0]);
    await click(menuItem("템플릿으로 저장"));
    expect(
      (container.querySelector("#template-save-title") as HTMLInputElement)
        .value,
    ).toBe("내 활동");
    await click(byText("우리 학교"));
    await click(byText("저장"));
    expect(mockTemplateApi.CTemplate).toHaveBeenCalledWith({
      data: {
        kind: "boardActivity",
        source: "mine",
        title: "내 활동",
        category: "etc",
        scope: "school",
      },
    });
    expect(onNotice).toHaveBeenCalledWith("템플릿으로 저장했습니다.");
    expect(container.querySelector("#template-save-title")).toBeNull();
  });
});

describe("미리 보기 줄(보드 활동)", () => {
  it("칸을 순서대로, 이름과 종류로 보여 준다. 이름이 없으면 종류를 이름 자리에 쓴다", () => {
    const rows = boardActivityPreviewRows({
      fields: [
        { _id: "b", label: "내 생각", type: "textarea", order: 1 },
        { _id: "a", label: "책 제목", type: "text", order: 0 },
        { _id: "c", label: "", type: "date", order: 2 },
      ],
    });
    expect(rows.map((row) => row.key)).toEqual(["a", "b", "c"]);
    expect(rows[0].label).toBe("책 제목");
    expect(rows[0].meta).toBeTruthy();
    expect(rows[2].label).toBeTruthy();
    expect(rows[2].meta).toBeUndefined();
    expect(boardActivityPreviewRows(null)).toEqual([]);
  });
});
