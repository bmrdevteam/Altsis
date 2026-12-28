import { ReactElement, act } from "react";
import { createRoot, Root } from "react-dom/client";
import SkillSetupCard, { type SkillSetupCardProps } from "./SkillSetupCard";
import { skillLook } from "./cardTone";
import PrepChoices from "./PrepChoices";
import PrepSection from "./PrepSection";
import type { TAlterSetup } from "./setupCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

const mount = (ui: ReactElement) => {
  // eslint-disable-next-line testing-library/no-unnecessary-act -- react-dom/client root.render (Testing Library 아님)
  act(() => {
    root.render(ui);
  });
  return container.querySelector("[data-tone]") as HTMLElement;
};

const buttonByText = (el: HTMLElement, text: string) =>
  Array.from(el.querySelectorAll("button")).find(
    (b) => b.textContent === text
  ) as HTMLButtonElement | undefined;

const liveProps = (
  over: Partial<Extract<SkillSetupCardProps, { readOnly?: false }>> = {}
) => ({
  look: skillLook("evaluation-draft"),
  title: "평가 초안",
  parts: ["항목 3", "학생 8"],
  expanded: false,
  onToggle: jest.fn(),
  primaryLabel: "초안 작성",
  onStart: jest.fn(),
  canStart: true,
  blockReason: null,
  ...over,
});

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("SkillSetupCard (살아 있는 카드)", () => {
  const head = (el: HTMLElement) => el.querySelector("button[aria-expanded]") as HTMLButtonElement;

  it("접힌 카드: 이름과 고른 값, 시작 단추. 머리를 누르면 펼친다", () => {
    const props = liveProps();
    const card = mount(
      <SkillSetupCard {...props}>
        <div>설정 본문</div>
      </SkillSetupCard>
    );
    expect(card.getAttribute("aria-label")).toBe("평가 초안 설정");
    expect(card.dataset.tone).toBe("evaluation");
    expect(head(card).textContent).toBe("평가 초안항목 3 · 학생 8");
    expect(head(card).getAttribute("aria-expanded")).toBe("false");
    expect(container.querySelector(`[id="${head(card).getAttribute("aria-controls")}"]`)).not.toBeNull();
    expect(card.textContent).not.toContain("설정 본문");
    act(() => head(card).click());
    expect(props.onToggle).toHaveBeenCalledTimes(1);
  });

  it("펼친 카드: 본문이 보이고 머리가 aria-expanded=true", () => {
    const card = mount(
      <SkillSetupCard {...liveProps({ expanded: true })}>
        <div>설정 본문</div>
      </SkillSetupCard>
    );
    expect(card.textContent).toContain("설정 본문");
    expect(head(card).getAttribute("aria-expanded")).toBe("true");
  });

  it("시작 단추를 누르면 onStart 1회", () => {
    const props = liveProps();
    const card = mount(<SkillSetupCard {...props} />);
    act(() => buttonByText(card, "초안 작성")!.click());
    expect(props.onStart).toHaveBeenCalledTimes(1);
  });

  it("시작할 수 없으면 까닭이 이름 아래에 보이고 단추에 이어지며, 눌러도 시작하지 않는다", () => {
    const props = liveProps({ canStart: false, blockReason: "찾을 내용을 입력해 주세요." });
    const card = mount(<SkillSetupCard {...props} />);
    const primary = buttonByText(card, "초안 작성")!;
    expect(head(card).textContent).toContain("찾을 내용을 입력해 주세요.");
    expect(primary.getAttribute("aria-disabled")).toBe("true");
    expect(container.querySelector(`[id="${primary.getAttribute("aria-describedby")}"]`)?.textContent).toBe("찾을 내용을 입력해 주세요.");
    act(() => primary.click());
    expect(props.onStart).not.toHaveBeenCalled();
  });

  it("「AI 작업 요청」은 맡길 수 있는 일이고 시작할 수 있을 때만, 「그냥 질문할게요」는 돌아갈 곳이 있을 때만", () => {
    const onAiTask = jest.fn();
    const onAskInstead = jest.fn();
    let card = mount(<SkillSetupCard {...liveProps({ expanded: true })} />);
    expect(buttonByText(card, "AI 작업 요청")).toBeUndefined();
    expect(buttonByText(card, "그냥 질문할게요")).toBeUndefined();
    card = mount(<SkillSetupCard {...liveProps({ expanded: true, onAiTask, onAskInstead })} />);
    act(() => buttonByText(card, "AI 작업 요청")!.click());
    act(() => buttonByText(card, "그냥 질문할게요")!.click());
    expect(onAiTask).toHaveBeenCalledTimes(1);
    expect(onAskInstead).toHaveBeenCalledTimes(1);
    card = mount(<SkillSetupCard {...liveProps({ expanded: true, onAiTask, canStart: false, blockReason: "학생을 골라 주세요." })} />);
    expect(buttonByText(card, "AI 작업 요청")).toBeUndefined();
  });
});

describe("설정 줄(PrepSection)", () => {
  const rowOf = (label: string) => Array.from(container.querySelectorAll("button[aria-controls]")).find((b) => b.textContent?.startsWith(label)) as HTMLButtonElement;
  const rows = (targets: string) => (
    <SkillSetupCard {...liveProps({ expanded: true })}>
      <PrepSection label="작성할 항목" value={targets} required>
        <PrepChoices items={[{ label: "멘토평가", on: !!targets, pick: jest.fn() }]} />
      </PrepSection>
      <PrepSection label="범위" value="전체">
        <PrepChoices name="scope" items={[{ label: "전체", on: true, pick: jest.fn() }]} />
      </PrepSection>
    </SkillSetupCard>
  );

  it("값만 보이다가 누르면 열리고, 한 번에 한 줄만 열린다", () => {
    mount(rows("멘토평가"));
    expect(rowOf("작성할 항목").getAttribute("aria-expanded")).toBe("false");
    act(() => rowOf("작성할 항목").click());
    act(() => rowOf("범위").click());
    expect(rowOf("작성할 항목").getAttribute("aria-expanded")).toBe("false");
    expect(rowOf("범위").getAttribute("aria-expanded")).toBe("true");
    act(() => rowOf("범위").click());
    expect(rowOf("범위").getAttribute("aria-expanded")).toBe("false");
  });

  it("꼭 골라야 하는데 빈 줄은 「고르기」라 하고 처음부터 열려 있다", () => {
    mount(rows(""));
    expect(rowOf("작성할 항목").textContent).toContain("고르기");
    expect(rowOf("작성할 항목").getAttribute("aria-expanded")).toBe("true");
  });

  it("칩의 속은 원래 체크·라디오라 키보드로도 고른다", () => {
    mount(rows("멘토평가"));
    expect(container.querySelectorAll("input[type=checkbox]")).toHaveLength(1);
    expect(container.querySelectorAll("input[type=radio][name=scope]")).toHaveLength(1);
  });
});

describe("SkillSetupCard 스크롤", () => {
  const original = Element.prototype.scrollIntoView;
  let scrollSpy: jest.Mock;

  beforeEach(() => {
    scrollSpy = jest.fn();
    Element.prototype.scrollIntoView = scrollSpy;
  });

  afterEach(() => {
    Element.prototype.scrollIntoView = original;
  });

  it("처음 나타날 때는 스크롤하지 않는다 (본문 자동 스크롤과 겹치지 않게)", () => {
    mount(<SkillSetupCard {...liveProps()} />);
    mount(<SkillSetupCard {...liveProps({ expanded: true })} />);
    expect(scrollSpy).toHaveBeenCalledTimes(1);
    expect(scrollSpy).toHaveBeenCalledWith({
      block: "nearest",
      behavior: "smooth",
    });
  });

  it("펼친 채로 나타나도 스크롤하지 않고, 접을 때도 하지 않는다", () => {
    mount(<SkillSetupCard {...liveProps({ expanded: true })} />);
    mount(<SkillSetupCard {...liveProps({ expanded: false })} />);
    expect(scrollSpy).not.toHaveBeenCalled();
  });
});

describe("SkillSetupCard (읽기 전용): 사용자 메시지 아래 한 줄", () => {
  const setup: TAlterSetup = {
    skill: "form-response-draft",
    prepKind: "form-response",
    title: "양식 응답 쓰기",
    parts: ["다듬기", "필드 4"],
    options: [
      { key: "writeMode", label: "작성 방식", value: "다듬기" },
      { key: "targetFieldCount", label: "필드", value: "4" },
    ],
    guidelineIds: [],
  };
  const lineOf = (ui: ReactElement) => {
    mount(ui);
    return container.querySelector("[data-setup-line]") as HTMLElement;
  };

  it("버튼 없이 쉬운 말 한 줄로 보인다(필드·작성 방식 같은 안쪽 말 없이)", () => {
    const el = lineOf(<SkillSetupCard readOnly setup={setup} />);
    expect(el.querySelector("button")).toBeNull();
    expect(el.querySelector("summary")?.textContent).toBe("양식 응답 쓰기 · 있는 내용 다듬기 · 4칸");
    expect(el.textContent).not.toContain("필드");
  });

  it("누르면 펼쳐질 자세한 설정도 쉬운 말이다", () => {
    const el = lineOf(<SkillSetupCard readOnly setup={setup} />);
    expect(el.tagName).toBe("DETAILS");
    const terms = Array.from(el.querySelectorAll("dt")).map((d) => d.textContent);
    expect(terms).toEqual(["쓰는 방식", "칸 수"]);
  });

  it("자세한 설정이 없으면 펼치기도 없다", () => {
    const el = lineOf(<SkillSetupCard readOnly setup={{ ...setup, options: [] }} />);
    expect(el.tagName).toBe("P");
    expect(container.querySelector("details")).toBeNull();
  });
});
