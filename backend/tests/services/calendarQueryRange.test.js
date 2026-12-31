/**
 * 일정 목록(GET /calendar-events)의 조회 기간 상한. DB에 닿기 전에 걸러지는지 컨트롤러로 확인한다.
 */
import { find } from "../../src/controllers/calendarEvents.js";
import { MAX_QUERY_DAYS, parseQueryRange } from "../../src/utils/calendarQueryRange.js";

// 컨트롤러가 끌어오는 p-queue는 ESM 전용이라 jest(바벨 변환)가 읽지 못한다.
jest.mock("p-queue", () => ({ __esModule: true, default: class PQueue {} }));

// 기간 검사를 지난 요청은 여기서 403으로 멈춘다(DB 없이 지났는지만 본다).
jest.mock("../../src/services/calendarReadAccess.js", () => ({
  readableEventsFilter: async () => ({ ok: false, status: 403, message: "RANGE_PASSED" }),
}));

const request = async (startDate, endDate) => {
  const out = {};
  const res = {
    status(code) {
      out.status = code;
      return this;
    },
    send(body) {
      out.message = body.message;
      return this;
    },
  };
  await find({ query: { startDate, endDate }, user: {} }, res);
  return out;
};

describe("일정 조회 기간", () => {
  test("화면이 읽는 석 달과 한 해는 지난다", async () => {
    const passed = { status: 403, message: "RANGE_PASSED" };
    expect(await request("2026-11-30T15:00:00.000Z", "2027-02-27T15:00:00.000Z")).toEqual(passed);
    expect(await request("2027-12-31T15:00:00.000Z", "2028-12-31T14:59:59.999Z")).toEqual(passed);
  });

  test("상한을 넘거나 날짜가 아니면 400", async () => {
    expect(await request("2026-12-01T00:00:00.000Z", "9999-12-31T00:00:00.000Z")).toEqual({ status: 400, message: "ENDDATE_INVALID" });
    expect(await request("없음", "2026-12-31T00:00:00.000Z")).toEqual({ status: 400, message: "STARTDATE_INVALID" });
    expect(await request("2026-12-01T00:00:00.000Z", "없음")).toEqual({ status: 400, message: "ENDDATE_INVALID" });
  });

  test("상한 바로 그 기간까지 된다", () => {
    const start = new Date("2026-01-01T00:00:00.000Z");
    const end = new Date(start.getTime() + MAX_QUERY_DAYS * 24 * 60 * 60 * 1000);
    expect(parseQueryRange(start.toISOString(), end.toISOString()).ok).toBe(true);
    expect(parseQueryRange(start.toISOString(), new Date(end.getTime() + 1).toISOString()).ok).toBe(false);
  });
});
