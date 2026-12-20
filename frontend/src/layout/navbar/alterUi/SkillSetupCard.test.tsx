import { ReactElement, act } from "react";
import { createRoot, Root } from "react-dom/client";
import SkillSetupCard, { type SkillSetupCardProps } from "./SkillSetupCard";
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
  title: "평가 초안",
  intro: "평가 초안을 준비했어요.",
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
  it("재료가 다 있으면 한 줄: 줄을 누르면 펼치고, 본문은 숨는다", () => {
    const props = liveProps({ where: "응답 화면" });
    const card = mount(
      <SkillSetupCard {...props}>
        <div data-testid="dock">설정 본문</div>
      </SkillSetupCard>
    );
    expect(card.getAttribute("aria-label")).toBe("평가 초안 설정");
    const line = buttonByText(card, "평가 초안 · 항목 3 · 학생 8 · 응답 화면")!;
    expect(line.getAttribute("aria-expanded")).toBe("false");
    expect(card.textContent).not.toContain("평가 초안을 준비했어요.");
    expect(card.textContent).not.toContain("설정 본문");
    expect(buttonByText(card, "바꾸기")).toBeUndefined();
    const bodyId = line.getAttribute("aria-controls")!;
    expect(container.querySelector(`[id="${bodyId}"]`)).not.toBeNull();
    act(() => line.click());
    expect(props.onToggle).toHaveBeenCalledTimes(1);
  });

  it("「AI 작업 요청」은 맡길 수 있는 일이고 재료가 다 있을 때만", () => {
    const onAiTask = jest.fn();
    let card = mount(<SkillSetupCard {...liveProps()} />);
    expect(buttonByText(card, "AI 작업 요청")).toBeUndefined();
    card = mount(<SkillSetupCard {...liveProps({ onAiTask })} />);
    act(() => buttonByText(card, "AI 작업 요청")!.click());
    expect(onAiTask).toHaveBeenCalledTimes(1);
    card = mount(<SkillSetupCard {...liveProps({ onAiTask, canStart: false, blockReason: "학생을 골라 주세요." })} />);
    expect(buttonByText(card, "AI 작업 요청")).toBeUndefined();
  });

  it("펼침: 본문이 보이고 「접기」 aria-expanded=true", () => {
    const card = mount(
      <SkillSetupCard {...liveProps({ expanded: true })}>
        <div>설정 본문</div>
      </SkillSetupCard>
    );
    expect(card.textContent).toContain("설정 본문");
    expect(buttonByText(card, "접기")?.getAttribute("aria-expanded")).toBe(
      "true"
    );
  });

  it("주 버튼을 누르면 onStart 1회", () => {
    const props = liveProps();
    const card = mount(<SkillSetupCard {...props} />);
    act(() => buttonByText(card, "초안 작성")!.click());
    expect(props.onStart).toHaveBeenCalledTimes(1);
  });

  it("빠진 재료가 있으면 세 줄(할 일·자리·빠진 것), 빠진 줄을 누르면 펼친다", () => {
    const props = liveProps({
      canStart: false,
      blockReason: "찾을 내용을 입력해 주세요.",
    });
    const card = mount(<SkillSetupCard {...props} />);
    const primary = buttonByText(card, "초안 작성")!;
    expect(primary.getAttribute("aria-disabled")).toBe("true");
    expect(Array.from(card.querySelectorAll("dt")).map((d) => d.textContent)).toEqual(["할 일", "자리", "빠진 것"]);
    expect(card.textContent).toContain("이 화면");
    act(() => buttonByText(card, "찾을 내용을 입력해 주세요.")!.click());
    expect(props.onToggle).toHaveBeenCalledTimes(1);
    act(() => primary.click());
    expect(props.onStart).not.toHaveBeenCalled();
  });

  it("펼친 채 시작할 수 없으면 이유가 단추에 이어진다", () => {
    const card = mount(<SkillSetupCard {...liveProps({ expanded: true, canStart: false, blockReason: "찾을 내용을 입력해 주세요." })} />);
    const reasonId = buttonByText(card, "초안 작성")!.getAttribute("aria-describedby")!;
    expect(container.querySelector(`[id="${reasonId}"]`)?.textContent).toBe("찾을 내용을 입력해 주세요.");
  });

  it("「그냥 질문할게요」는 onAskInstead가 있을 때만", () => {
    const onAskInstead = jest.fn();
    let card = mount(<SkillSetupCard {...liveProps({ expanded: true })} />);
    expect(buttonByText(card, "그냥 질문할게요")).toBeUndefined();
    card = mount(<SkillSetupCard {...liveProps({ expanded: true, onAskInstead })} />);
    act(() => buttonByText(card, "그냥 질문할게요")!.click());
    expect(onAskInstead).toHaveBeenCalledTimes(1);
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
