import { batchClashLine, batchOverlaps, withBatchClashes } from "../lib/batchClash.js";
import { NO_CLASH } from "../lib/timeClash.js";

// #763: 한 카드에 함께 담긴 일정끼리 겹쳐도 "겹치는 다른 일정은 없습니다"라고 적혔다.
const at = (hm) => `2026-12-24T${hm}:00+09:00`;
const item = (title, from, to, extra = {}) => ({
  summary: `개인 일정 「${title}」을 추가합니다.${NO_CLASH}`,
  card: { fields: [], note: NO_CLASH.trim() },
  span: { start: at(from), end: at(to), isAllDay: false, title, ...extra },
});

describe("함께 담은 일정끼리 겹침(#763)", () => {
  it("겹치는 두 항목에 서로를 적고 '겹치는 다른 일정은 없습니다'를 뺀다", () => {
    const shown = withBatchClashes([item("회의 A", "10:00", "11:00"), item("회의 B", "10:30", "11:30")]);
    expect(shown[0].summary).not.toContain(NO_CLASH.trim());
    expect(shown[0].summary).toContain("이 카드에 함께 담긴 일정과 시간이 겹칩니다: 「회의 B」(10:30~11:30).");
    expect(shown[1].summary).toContain("「회의 A」(10:00~11:00)");
    expect(shown[0].card.note).toBe("이 카드에 함께 담긴 일정과 시간이 겹칩니다: 「회의 B」(10:30~11:30).");
  });

  it("맞닿기만 하거나 종일 일정이면 겹침이 아니다", () => {
    const touching = [item("회의 A", "10:00", "11:00"), item("회의 B", "11:00", "12:00")];
    expect(batchOverlaps(touching)).toEqual([[], []]);
    expect(withBatchClashes(touching)).toEqual(touching);
    const allDay = [item("회의 A", "10:00", "11:00"), { ...item("휴가", "00:00", "23:00"), span: { ...item("휴가", "00:00", "23:00").span, isAllDay: true } }];
    expect(batchOverlaps(allDay)).toEqual([[], []]);
  });

  it("같은 일정을 다루는 두 항목은 서로 비교하지 않는다", () => {
    const same = [item("회의 A", "10:00", "11:00", { eventId: "e1" }), item("회의 A", "10:30", "11:00", { eventId: "e1" })];
    expect(batchOverlaps(same)).toEqual([[], []]);
  });

  it("시간이 없는 항목(다른 쓰기)은 건너뛴다", () => {
    expect(batchOverlaps([{ summary: "설정" }, item("회의 A", "10:00", "11:00")])).toEqual([[], []]);
    expect(batchClashLine([])).toBe("");
  });
});
