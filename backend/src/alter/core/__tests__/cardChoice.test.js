import { PUBLISH_CHOICE, applyCardChoice, choiceNote, mcpCardChoice, publicChoice } from "../cardChoice.js";
import { publicConfirmation } from "../confirmation.js";

const record = (input = { title: "편성기", publish: false }) => ({
  id: "c1",
  stage: "before_execute",
  skillId: "write_post",
  status: "pending",
  payload: { kind: "tool", input, choice: PUBLISH_CHOICE },
});

describe("확인 카드에서 고르는 칸(2026-12-19: MCP 초안이 비공개 고정이라 관리자가 못 봄)", () => {
  test("MCP가 공개하지 않게 고정한 도구만 공개 범위를 카드에서 고른다", () => {
    expect(mcpCardChoice({ mcpFixed: { publish: false } })).toBe(PUBLISH_CHOICE);
    expect(mcpCardChoice({ mcpFixed: { action: "create" } })).toBeNull();
  });

  test("화면에는 보기 이름만 가고, 넣을 값은 기록에만 있다", () => {
    expect(publicChoice(PUBLISH_CHOICE)).toEqual({
      field: "publish",
      label: "공개 범위",
      value: "private",
      options: [
        { key: "private", label: "나만 보기(비공개)" },
        { key: "board", label: "보드 구성원 모두(공개, 보드 알림 설정대로 알림)" },
      ],
    });
    const card = publicConfirmation(record(), { summary: "비공개 초안으로 올립니다." });
    expect(card.choice.value).toBe("private");
    expect(card.summary).toBe(`비공개 초안으로 올립니다.${choiceNote(PUBLISH_CHOICE)}`);
    expect(card.summary).toContain("공개 범위는 저장할 때 아래에서 고릅니다(기본: 나만 보기(비공개))");
  });

  test("고른 보기의 값을 입력에 넣고, 고르지 않으면 기본(비공개), 없는 보기는 거절한다", () => {
    expect(applyCardChoice(record(), "board").record.payload.input).toEqual({ title: "편성기", publish: true });
    expect(applyCardChoice(record({ title: "a", publish: true }), undefined).record.payload.input.publish).toBe(false);
    expect(applyCardChoice(record(), "everyone").error).toMatchObject({ ok: false, code: "INVALID" });
    const plain = { payload: { kind: "tool", input: { title: "a" } } };
    expect(applyCardChoice(plain, "board").record).toBe(plain);
  });
});
