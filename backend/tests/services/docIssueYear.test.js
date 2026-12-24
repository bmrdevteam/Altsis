import { formatIssueNo, issueYear } from "../../src/services/docIssue.js";
import { SERVER_ZONES, useServerZone } from "./_serverZones.js";

describe.each(SERVER_ZONES)("발급번호의 연도 — 서버 시간대 %s", (serverZone) => {
  useServerZone(serverZone);

  test("서울: 12월 31일 15:00Z부터 새해다(예전과 같다)", () => {
    expect(issueYear(new Date("2026-12-31T14:59:59.999Z"))).toBe(2026);
    expect(issueYear(new Date("2026-12-31T15:00:00.000Z"))).toBe(2027);
    expect(issueYear(new Date("2026-12-31T15:00:00.000Z"), "Asia/Seoul")).toBe(2027);
    expect(formatIssueNo(issueYear(new Date("2026-06-01T00:00:00Z")), 7)).toBe("2026-0007");
  });

  test("뉴욕: 1월 1일 05:00Z부터 새해다", () => {
    expect(issueYear(new Date("2027-01-01T04:59:59.999Z"), "America/New_York")).toBe(2026);
    expect(issueYear(new Date("2027-01-01T05:00:00.000Z"), "America/New_York")).toBe(2027);
  });
});
