/** 값별 항목 수(core/screenContext.js screenGroups): 되풀이되는 값 칸만, 값마다 수와 이름. */
import { screenGroupLines, screenGroups } from "../screenContext.js";

const ATTENDANCE = [
  { title: "김가람", fields: { 출석: "출석" } },
  { title: "이나래", fields: { 출석: "결석", 사유: "병결" } },
  { title: "박다솜", fields: { 출석: "지각", 사유: "10분" } },
  { title: "최라온", fields: { 출석: "출석" } },
  { title: "정마루", fields: { 출석: "결석", 사유: "체험학습" } },
  { title: "한바다", fields: { 출석: "출석" } },
];

describe("screenGroups", () => {
  test("되풀이되는 값 칸은 값마다 수와 이름, 거의 다른 값인 칸은 뺀다", () => {
    const rows = screenGroups(ATTENDANCE);
    expect(rows.map((row) => row.field)).toEqual(["출석"]);
    expect(rows[0].groups.find((g) => g.value === "결석")).toEqual({ value: "결석", count: 2, names: ["이나래", "정마루"] });
    expect(screenGroupLines(ATTENDANCE)[0]).toBe("- 출석: 출석 3개(김가람, 최라온, 한바다) · 결석 2개(이나래, 정마루) · 지각 1개(박다솜)");
  });

  test("빈 칸은 따로 세고, 항목이 많으면 이름 없이 수만", () => {
    const items = Array.from({ length: 50 }, (_, i) => ({ title: `학생${i}`, fields: { 학년: i % 2 ? "1" : "2", 점수: i % 5 ? String(i) : "" } }));
    const [row] = screenGroups(items);
    expect(row.field).toBe("학년");
    expect(row.groups.every((g) => g.names.length === 0)).toBe(true);
    expect(screenGroups([{ title: "a", fields: { x: "1" } }, { title: "b", fields: { x: "" } }])).toEqual([]);
  });
});
