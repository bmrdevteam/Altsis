/**
 * 소유자의 「공개 템플릿」 관리(#2801, 앞 단계 #2798): 목록, 「전체」로 올리기(이름 검사), 내리기, 거절, 지우기.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import i18n from "i18n";
import PublicTemplates from "./PublicTemplates";

const mockApi = {
  RTemplates: jest.fn(),
  UTemplateScope: jest.fn(),
  UTemplatePublishRequest: jest.fn(),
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

const base = { version: 1, locale: "ko" };
const TEMPLATES = [
  {
    ...base,
    _id: "g1",
    kind: "pack",
    title: "프로젝트 학교 방식",
    scope: "global",
    academyId: "bmr",
  },
  {
    ...base,
    _id: "r1",
    kind: "boardActivity",
    title: "강의실 신청",
    scope: "school",
    academyId: "saebom",
    publishRequestedAt: "2031-03-02T00:00:00Z",
  },
  {
    ...base,
    _id: "s1",
    kind: "pack",
    title: "우리 학교 방식",
    scope: "school",
    academyId: "saebom",
  },
];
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
  // 서버는 올리거나 내리면 요청 표시를 지운 템플릿을 돌려준다
  mockApi.UTemplateScope.mockReset().mockImplementation(
    async ({ params, data }: any) => {
      const { publishRequestedAt, ...found } = TEMPLATES.find(
        (one) => one._id === params._id,
      ) as any;
      return { template: { ...found, scope: data.scope } };
    },
  );
  mockApi.UTemplatePublishRequest.mockReset().mockImplementation(
    async ({ params }: any) => {
      const { publishRequestedAt, ...found } = TEMPLATES.find(
        (one) => one._id === params._id,
      ) as any;
      return { template: found };
    },
  );
  mockApi.DTemplate.mockReset().mockResolvedValue({});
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
    Array.from(one.firstElementChild?.children ?? [])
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

describe("공개 템플릿 관리", () => {
  it("종류를 가리지 않고 읽어 「전체」·「요청」·「학원 꾸러미」로 나눠 보여 준다(종류·학원 ID·언어와 함께)", () => {
    expect(mockApi.RTemplates).toHaveBeenCalledWith({ query: {} });
    expect(rowsOf("전체")).toEqual([
      "프로젝트 학교 방식 | 꾸러미 · bmr · KO | 내리기삭제",
    ]);
    expect(rowsOf("요청")).toEqual([
      "강의실 신청 | 보드 활동 · saebom · KO | 전체로거절",
    ]);
    expect(rowsOf("학원 꾸러미")).toEqual([
      "우리 학교 방식 | 꾸러미 · saebom · KO | 전체로",
    ]);
  });

  it("요청을 「전체로」 올리면 「전체」 목록으로 옮긴다", async () => {
    await click(button("요청", "전체로"));
    expect(mockApi.UTemplateScope).toHaveBeenCalledWith({
      params: { _id: "r1" },
      data: { scope: "global", acceptNameCheck: undefined },
    });
    expect(rowsOf("전체")).toHaveLength(2);
    expect(listOf("요청")).toBeNull();
  });

  it("올릴 때 이름 검사에 걸리면 그 줄 아래에 찾은 것을 보여 주고, 「그대로 진행」을 누르면 올린다", async () => {
    mockApi.UTemplateScope.mockRejectedValueOnce(NAME_CHECK_STOP);
    await click(button("요청", "전체로"));
    expect(ALERT_ERROR).not.toHaveBeenCalled();
    expect(rowsOf("요청")).toHaveLength(1);
    expect(listOf("요청")?.querySelector('[role="alert"]')?.textContent).toBe(
      "이름 검사 1가람솔문의: 가람솔 선생님신청 안내 · 이름",
    );
    await click(button("요청", "그대로 진행"));
    expect(mockApi.UTemplateScope).toHaveBeenLastCalledWith({
      params: { _id: "r1" },
      data: { scope: "global", acceptNameCheck: true },
    });
    expect(rowsOf("전체")).toHaveLength(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("한 줄에서 본 이름 검사 결과로 다른 줄을 그대로 올리지 않는다", async () => {
    mockApi.UTemplateScope.mockRejectedValueOnce(NAME_CHECK_STOP);
    await click(button("요청", "전체로"));
    await click(button("학원 꾸러미", "전체로"));
    expect(mockApi.UTemplateScope).toHaveBeenLastCalledWith({
      params: { _id: "s1" },
      data: { scope: "global", acceptNameCheck: undefined },
    });
  });

  it("「거절」을 누르면 요청을 거두고 목록에서 뺀다", async () => {
    await click(button("요청", "거절"));
    expect(mockApi.UTemplatePublishRequest).toHaveBeenCalledWith({
      params: { _id: "r1" },
      data: { requested: false },
    });
    expect(listOf("요청")).toBeNull();
    expect(rowsOf("전체")).toHaveLength(1);
  });

  it("「내리기」를 누르면 「전체」에서 내린다(꾸러미는 「학원 꾸러미」로 돌아간다)", async () => {
    await click(button("전체", "내리기"));
    expect(mockApi.UTemplateScope).toHaveBeenCalledWith({
      params: { _id: "g1" },
      data: { scope: "school", acceptNameCheck: undefined },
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

  it("한국어가 섞이지 않는다(템플릿 이름은 자료다)", async () => {
    mockApi.RTemplates.mockResolvedValue({
      templates: TEMPLATES.map((one, index) => ({
        ...one,
        title: `Template ${index}`,
      })),
    });
    mockApi.UTemplateScope.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          nameCheck: {
            total: 2,
            findings: [
              {
                type: "phone",
                text: "010-1234-5678",
                where: "",
                excerpt: "010-1234-5678",
                count: 1,
              },
            ],
          },
        },
      },
    });
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    await act(async () => {
      root.render(<PublicTemplates key="en" />);
    });
    await click(button("Requests", "To All"));
    await click(button("All", "Delete"));
    expect(container.textContent).toBe(
      "Public templatesAllTemplate 0Pack · bmr · KOTake downConfirm delete" +
        "RequestsTemplate 1Board activity · saebom · KOProceed anywayDecline" +
        "Name check 2010-1234-5678Phone number1 more" +
        "Academy packsTemplate 2Pack · saebom · KOTo All",
    );
  });
});
