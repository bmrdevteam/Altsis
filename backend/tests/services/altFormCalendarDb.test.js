/** 활동 마감이 구성원의 일정 화면에 나오는 모양으로 저장되는지 메모리 Mongo로 본다. */
import mongoose from "mongoose";
import { CalendarEvent } from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { syncFormCalendar } from "../../src/services/altFormCalendar.js";

const mockMembers = [];
jest.mock("../../src/services/altForms.js", () => ({ resolveFormMemberUsers: async () => mockMembers }));
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => true }));
jest.mock("../../src/services/formNotices.js", () => ({ syncFormDeadlineNotice: async () => {} }));
jest.mock("../../src/services/creatorLocale.js", () => ({ localesOfUsers: async () => () => "ko" }));

beforeAll(() => startEvalMongo(), 60000);
afterAll(stopEvalMongo);

test("마감 일정에 보드의 학교를 적는다", async () => {
  const oid = () => new mongoose.Types.ObjectId();
  const board = { _id: oid(), school: oid() };
  const user = oid();
  mockMembers.push({ user });
  const form = { _id: oid(), title: "체험학습 신청", isActive: true, settings: { closeAt: "2026-12-30T14:59:00.000Z" } };
  await syncFormCalendar(EVAL_ACADEMY, form, board, { _id: user });
  const [saved, ...rest] = await CalendarEvent(EVAL_ACADEMY).find({ user }).lean();
  expect(rest).toHaveLength(0);
  expect(String(saved.school)).toBe(String(board.school));
  expect(saved).toMatchObject({ scope: "personal", sourceType: "altForm", isAllDay: true });
});
