/**
 * 학원 추가 화면의 「시작 양식」 고르기(#2798): 빈 학원 · 「전체」 꾸러미, 담긴 것 보기, 갈래 빼기.
 */
import { act, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import StarterPackPicker from "./StarterPackPicker";
import { TStarterDraft } from "./starter";

const mockApi = { RTemplates: jest.fn(), RTemplate: jest.fn() };
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockApi,
}));

const PACKS = [
  {
    _id: "p1",
    kind: "pack",
    title: "프로젝트 학교 방식",
    scope: "global",
    version: 1,
    academyId: "a",
  },
  {
    _id: "p2",
    kind: "pack",
    title: "기본",
    scope: "global",
    version: 1,
    academyId: "b",
  },
];
const PAYLOAD = {
  formArchive: [{ label: "학적 등록" }, { label: "인적 사항" }],
  formEvaluation: [{ label: "자기평가" }],
  forms: [{ type: "print", title: "생활기록부" }],
};

let container: HTMLDivElement;
let root: Root;
let latest: TStarterDraft | null;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  latest = null;
  mockApi.RTemplates.mockReset().mockResolvedValue({ templates: PACKS });
  mockApi.RTemplate.mockReset().mockImplementation(async ({ params }: any) => ({
    template: {
      ...PACKS.find((one) => one._id === params._id),
      payload: PAYLOAD,
    },
  }));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

type THostProps = Partial<
  Pick<
    React.ComponentProps<typeof StarterPackPicker>,
    "scope" | "emptyLabel" | "fields"
  >
>;
const Host = (props: THostProps) => {
  const [value, setValue] = useState<TStarterDraft | null>(null);
  latest = value;
  return (
    <StarterPackPicker
      value={value}
      onChange={setValue}
      fallback={{ schoolId: "saebom", schoolName: "새봄학교" }}
      {...props}
    />
  );
};
const setup = async (props: THostProps = {}) => {
  await act(async () => {
    root.render(<Host {...props} />);
  });
};
const radios = () =>
  Array.from(container.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
const radio = (title: string) =>
  radios().find((one) => one.textContent === title);
const click = async (el: Element | undefined | null) => {
  if (!el) throw new Error("element not found");
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};
const partLabels = () =>
  Array.from(container.querySelectorAll("li label")).map(
    (one) => one.textContent,
  );
const input = (label: string) => {
  const found = Array.from(container.querySelectorAll("label")).find(
    (one) => one.textContent === label,
  );
  return container.querySelector<HTMLInputElement>(
    `#${CSS.escape(found?.getAttribute("for") || "none")}`,
  );
};
const type = (el: HTMLInputElement | null, value: string) => {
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

describe("시작 양식 고르기", () => {
  it("「전체」 꾸러미만 불러와 빈 학원과 함께 보여 주고, 처음에는 빈 학원이다", async () => {
    await setup();
    expect(mockApi.RTemplates).toHaveBeenCalledWith({
      query: { kind: "pack", scope: "global" },
    });
    expect(
      radios().map(
        (one) => `${one.textContent}:${one.getAttribute("aria-checked")}`,
      ),
    ).toEqual(["빈 학원:true", "프로젝트 학교 방식:false", "기본:false"]);
    expect(latest).toBeNull();
    expect(container.querySelectorAll("input")).toHaveLength(0);
  });

  it("꾸러미를 고르면 담긴 것을 갈래마다 수와 함께 보여 주고, 첫 학교·학기 칸이 나온다", async () => {
    await setup();
    await click(radio("프로젝트 학교 방식"));
    expect(mockApi.RTemplate).toHaveBeenCalledWith({ params: { _id: "p1" } });
    expect(partLabels()).toEqual(["기록 양식2", "평가 항목1", "출력1"]);
    expect(latest).toMatchObject({
      template: "p1",
      parts: [
        "formArchive",
        "formEvaluation",
        "timetable",
        "syllabus",
        "print",
      ],
      term: "1학기",
    });
    // 비워 둔 학교 칸에는 학원의 ID·이름이 흐린 글로 보인다
    expect(input("학교 ID")?.placeholder).toBe("saebom");
    expect(input("학교 이름")?.placeholder).toBe("새봄학교");
    expect(input("학기")?.value).toBe("1학기");
  });

  it("갈래를 꺼서 뺀다", async () => {
    await setup();
    await click(radio("프로젝트 학교 방식"));
    const boxes = Array.from(
      container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    );
    expect(boxes.map((one) => one.checked)).toEqual([true, true, true]);
    await click(boxes[1]);
    expect(latest?.parts).toEqual([
      "formArchive",
      "timetable",
      "syllabus",
      "print",
    ]);
    await click(boxes[1]);
    expect(latest?.parts).toContain("formEvaluation");
  });

  it("적은 학교·학기 이름은 꾸러미를 바꿔도 남고, 빈 학원으로 돌아가면 값이 없다", async () => {
    await setup();
    await click(radio("프로젝트 학교 방식"));
    type(input("학교 ID"), "high");
    type(input("학년도"), "2032학년도");
    await click(
      Array.from(
        container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
      )[0],
    );
    await click(radio("기본"));
    expect(latest).toMatchObject({
      template: "p2",
      schoolId: "high",
      year: "2032학년도",
    });
    expect(latest?.parts).toHaveLength(5);
    await click(radio("빈 학원"));
    expect(latest).toBeNull();
  });

  it("학교 추가 창(#2808): 우리 학교·전체 꾸러미를 불러오고, 빈 쪽의 이름과 적을 칸을 바꿔 쓴다", async () => {
    const scope = ["school", "global"] as ("school" | "global")[];
    await setup({ scope, emptyLabel: "빈 학교", fields: ["year", "term"] });
    expect(mockApi.RTemplates).toHaveBeenCalledTimes(1);
    expect(mockApi.RTemplates).toHaveBeenCalledWith({
      query: { kind: "pack", scope },
    });
    expect(radios().map((one) => one.textContent)).toEqual([
      "빈 학교",
      "프로젝트 학교 방식",
      "기본",
    ]);
    await click(radio("프로젝트 학교 방식"));
    expect(partLabels()).toEqual(["기록 양식2", "평가 항목1", "출력1"]);
    expect(input("학교 ID")).toBeNull();
    expect(input("학교 이름")).toBeNull();
    expect(input("학기")?.value).toBe("1학기");
    type(input("학년도"), "2032학년도");
    expect(latest).toMatchObject({ template: "p1", year: "2032학년도" });
    // 범위를 그릴 때마다 새 배열로 줘도 목록을 다시 부르지 않는다
    expect(mockApi.RTemplates).toHaveBeenCalledTimes(1);
  });

  it("목록을 불러오지 못하면 알리고 다시 시도할 수 있다. 빈 학원은 그대로 고를 수 있다", async () => {
    mockApi.RTemplates.mockRejectedValueOnce(new Error("offline"));
    await setup();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "불러오지 못했습니다.",
    );
    expect(radios().map((one) => one.textContent)).toEqual(["빈 학원"]);
    await click(
      Array.from(container.querySelectorAll("button")).find(
        (one) => one.textContent === "다시 시도",
      ),
    );
    expect(radios()).toHaveLength(3);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("담긴 것을 읽지 못한 꾸러미로는 시작하지 않는다(빈 학원으로 돌아간다)", async () => {
    mockApi.RTemplate.mockRejectedValueOnce(new Error("offline"));
    await setup();
    await click(radio("프로젝트 학교 방식"));
    expect(latest).toBeNull();
    expect(radio("빈 학원")?.getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
  });
});
