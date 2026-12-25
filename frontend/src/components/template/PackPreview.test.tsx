/**
 * 꾸러미 미리 보기의 맞추기(#2808): 맞출 이름이 있을 때만 고르는 칸이 나오고, 고르면 그 짝으로 미리 보기를 다시 부른다.
 * 맞출 것이 없는 꾸러미는 전과 같이 보인다(칸이 생기지 않고, 보내는 값에 맞추기가 없다).
 */
import { act, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import { TPackPlan, TPackTarget } from "types/template";
import PackPreview from "./PackPreview";

const mockApi = { CPreviewPack: jest.fn() };
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockApi,
}));

const PAYLOAD = {
  formArchive: [{ label: "학적 등록" }],
  forms: [{ type: "print" as const, title: "성적표" }],
};
const PLAN: TPackPlan = {
  school: { _id: "s" },
  season: { _id: "t" },
  items: [
    { part: "formArchive", name: "학적 등록", action: "add" },
    { part: "print", name: "성적표", action: "add" },
  ],
};
const MATCH: TPackPlan["match"] = [
  {
    kind: "term",
    names: [{ from: "1학기", to: "" }],
    options: ["1쿼터", "2쿼터"],
  },
  {
    kind: "grade",
    names: [
      { from: "1학년", to: "1학년" },
      { from: "2학년", to: "" },
    ],
    options: ["1학년", "7학년"],
  },
];
const TARGET: TPackTarget = {
  school: "s",
  season: "t",
  parts: ["formArchive", "formEvaluation", "timetable", "syllabus", "print"],
};

let container: HTMLDivElement;
let root: Root;
let latest: TPackTarget;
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

const Host = ({ result = null }: { result?: TPackPlan | null }) => {
  const [target, setTarget] = useState(TARGET);
  latest = target;
  return (
    <PackPreview
      templateId="p1"
      payload={PAYLOAD}
      seasons={[{ _id: "t", year: "2031학년도", term: "1쿼터" }]}
      target={target}
      onTarget={setTarget}
      result={result}
      onCanApply={() => {}}
    />
  );
};
const setup = async (plan: TPackPlan, result: TPackPlan | null = null) => {
  mockApi.CPreviewPack.mockReset().mockResolvedValue({ plan });
  await act(async () => {
    root.render(<Host result={result} />);
  });
};
const matchSection = () => container.querySelector('[aria-label="맞추기"]');
const rows = () =>
  Array.from(matchSection()?.querySelectorAll("label") ?? []).map((row) => {
    const select = row.querySelector("select")!;
    return `${row.querySelector("span")?.textContent} → ${select.value || "(그대로)"}`;
  });
const pick = async (from: string, value: string) => {
  const row = Array.from(matchSection()!.querySelectorAll("label")).find(
    (one) => one.querySelector("span")?.textContent === from,
  );
  const select = row!.querySelector("select")!;
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
};

describe("꾸러미 미리 보기의 맞추기", () => {
  it("맞출 것이 없는 꾸러미는 칸이 생기지 않고, 보내는 값에 맞추기가 없다", async () => {
    await setup(PLAN);
    expect(matchSection()).toBeNull();
    expect(container.querySelectorAll("select")).toHaveLength(1);
    expect(mockApi.CPreviewPack).toHaveBeenCalledTimes(1);
    expect(mockApi.CPreviewPack).toHaveBeenCalledWith({
      params: { _id: "p1" },
      data: TARGET,
    });
    expect(Object.keys(mockApi.CPreviewPack.mock.calls[0][0].data)).toEqual([
      "school",
      "season",
      "parts",
    ]);
  });

  it("맞출 이름을 종류마다 보여 준다. 같은 이름이 있으면 그것이 기본값이고 없으면 비어 있다", async () => {
    await setup({ ...PLAN, match: MATCH });
    expect(
      Array.from(matchSection()!.querySelectorAll('[role="group"]')).map(
        (one) => one.getAttribute("aria-label"),
      ),
    ).toEqual(["학기", "학년"]);
    expect(rows()).toEqual([
      "1학기 → (그대로)",
      "1학년 → 1학년",
      "2학년 → (그대로)",
    ]);
    expect(
      Array.from(matchSection()!.querySelector("select")!.options).map(
        (one) => one.textContent,
      ),
    ).toEqual(["그대로", "1쿼터", "2쿼터"]);
  });

  it("고르면 그 짝을 실어 미리 보기를 다시 부르고, 부르는 동안에도 칸이 남는다", async () => {
    await setup({ ...PLAN, match: MATCH });
    let resolve: (value: { plan: TPackPlan }) => void = () => {};
    mockApi.CPreviewPack.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    await pick("1학기", "1쿼터");
    expect(latest.match).toEqual({ term: { "1학기": "1쿼터" } });
    expect(mockApi.CPreviewPack).toHaveBeenLastCalledWith({
      params: { _id: "p1" },
      data: { ...TARGET, match: { term: { "1학기": "1쿼터" } } },
    });
    expect(rows()[0]).toBe("1학기 → 1쿼터");
    await act(async () => {
      resolve({ plan: { ...PLAN, match: MATCH } });
    });

    // 같은 이름이 있던 것을 비우면 빈 글자를 보내 그대로 둔다
    await pick("1학년", "");
    expect(latest.match).toEqual({
      term: { "1학기": "1쿼터" },
      grade: { "1학년": "" },
    });
    expect(rows()).toEqual([
      "1학기 → 1쿼터",
      "1학년 → (그대로)",
      "2학년 → (그대로)",
    ]);
  });

  it("적용한 결과를 보일 때는 맞추기 칸이 없다", async () => {
    await setup(
      { ...PLAN, match: MATCH },
      {
        ...PLAN,
        complete: true,
        items: PLAN.items.map((item) => ({ ...item, status: "done" as const })),
      },
    );
    expect(matchSection()).toBeNull();
    expect(mockApi.CPreviewPack).not.toHaveBeenCalled();
  });
});
