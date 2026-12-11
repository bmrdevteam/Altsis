import { NO_CLASH, clashLine, clashNote, overlapping, similarLine } from "../lib/timeClash.js";

const at = (hhmm) => new Date(`2026-12-14T${hhmm}:00+09:00`);
const ev = (title, s, e, extra = {}) => ({ title, start: at(s), end: at(e), ...extra });

describe("새 시간에 걸린 일정", () => {
  const events = [
    ev("학부모 상담", "16:20", "16:50", { _id: "a1" }),
    ev("2학년 과학", "16:40", "17:25"),
    ev("교직원 회의", "17:30", "18:00"),
    ev("기말고사", "00:00", "23:59", { isAllDay: true }),
  ];

  it("옮기는 일정과 종일 일정은 빼고, 겹치는 시각 일정만 고른다", () => {
    const found = overlapping(events, { start: at("16:50"), end: at("17:20"), excludeId: "a1" });
    expect(found.map((e) => e.title)).toEqual(["2학년 과학"]);
  });

  it("겹치는 일정 가운데 이름이 비슷한 것을 같은 일정일 수 있다고 적는다", async () => {
    const hits = [ev("학부모 상담(홍길동03 학부모)", "16:20", "17:00")];
    expect(similarLine(hits, "학부모 상담")).toContain("「학부모 상담(홍길동03 학부모)」는 이름이 비슷해 같은 일정일 수 있습니다");
    expect(similarLine(hits, "과학과 협의회")).toBe("");
    expect(similarLine(hits, "상")).toBe("");
    const ctx = { academyId: "x", user: { _id: "u" }, listPersonalEvents: async () => hits };
    const note = await clashNote(ctx, { start: at("16:00"), end: at("17:00"), title: "학부모 상담" });
    expect(note).toMatch(/^ 이 시간과 겹치는 일정: 「학부모 상담\(홍길동03 학부모\)」\(16:20~17:00\)\. 이 가운데/);
  });

  it("끝과 시작이 맞닿기만 하면 겹치지 않는다", () => {
    expect(overlapping(events, { start: at("17:25"), end: at("17:30") })).toEqual([]);
  });

  it("카드 문장은 제목과 시각을 적는다", () => {
    expect(clashLine([ev("2학년 과학", "16:40", "17:25")])).toBe(" 이 시간과 겹치는 일정: 「2학년 과학」(16:40~17:25).");
    expect(clashLine([])).toBe("");
  });

  it("개인·학교 일정을 함께 보고, 조회가 실패하면 조용히 넘어간다", async () => {
    const ctx = {
      academyId: "x",
      user: { _id: "u" },
      schoolId: "s",
      listPersonalEvents: async () => [ev("2학년 과학", "16:40", "17:25")],
      listSchoolEvents: async () => [ev("교직원 회의", "17:00", "17:40")],
    };
    expect(await clashNote(ctx, { start: at("16:50"), end: at("17:20") })).toBe(
      " 이 시간과 겹치는 일정: 「2학년 과학」(16:40~17:25), 「교직원 회의」(17:00~17:40)."
    );
    const broken = { ...ctx, listPersonalEvents: async () => { throw new Error("db"); } };
    expect(await clashNote(broken, { start: at("16:50"), end: at("17:20") })).toBe("");
    expect(await clashNote(ctx, { start: at("16:50"), end: at("17:20"), isAllDay: true })).toBe("");
    // 다 읽고 겹치는 일이 없으면 그렇다고 적는다
    expect(await clashNote(ctx, { start: at("18:00"), end: at("18:30") })).toBe(NO_CLASH);
  });
});
