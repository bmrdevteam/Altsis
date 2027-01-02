/**
 * 「템플릿으로 저장」 창(#2786): 이름과 공유 범위를 정해 저장한다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import TemplateSaveDialog from "./TemplateSaveDialog";

const mockApi = { CTemplate: jest.fn() };
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockApi,
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
}));
const { ALERT_ERROR } = jest.requireMock("hooks/useAPIv2");

/** 서버가 이름 검사에 걸려 멈춘 응답(409). 사람·번호는 지어낸 것이다 */
const NAME_CHECK_STOP = {
  response: {
    status: 409,
    data: {
      message: "TEMPLATE_NAME_CHECK_FOUND",
      nameCheck: {
        total: 3,
        findings: [
          {
            type: "userName",
            text: "가람솔",
            where: "신청 안내",
            excerpt: "문의: 가람솔 선생님",
            count: 1,
          },
          {
            type: "phone",
            text: "010-1234-5678",
            where: "",
            excerpt: "010-1234-5678",
            count: 2,
          },
        ],
      },
    },
  },
};

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  mockApi.CTemplate.mockReset().mockResolvedValue({
    template: { _id: "t1", title: "독서 기록" },
    left: 2,
  });
  ALERT_ERROR.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const byText = (text: string) =>
  Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent === text,
  );
const nameInput = () =>
  container.querySelector("#template-save-title") as HTMLInputElement;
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

function setup(
  kind: React.ComponentProps<
    typeof TemplateSaveDialog
  >["kind"] = "boardActivity",
) {
  const onSaved = jest.fn();
  const onClose = jest.fn();
  act(() => {
    root.render(
      <TemplateSaveDialog
        kind={kind}
        sourceId="form1"
        defaultTitle="독서 기록"
        onSaved={onSaved}
        onClose={onClose}
      />,
    );
  });
  return { onSaved, onClose };
}

describe("템플릿으로 저장", () => {
  it("이름은 원본 이름으로 채워지고, 공유 범위는 「나만」이 기본이다", async () => {
    const { onSaved } = setup();
    expect(nameInput().value).toBe("독서 기록");
    expect(byText("나만")?.getAttribute("aria-checked")).toBe("true");
    await click(byText("저장"));
    expect(mockApi.CTemplate).toHaveBeenCalledWith({
      data: {
        kind: "boardActivity",
        source: "form1",
        title: "독서 기록",
        category: "etc",
        scope: "private",
      },
    });
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "t1" }),
      2,
    );
  });

  it("이름과 공유 범위를 바꿔 저장한다", async () => {
    setup();
    type(nameInput(), "  학급 독서 기록  ");
    await click(byText("아카데미"));
    expect(byText("아카데미")?.getAttribute("aria-checked")).toBe("true");
    await click(byText("저장"));
    expect(mockApi.CTemplate).toHaveBeenCalledWith({
      data: {
        kind: "boardActivity",
        source: "form1",
        title: "학급 독서 기록",
        category: "etc",
        scope: "school",
      },
    });
  });

  it("분류(#2813)를 골라 저장한다. 고르지 않으면 「기타」다", async () => {
    setup();
    const select = container.querySelector(
      "#template-save-category",
    ) as HTMLSelectElement;
    expect(select.value).toBe("etc");
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual([
      "신청·결재",
      "활동지",
      "수업 활동",
      "기록·성찰",
      "조사·예약",
      "기타",
    ]);
    act(() => {
      select.value = "survey";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await click(byText("저장"));
    expect(mockApi.CTemplate.mock.calls[0][0].data.category).toBe("survey");
  });

  it("분류는 보드 활동만 고른다: 관리자 양식에는 칸이 없고 보내지도 않는다", async () => {
    setup("print");
    expect(container.querySelector("#template-save-category")).toBeNull();
    await click(byText("저장"));
    expect(mockApi.CTemplate.mock.calls[0][0].data).not.toHaveProperty(
      "category",
    );
  });

  it("누구나 「전체」를 바로 고른다(#2818): 범위는 나만 · 아카데미 · 전체이고 공개 요청은 없다", async () => {
    setup();
    expect(
      Array.from(container.querySelectorAll('[role="radio"]')).map(
        (b) => b.textContent,
      ),
    ).toEqual(["나만", "아카데미", "전체"]);
    await click(byText("전체"));
    await click(byText("저장"));
    expect(mockApi.CTemplate).toHaveBeenCalledWith({
      data: {
        kind: "boardActivity",
        source: "form1",
        title: "독서 기록",
        category: "etc",
        scope: "global",
      },
    });
  });

  it("이름 검사(#2801)에 걸리면 찾은 것을 보여 주고, 「그대로 진행」을 누르면 저장한다", async () => {
    mockApi.CTemplate.mockRejectedValueOnce(NAME_CHECK_STOP);
    const { onSaved } = setup();
    await click(byText("아카데미"));
    await click(byText("저장"));
    expect(ALERT_ERROR).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      "이름 검사 3가람솔문의: 가람솔 선생님신청 안내 · 이름010-1234-5678 ×2전화번호외 1건",
    );
    expect(byText("저장")).toBeUndefined();
    await click(byText("그대로 진행"));
    expect(mockApi.CTemplate).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ scope: "school", acceptNameCheck: true }),
    });
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "t1" }),
      2,
    );
  });

  it("찾은 것을 본 뒤 이름이나 나눔을 바꾸면 다시 검사한다", async () => {
    mockApi.CTemplate.mockRejectedValueOnce(NAME_CHECK_STOP);
    setup();
    await click(byText("아카데미"));
    await click(byText("저장"));
    await click(byText("나만"));
    expect(container.querySelector('[role="alert"]')).toBeNull();
    await click(byText("저장"));
    expect(mockApi.CTemplate.mock.calls[1][0].data.acceptNameCheck).toBe(
      undefined,
    );
  });

  it("이름이 비면 저장할 수 없다", async () => {
    setup();
    type(nameInput(), "   ");
    expect((byText("저장") as HTMLButtonElement).disabled).toBe(true);
  });

  it("저장에 실패하면 알리고 창을 그대로 둔다", async () => {
    mockApi.CTemplate.mockRejectedValue(new Error("denied"));
    const { onSaved } = setup();
    await click(byText("저장"));
    expect(ALERT_ERROR).toHaveBeenCalledTimes(1);
    expect(onSaved).not.toHaveBeenCalled();
    expect((byText("저장") as HTMLButtonElement).disabled).toBe(false);
  });
});
