import { applyCardEdits, publicEdits } from "../cardEdits.js";
import { issueConfirmation, publicConfirmation } from "../confirmation.js";

const edits = {
  people: { field: "people", options: [{ key: "a1", label: "김하늘" }, { key: "b2", label: "이바다" }] },
  message: { field: "message", value: "기본 글", max: 20, notice: { key: "form.reminder.description", params: {} } },
};
const record = () => ({ payload: { input: { activity: "f1" }, pin: "2:abc", edits } });

describe("확인 카드에서 고치는 칸", () => {
  test("화면에는 사람 이름과 글만 가고, 카드에도 실린다", () => {
    expect(publicEdits(edits)).toEqual({
      people: [{ key: "a1", label: "김하늘" }, { key: "b2", label: "이바다" }],
      message: { value: "기본 글", max: 20, notice: { key: "form.reminder.description", params: {} } },
    });
    expect(publicEdits(undefined)).toBeNull();
    const card = publicConfirmation({ ...issueConfirmation({ skillId: "remind_responses", stage: "before_execute" }), ...record() });
    expect(card.edits.people).toHaveLength(2);
  });

  test("고치지 않았으면 입력과 명단 표시가 그대로다", () => {
    expect(applyCardEdits(record(), undefined).record).toEqual(record());
    expect(applyCardEdits(record(), { people: ["b2", "a1"], message: " 기본 글 " }).record.payload).toMatchObject({ input: { activity: "f1" }, pin: "2:abc" });
  });

  test("사람을 빼면 그 사람들만 입력에 넣고 전체 명단 표시는 뺀다", () => {
    const { payload } = applyCardEdits(record(), { people: ["b2"], message: "내일까지" }).record;
    expect(payload.input).toEqual({ activity: "f1", people: ["b2"], message: "내일까지" });
    expect(payload.pin).toBeUndefined();
  });

  test("카드에 없는 사람, 아무도 없음, 빈 글, 긴 글은 막는다", () => {
    for (const bad of [{ people: ["zz"] }, { people: [] }, { people: [{ $ne: 1 }] }, { message: "  " }, { message: "가".repeat(21) }]) {
      expect(applyCardEdits(record(), bad).error).toMatchObject({ ok: false, code: "INVALID" });
    }
  });

  test("고치는 칸이 없는 카드는 보낸 값을 버린다", () => {
    const plain = { payload: { input: { title: "글" } } };
    expect(applyCardEdits(plain, { people: ["a1"], message: "몰래" }).record).toBe(plain);
  });
});
