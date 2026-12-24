/**
 * 목차의 내 응답 이름. 평소에는 날짜만, 같은 날 낸 것이 둘 이상일 때만 시:분을 붙인다.
 * 영어 화면은 달 이름을 짧게 적어 좁은 칸에서 잘리지 않게 한다(「Dec 24」).
 */
import i18n from "i18n";
import { setSchoolTimeSetting } from "i18n/schoolTime";
import { useBrowserZone } from "i18n/testing/fixtures/browserZone";
import { submittedOutlineLabels } from "./OutlineMyResponses";

const rows = (...times: string[]) => times.map((time) => ({ _submittedAt: time }));
/** 옮기기 전의 한국어 이름 */
const legacyKo = (iso: string) => `${new Date(iso).toLocaleDateString("ko-KR", { month: "long", day: "numeric" })} 제출`;

afterEach(async () => {
  setSchoolTimeSetting(null);
  await i18n.changeLanguage("ko");
});

describe("서울 브라우저", () => {
  useBrowserZone("Asia/Seoul");
  // 서울 12/24 10:05, 12/24 14:30, 12/23 09:00, 12/25 00:10
  const TIMES = ["2026-12-24T01:05:00.000Z", "2026-12-24T05:30:00.000Z", "2026-12-23T00:00:00.000Z", "2026-12-24T15:10:00.000Z"];

  test("한국어: 날이 다 다르면 전과 같다", () => {
    const apart = [TIMES[0], TIMES[2], TIMES[3]];
    expect(submittedOutlineLabels(rows(...apart))).toEqual(apart.map(legacyKo));
  });

  test("한국어: 같은 날 낸 것에만 시:분이 붙는다", () => {
    const labels = submittedOutlineLabels(rows(...TIMES));
    expect(labels[0]).toBe(legacyKo(TIMES[0]).replace(" 제출", " 10:05 제출"));
    expect(labels[1]).toBe(legacyKo(TIMES[1]).replace(" 제출", " 14:30 제출"));
    expect(labels[2]).toBe(legacyKo(TIMES[2]));
    expect(labels[3]).toBe(legacyKo(TIMES[3]));
    expect(new Set(labels).size).toBe(4);
  });

  test("영어: 짧은 달 이름, 같은 날이면 시:분", async () => {
    await i18n.changeLanguage("en");
    const labels = submittedOutlineLabels(rows(...TIMES));
    const short = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    expect(labels).toEqual([`${short(TIMES[0])} 10:05`, `${short(TIMES[1])} 14:30`, short(TIMES[2]), short(TIMES[3])]);
    expect(labels[2]).not.toMatch(/December/);
  });

  test("제출 시각이 없는 행은 그대로다", () => {
    expect(submittedOutlineLabels(rows("", ""))).toEqual([" 제출", " 제출"]);
  });
});

describe("뉴욕으로 저장한 학원", () => {
  useBrowserZone("Asia/Seoul");

  test("같은 날은 학교 날짜로 가른다", () => {
    setSchoolTimeSetting({ timezone: "America/New_York" });
    // 뉴욕 12/23 20:05와 12/24 00:30 — 서울로는 같은 날(12/24)이지만 학교로는 다른 날이다
    const labels = submittedOutlineLabels(rows("2026-12-24T01:05:00.000Z", "2026-12-24T05:30:00.000Z"));
    expect(labels.join(" ")).not.toMatch(/\d\d:\d\d/);
    // 뉴욕 12/24 00:30과 12/24 10:10
    const sameDay = submittedOutlineLabels(rows("2026-12-24T05:30:00.000Z", "2026-12-24T15:10:00.000Z"));
    expect(sameDay[0]).toContain("00:30");
    expect(sameDay[1]).toContain("10:10");
  });
});
