/**
 * 소유자의 「전체」 꾸러미 관리(#2798): 목록, 「전체」로 올리기, 내리기, 지우기.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import i18n from "i18n";
import GlobalPacks from "./GlobalPacks";

const mockApi = {
  RTemplates: jest.fn(),
  UTemplateScope: jest.fn(),
  DTemplate: jest.fn(),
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

const PACKS = [
  {
    _id: "g1",
    kind: "pack",
    title: "프로젝트 학교 방식",
    scope: "global",
    version: 1,
    academyId: "bmr",
  },
  {
    _id: "s1",
    kind: "pack",
    title: "우리 학교 방식",
    scope: "school",
    version: 1,
    academyId: "saebom",
  },
];

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(async () => {
  mockApi.RTemplates.mockReset().mockResolvedValue({ templates: PACKS });
  mockApi.UTemplateScope.mockReset().mockImplementation(
    async ({ params, data }: any) => ({
      template: {
        ...PACKS.find((one) => one._id === params._id),
        scope: data.scope,
      },
    }),
  );
  mockApi.DTemplate.mockReset().mockResolvedValue({});
  ALERT_ERROR.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<GlobalPacks />);
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const listOf = (label: string) =>
  container.querySelector(`ul[aria-label="${label}"]`);
const rowsOf = (label: string) =>
  Array.from(listOf(label)?.querySelectorAll("li") ?? []).map((one) =>
    Array.from(one.children)
      .map((child) => child.textContent)
      .join(" | "),
  );
const button = (label: string, text: string) =>
  Array.from(listOf(label)?.querySelectorAll("button") ?? []).find(
    (one) => one.textContent === text,
  );
const click = async (el: Element | undefined | null) => {
  if (!el) throw new Error("element not found");
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

describe("「전체」 꾸러미 관리", () => {
  it("「전체」 꾸러미와 학원의 꾸러미를 나눠 보여 준다(학원 ID와 함께)", () => {
    expect(mockApi.RTemplates).toHaveBeenCalledWith({
      query: { kind: "pack" },
    });
    expect(rowsOf("전체")).toEqual(["프로젝트 학교 방식 | bmr | 내리기삭제"]);
    expect(rowsOf("학원 꾸러미")).toEqual(["우리 학교 방식 | saebom | 전체로"]);
  });

  it("「전체로」를 누르면 올리고 「전체」 목록으로 옮긴다", async () => {
    await click(button("학원 꾸러미", "전체로"));
    expect(mockApi.UTemplateScope).toHaveBeenCalledWith({
      params: { _id: "s1" },
      data: { scope: "global" },
    });
    expect(rowsOf("전체")).toHaveLength(2);
    expect(listOf("학원 꾸러미")).toBeNull();
    expect(container.textContent).toContain("꾸러미가 없습니다.");
  });

  it("「내리기」를 누르면 「전체」에서 내린다", async () => {
    await click(button("전체", "내리기"));
    expect(mockApi.UTemplateScope).toHaveBeenCalledWith({
      params: { _id: "g1" },
      data: { scope: "school" },
    });
    expect(listOf("전체")).toBeNull();
    expect(rowsOf("학원 꾸러미")).toHaveLength(2);
  });

  it("지우기는 한 번 더 눌러야 한다", async () => {
    await click(button("전체", "삭제"));
    expect(mockApi.DTemplate).not.toHaveBeenCalled();
    await click(button("전체", "삭제 확인"));
    expect(mockApi.DTemplate).toHaveBeenCalledWith({ params: { _id: "g1" } });
    expect(listOf("전체")).toBeNull();
  });

  it("실패하면 알리고 목록은 그대로 둔다", async () => {
    mockApi.UTemplateScope.mockRejectedValueOnce(new Error("denied"));
    await click(button("학원 꾸러미", "전체로"));
    expect(ALERT_ERROR).toHaveBeenCalled();
    expect(rowsOf("학원 꾸러미")).toHaveLength(1);
    expect(button("학원 꾸러미", "전체로")?.disabled).toBe(false);
  });
});

describe("영어 화면", () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage("ko");
    });
  });

  it("한국어가 섞이지 않는다(꾸러미 이름은 자료다)", async () => {
    mockApi.RTemplates.mockResolvedValue({
      templates: PACKS.map((pack, index) => ({
        ...pack,
        title: `Pack ${index}`,
      })),
    });
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    await act(async () => {
      root.render(<GlobalPacks key="en" />);
    });
    await click(button("All", "Delete"));
    expect(container.textContent).toBe(
      "Starter packsAllPack 0bmrTake downConfirm deleteAcademy packsPack 1saebomTo All",
    );
  });
});
