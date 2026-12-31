/**
 * 활동 만들기 단추: 새로 만들기와 파일(JSON)로 만들기를 한 메뉴로 보여 준다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import AltFormList from "./AltFormList";

jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: { _id: "u1", academyId: "a", auth: "member" },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "teacher" },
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
      }
    );
  const api = new Proxy({}, { get: () => domain() });
  return {
    __esModule: true,
    default: () => api,
    ALERT_ERROR: jest.fn(),
  };
});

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
  members: [{ user: "u1", role: "admin" }],
};

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const buttons = () => Array.from(container.querySelectorAll("button"));
const byText = (t: string) => buttons().find((b) => b.textContent === t);
const createBtn = () =>
  container.querySelector(
    'button[aria-label="활동 만들기"]'
  ) as HTMLButtonElement;

function click(el: Element | undefined | null) {
  if (!el) throw new Error("element not found");
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function setup(onCreateForm = jest.fn(), forms: any[] = []) {
  act(() => {
    root.render(
      <MemoryRouter>
        <AltFormList
          board={board}
          forms={forms}
          isLoading={false}
          myRole="admin"
          canManage
          canDeleteAnyRow
          canModifyForm={() => true}
          onFormClick={jest.fn()}
          onRespondForm={jest.fn()}
          onViewDrafts={jest.fn()}
          onViewMyResponses={jest.fn()}
          onOpenSheet={jest.fn()}
          onCreateForm={onCreateForm}
          onRefresh={jest.fn()}
          onCopyFormLink={jest.fn()}
          openApprovalRowId={null}
          onPendingApprovalCountChange={jest.fn()}
          onGradeTodoCountChange={jest.fn()}
        />
      </MemoryRouter>
    );
  });
  return onCreateForm;
}

describe("활동 만들기 메뉴", () => {
  it("따로 있던 업로드 단추가 없고, 만들기 단추 하나만 있다", () => {
    setup();
    expect(createBtn()).toBeTruthy();
    expect(buttons().some((b) => b.title === "JSON 가져오기")).toBe(false);
    expect(byText("새로 만들기")).toBeUndefined();
  });

  it("누르면 새로 만들기·파일로 만들기 메뉴가 열리고, 새로 만들기는 빌더를 연다", () => {
    const onCreateForm = setup();
    click(createBtn());
    expect(createBtn().getAttribute("aria-expanded")).toBe("true");
    expect(byText("새로 만들기")).toBeTruthy();
    expect(byText("파일로 만들기 (JSON)")).toBeTruthy();

    click(byText("새로 만들기"));
    expect(onCreateForm).toHaveBeenCalledTimes(1);
    expect(byText("새로 만들기")).toBeUndefined();
  });

  it("파일로 만들기는 JSON 파일 선택 창을 연다", () => {
    setup();
    const input = container.querySelector(
      'input[type="file"][accept=".json"]'
    ) as HTMLInputElement;
    const pick = jest.spyOn(input, "click").mockImplementation(() => {});
    click(createBtn());
    click(byText("파일로 만들기 (JSON)"));
    expect(pick).toHaveBeenCalledTimes(1);
    expect(byText("파일로 만들기 (JSON)")).toBeUndefined();
  });

  it("바깥을 누르거나 Esc를 누르면 닫힌다", () => {
    setup();
    click(createBtn());
    act(() => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(byText("새로 만들기")).toBeUndefined();

    click(createBtn());
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(byText("새로 만들기")).toBeUndefined();
  });
});

describe("할 일 칩", () => {
  // 필수·미제출(할 일) 1개 + 진행 중 선택 활동 1개
  const forms: any[] = [
    {
      _id: "todo1",
      title: "독후감",
      isDraft: false,
      fields: [],
      settings: { requiredMode: true },
      members: { groups: {}, users: [{ user: "u1", userId: "u1", userName: "교사" }] }, // 응답자로 직접 정한 사람에게만 할 일이다
      myResponseCount: 0,
      mySubmitted: false,
    },
    {
      _id: "open1",
      title: "자유 활동",
      isDraft: false,
      fields: [],
      settings: {},
      myResponseCount: 0,
    },
  ];
  const chip = (label: string) =>
    buttons().find(
      (b) =>
        b.getAttribute("aria-pressed") !== null &&
        (b.textContent || "").startsWith(label)
    );

  it("할 일 칩을 눌러도 검색·칩이 남아 전체로 돌아갈 수 있다", () => {
    setup(jest.fn(), forms);
    expect(chip("할 일")).toBeTruthy();

    click(chip("할 일"));
    expect(chip("할 일")?.getAttribute("aria-pressed")).toBe("true");
    expect(chip("전체")).toBeTruthy();
    expect(
      container.querySelector('input[placeholder*="키워드 검색"]')
    ).toBeTruthy();
    // 활동 목록은 숨긴다
    expect(container.textContent).not.toContain("자유 활동");

    click(chip("전체"));
    expect(chip("전체")?.getAttribute("aria-pressed")).toBe("true");
    expect(container.textContent).toContain("자유 활동");
  });
});
