import { buildFormListSnapshot } from "utils/alterFormList";

describe("buildFormListSnapshot (#1025)", () => {
  it("counts forms by their saved type, not by title", () => {
    const snap = buildFormListSnapshot(
      [
        { title: "출력용 시간표", type: "timetable" },
        { title: "A", type: "syllabus" },
        { title: "B", type: "print" },
        { title: "C", type: "print", archived: true },
      ],
      "시간표"
    );
    expect(snap.summary).toContain("시간표 1 · 강의계획서 1 · 출력 1 · 보관됨 1");
    expect(snap.summary).toContain("지금 탭: 시간표");
    expect(snap.items?.[0].fields).toEqual({ 종류: "시간표" });
    expect(snap.items?.[3].fields).toEqual({ 종류: "출력", 상태: "보관됨" });
    expect(snap.totalCount).toBe(4);
  });
});
