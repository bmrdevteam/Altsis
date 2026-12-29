import { readFileSync } from "fs";
import path from "path";
import { fireEvent, render, screen } from "@testing-library/react";
import { PREP_KIND_SKILL } from "./setupCard";
import { AGENT_LOOK, CUSTOM_LOOK, confirmLook, draftLook, skillLook } from "./cardTone";
import ToneCard, { ToneEnd } from "./ToneCard";
import { LOCKED_CHIP_SKILLS } from "./visibleSkillChips";
import WorkingCard, { stepProgress } from "./WorkingCard";

describe("카드의 색", () => {
  it("설정을 여는 스킬은 모두 제 색이 있고, 그 스킬의 초안도 같은 색이다", () => {
    const looks = Object.values(PREP_KIND_SKILL).map((skill) => skillLook(skill));
    looks.forEach((look) => expect(look).not.toBe(AGENT_LOOK));
    expect(draftLook({ kind: "evaluation" } as never)).toEqual(skillLook("evaluation-draft"));
    expect(draftLook(null)).toBe(AGENT_LOOK);
  });

  it("목록에 나오는 스킬은 그림이 모두 다르다", () => {
    const icons = [...LOCKED_CHIP_SKILLS.map((skill) => skillLook(skill)), CUSTOM_LOOK, AGENT_LOOK].map((look) => look.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it("되돌릴 수 없는 일은 무엇이든 붉은색이다", () => {
    expect(confirmLook("create_calendar_event", false).tone).toBe("event");
    expect(confirmLook("delete_calendar_event", true).tone).toBe("danger");
  });

  it("쓰는 색은 모두 스타일에 있다", () => {
    const css = readFileSync(path.join(__dirname, "ToneCard.module.scss"), "utf8");
    const source = readFileSync(path.join(__dirname, "cardTone.ts"), "utf8");
    const tones = Array.from(source.matchAll(/^ {2}\| "(\w+)"/gm)).map((m) => m[1]);
    expect(tones.length).toBeGreaterThan(10);
    tones.forEach((one) => expect(css).toContain(`.${one} { --tone:`));
  });
});

describe("카드의 틀", () => {
  it("이름·보조 줄·단추가 한 영역에 있고, 끝난 카드는 영역이 아니다", () => {
    render(<ToneCard tone="event" icon="calendar" title="일정 추가" sub="저장 전" ariaLabel="일정 추가" actions={<button type="button">진행</button>} />);
    expect(screen.getByRole("region", { name: "일정 추가" })).toHaveTextContent("일정 추가저장 전진행");
    const { container } = render(<ToneEnd tone="closed" icon="close" text="취소했어요." />);
    expect(container.querySelector("section")).toBeNull();
  });

  it("작업 중 카드는 지금 하는 일을 말하고, 몇째 묶음인지 알면 그만큼 채운다", () => {
    render(<WorkingCard look={skillLook("evaluation-draft")} title="평가 초안" steps={["자기평가를 읽는 중", "평가 초안 작성 중 (2/3묶음)"]} views={[]} onStop={jest.fn()} />);
    // 하는 일은 목록으로 펼쳐 있고, 접으면 이름 줄이 지금 하는 일을 말한다.
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /평가 초안/ }));
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByRole("button", { name: /평가 초안 작성 중/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "멈추기" })).toBeInTheDocument();
    expect(stepProgress("평가 초안 작성 중 (2/3묶음)")).toBeCloseTo(0.5);
    expect(stepProgress("자기평가를 읽는 중")).toBe("busy");
  });
});
