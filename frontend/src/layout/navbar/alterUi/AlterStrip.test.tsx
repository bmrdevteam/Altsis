import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { TAlterSkillId } from "contexts/alterContext";
import AlterStrip from "./AlterStrip";
import { skillName } from "./draftLabels";

const setup = (props: Partial<Parameters<typeof AlterStrip>[0]> = {}) => {
  const got: string[] = [];
  const log = (kind: string) => (value: string) => void got.push(`${kind}:${value}`);
  render(
    <AlterStrip
      modes={["chat", "agent"]}
      mode="chat"
      onMode={log("mode")}
      skills={["document-draft" as TAlterSkillId]}
      active={null}
      onPick={log("skill")}
      custom={[{ _id: "c1", name: "주간 안내" }]}
      activeCustom=""
      onPickCustom={log("custom")}
      usage={null}
      {...props}
    />
  );
  return got;
};
const names = () => screen.queryAllByRole("menuitemradio").map((el) => el.textContent);

describe("입력 상자 안의 단추들", () => {
  it("챗봇·에이전트와 스킬을 단추 둘에서 따로 고른다", () => {
    const onOpen = jest.fn();
    const got = setup({ onOpen });
    expect(screen.getAllByRole("button").map((el) => el.textContent)).toEqual(["챗봇", "스킬"]);
    fireEvent.click(screen.getByRole("button", { name: "챗봇" }));
    expect(names()).toEqual(["챗봇", "에이전트"]);
    expect(screen.getByRole("menuitemradio", { name: "챗봇" })).toBeChecked();
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("menuitemradio", { name: "에이전트" }));
    expect(names()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "스킬" }));
    // 내 스킬은 목록을 열 때 다시 읽는다
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(names()).toEqual([skillName("document-draft" as TAlterSkillId), "주간 안내"]);
    fireEvent.click(screen.getByRole("menuitemradio", { name: "주간 안내" }));
    expect(got).toEqual(["mode:agent", "custom:c1"]);
  });

  it("내 스킬은 기본 스킬과 나눠 「내 스킬」로 묶고, 없으면 묶음도 없다", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "스킬" }));
    const mine = screen.getByRole("group", { name: "내 스킬" });
    expect(within(mine).getAllByRole("menuitemradio").map((el) => el.textContent)).toEqual(["주간 안내"]);
    cleanup();
    setup({ custom: [] });
    fireEvent.click(screen.getByRole("button", { name: "스킬" }));
    expect(names()).toHaveLength(1);
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("켠 스킬의 이름이 스킬 단추에 보이고, 한 번 더 누르거나 에이전트를 고르면 꺼진다", () => {
    const got = setup({ mode: "agent", activeCustom: "c1" });
    fireEvent.click(screen.getByRole("button", { name: "주간 안내" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "주간 안내" }));
    fireEvent.click(screen.getByRole("button", { name: "에이전트" }));
    expect(screen.getByRole("menuitemradio", { name: "에이전트" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("menuitemradio", { name: "에이전트" }));
    expect(got).toEqual(["custom:", "custom:", "mode:agent"]);
  });

  it("고를 것이 하나뿐이면(학생) 단추가 아니라 이름만 보인다", () => {
    setup({ modes: ["agent"], mode: "agent", skills: [], custom: [] });
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("에이전트")).toBeInTheDocument();
  });

  it("열린 목록은 Esc나 바깥 누르기로 닫힌다(#2378)", () => {
    setup();
    const button = screen.getByRole("button", { name: "챗봇" });
    fireEvent.click(button);
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(names()).toEqual([]);
    expect(button).toHaveFocus();
    fireEvent.click(button);
    fireEvent.mouseDown(screen.getByRole("menuitemradio", { name: "챗봇" }));
    expect(names()).toHaveLength(2);
    fireEvent.mouseDown(document.body);
    expect(names()).toEqual([]);
  });

  it("남은 양은 숫자만 보이고, 누르면 쓴 양과 한도만 나온다", () => {
    setup({ usage: { usedAlts: 25, limitAlts: 100, limitEnabled: true } as never });
    const button = screen.getByRole("button", { name: "남은 75%" });
    expect(button).toHaveTextContent(/^75%$/);
    fireEvent.click(button);
    expect(screen.getByRole("status")).toHaveTextContent(/^25 \/ 100 Alt$/);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
  });
});
