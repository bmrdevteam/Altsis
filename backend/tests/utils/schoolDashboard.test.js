import {
  countStudentsAndTeachers,
  countStudentsByGrade,
  absoluteDelta,
  aggregateAiDaily,
  aggregateAiPeriodDetails,
  aggregateTraffic,
  buildFieldDeltas,
  getDateKeys,
  getPreviousDateKeys,
  parseDashboardQuery,
  percentDelta,
  previousSeasonsOf,
} from "../../src/services/schoolDashboard.js";

describe("parseDashboardQuery", () => {
  test("defaults invalid values", () => {
    expect(parseDashboardQuery(undefined, undefined)).toEqual({
      period: 7,
      scope: "school",
    });
    expect(parseDashboardQuery("99", "galaxy")).toEqual({
      period: 7,
      scope: "school",
    });
  });

  test("accepts allowed values", () => {
    expect(parseDashboardQuery("14", "academy")).toEqual({
      period: 14,
      scope: "academy",
    });
    expect(parseDashboardQuery(30, "school")).toEqual({
      period: 30,
      scope: "school",
    });
  });
});

describe("date keys", () => {
  const now = new Date("2026-08-07T15:00:00.000Z"); // 서울 8월 8일 0시

  test("오늘까지의 기간을 그 시간대의 날짜로 센다", () => {
    expect(getDateKeys(7, "UTC", now)).toEqual(["2026-08-01", "2026-08-02", "2026-08-03", "2026-08-04", "2026-08-05", "2026-08-06", "2026-08-07"]);
    const seoul = getDateKeys(7, "Asia/Seoul", now);
    expect([seoul.length, seoul[0], seoul[6]]).toEqual([7, "2026-08-02", "2026-08-08"]);
    expect(getDateKeys(7, "Asia/Seoul", new Date("2026-08-07T14:59:59.000Z"))[6]).toBe("2026-08-07");
  });

  test("앞 기간은 이번 기간 바로 앞에서 끝난다", () => {
    const prev = getPreviousDateKeys(7, "UTC", now);
    expect([prev.length, prev[0], prev[6]]).toEqual([7, "2026-07-25", "2026-07-31"]);
    expect(getPreviousDateKeys(7, "Asia/Seoul", now)[6]).toBe("2026-08-01");
  });
});

describe("사람 세기", () => {
  const seasons = [
    { _id: "s1", year: "2026학년도", term: "1학기" },
    { _id: "s2", year: "2026학년도", term: "2학기" },
    { _id: "s0", year: "2025학년도", term: "2학기" },
  ];
  const student = (season, user, grade) => ({ season, user, grade, role: "student" });
  const registrations = [
    student("s2", "a", "2학년"),
    student("s1", "a", "1"),
    student("s0", "b", "1학년"),
    student("s1", "b", "2"),
    student("s1", "c", ""),
    { season: "s1", user: "t", role: "teacher" },
    { season: "s2", user: "t", role: "teacher" },
  ];

  test("두 학기에 등록된 사람도 한 번만 센다", () => {
    expect(countStudentsAndTeachers(registrations)).toEqual({ totalStudents: 3, totalTeachers: 1 });
    expect(countStudentsAndTeachers([])).toEqual({ totalStudents: 0, totalTeachers: 0 });
  });

  test("학년은 가장 나중 학기의 것으로 세어, 더하면 학생 수와 같다", () => {
    expect(countStudentsByGrade(registrations, seasons)).toEqual([
      { grade: "2", count: 2 },
      { grade: "", count: 1 },
    ]);
  });
});

describe("deltas", () => {
  test("absoluteDelta and percentDelta handle edges", () => {
    expect(absoluteDelta(10, 7)).toBe(3);
    expect(absoluteDelta(10, null)).toBeNull();
    expect(percentDelta(12, 10)).toBe(20);
    expect(percentDelta(10, 0)).toBeNull();
  });

  test("aggregate helpers and buildFieldDeltas", () => {
    const traffic = aggregateTraffic([
      { requests: 10, avgResponseTime: 100, dataOut: 5, uniqueUsers: 2 },
      { requests: 30, avgResponseTime: 200, dataOut: 15, uniqueUsers: 4 },
    ]);
    expect(traffic.requests).toBe(40);
    expect(traffic.avgResponseTime).toBe(175);
    expect(traffic.dataOut).toBe(20);
    expect(traffic.uniqueUsers).toBe(6);

    const ai = aggregateAiDaily([
      { requests: 1, totalTokens: 100 },
      { requests: 2, totalTokens: 50 },
    ]);
    expect(ai).toEqual({ requests: 3, totalTokens: 150, altTokens: 150 });

    const deltas = buildFieldDeltas(
      { requests: 40, dataOut: 20 },
      { requests: 20, dataOut: 40 }
    );
    expect(deltas.requests.absolute).toBe(20);
    expect(deltas.requests.percent).toBe(100);
    expect(deltas.dataOut.absolute).toBe(-20);
    expect(deltas.dataOut.percent).toBe(-50);
  });
});

describe("aggregateAiPeriodDetails", () => {
  test("builds Alt totals, top users, and byFeature", () => {
    const details = aggregateAiPeriodDetails(
      [
        {
          userId: "a",
          userName: "Alice",
          feature: "chat",
          totalTokens: 10000,
        },
        {
          userId: "b",
          userName: "Bob",
          feature: "syllabus",
          totalTokens: 5000,
        },
        {
          userId: "a",
          userName: "Alice",
          feature: "chat",
          totalTokens: 10,
        },
      ],
      10
    );

    expect(details.tokensPerAlt).toBe(10000);
    expect(details.totalAlts).toBe(1.501);
    expect(details.topUsers[0].userId).toBe("a");
    expect(details.topUsers[0].requests).toBe(2);
    expect(details.topUsers[0].totalAlts).toBe(1.001);
    expect(details.byFeature.find((f) => f.feature === "chat").requests).toBe(
      2
    );
  });
});

test("순위에는 이름을 적을 사람만 나오고, 합계와 기능별은 모든 기록으로 센다", () => {
  const logs = [
    { user: "u1", userId: "a", userName: "이 학교", feature: "chat", totalTokens: 10000 },
    { user: "u2", userId: "b", userName: "다른 학교", feature: "agent", totalTokens: 90000 },
  ];
  const all = aggregateAiPeriodDetails(logs, 10);
  const own = aggregateAiPeriodDetails(logs, 10, new Set(["u1"]));
  expect(all.topUsers.map((row) => row.userId)).toEqual(["b", "a"]);
  expect(own.topUsers.map((row) => row.userId)).toEqual(["a"]);
  expect(aggregateAiPeriodDetails(logs, 10, new Set()).topUsers).toEqual([]);
  expect([own.totalAlts, own.byFeature]).toEqual([all.totalAlts, all.byFeature]);
});

describe("previousSeasonsOf", () => {
  const season = (_id, year, term, isActivated = false, rest = {}) => ({ _id, school: "s1", year, term, isActivated, ...rest });
  const ids = (seasons) => previousSeasonsOf(seasons).map((s) => s._id);

  test("2학기가 활성이면 같은 해 1학기와 견준다", () => {
    expect(ids([season("a", "2026", "1학기"), season("b", "2026", "2학기", true), season("c", "2025", "1학기")])).toEqual(["a"]);
  });

  test("1·2학기가 모두 활성이면 지난해 마지막 학기와 견준다", () => {
    expect(
      ids([season("a", "2026", "1학기", true), season("b", "2026", "2학기", true), season("c", "2025", "1학기"), season("d", "2025", "2학기")])
    ).toEqual(["d"]);
  });

  test("학기 이름이 차례와 달라도 시작일을 따른다", () => {
    const period = (start) => ({ period: { start } });
    expect(ids([season("a", "2026", "하반기", true, period("2026-08-20")), season("b", "2026", "상반기", false, period("2026-03-02")), season("c", "2026", "방학", false, period("2026-07-20"))])).toEqual(["c"]);
  });

  test("아카데미 범위에서는 학교마다 그 학교의 앞 학기를 고르고, 앞 학기가 없으면 견주지 않는다", () => {
    expect(ids([season("a", "2026", "2학기", true), season("b", "2026", "1학기"), season("x", "2026", "2학기", true, { school: "s2" })])).toEqual(["b"]);
    expect(ids([])).toEqual([]);
  });
});
