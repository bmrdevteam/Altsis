/** 새 일정을 어디에 두는지와, 내게 알릴 일정의 조건. 저장까지 보는 시험은 eventPlacementDb·calendarReadAccessDb에 있다. */
import mongoose from "mongoose";
import { myEventsFilter } from "../../src/services/calendarReadAccess.js";
import { placeNewEvent } from "../../src/services/eventPlacement.js";

const mockCalendars = new Map();
jest.mock("../../src/models/index.js", () => ({
  UserCalendar: () => ({ findById: async (id) => mockCalendars.get(String(id)) || null }),
}));

const oid = () => new mongoose.Types.ObjectId();
const school = oid();
const manager = { _id: oid(), academyId: "a", auth: "member", schools: [{ school, schoolAuth: "manager" }] };
const member = { _id: oid(), academyId: "a", auth: "member", schools: [{ school, schoolAuth: "member" }] };
const calendar = (fields) => {
  const _id = oid();
  mockCalendars.set(String(_id), { _id, ...fields });
  return String(_id);
};
const sports = calendar({ scope: "school", school, user: manager._id });
const elsewhere = calendar({ scope: "school", school: oid(), user: manager._id });
const club = calendar({ scope: "personal", user: member._id });

describe("새 일정을 두는 곳", () => {
  test("캘린더를 고르지 않으면 보낸 scope 그대로 기본 캘린더에 둔다", async () => {
    const { placement } = await placeNewEvent(member, { scope: "personal", school, calendarId: "" });
    expect(placement).toMatchObject({ scope: "personal", user: member._id });
    expect(placement.calendarId).toBeUndefined();
    expect((await placeNewEvent(manager, { scope: "school", school })).placement.scope).toBe("school");
  });

  test("캘린더를 고르면 scope는 그 캘린더를 따른다", async () => {
    expect((await placeNewEvent(manager, { scope: "personal", school, calendarId: sports })).placement).toMatchObject({ scope: "school", calendarId: sports });
    expect((await placeNewEvent(member, { scope: "school", school, calendarId: club })).placement).toMatchObject({ scope: "personal", calendarId: club });
  });

  test("권한이 없거나 짝이 맞지 않으면 거절한다", async () => {
    expect((await placeNewEvent(member, { scope: "school", school })).status).toBe(403);
    expect((await placeNewEvent(member, { scope: "personal", school, calendarId: sports })).status).toBe(403);
    expect((await placeNewEvent(manager, { scope: "personal", school, calendarId: club })).status).toBe(403);
    expect((await placeNewEvent({ ...manager, auth: "admin" }, { scope: "school", school, calendarId: elsewhere })).status).toBe(400);
    expect((await placeNewEvent(member, { scope: "all", school })).status).toBe(400);
    expect((await placeNewEvent(member, { scope: "personal", school, calendarId: String(oid()) })).status).toBe(404);
  });
});

test("알릴 일정은 내가 만든 것과 내가 속한 학교의 학교 일정이다", () => {
  expect(myEventsFilter(member)).toEqual({ $or: [{ user: member._id }, { scope: "school", school: { $in: [school] } }] });
  expect(myEventsFilter({ _id: member._id }).$or[1].school).toEqual({ $in: [] });
});
