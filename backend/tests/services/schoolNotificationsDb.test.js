/**
 * 학교 전체 알림 저장을 메모리 Mongo로 본다.
 * 값이 없던 학교, 보낸 칸만 바뀌는 것, 옛 화면이 부르던 요청 꼴.
 */
import { updateNotificationEvents } from "../../src/controllers/schoolNotifications.js";
import { School } from "../../src/models/index.js";
import { isSchoolNotificationOn } from "../../src/services/schoolNotifications.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
let schoolId;

const put = async (body, _id = schoolId) => {
  const out = {};
  const res = {
    status: (code) => ((out.status = code), res),
    send: (sent) => ((out.body = sent), res),
  };
  await updateNotificationEvents({ user: { academyId }, params: { _id }, body }, res);
  return out;
};

beforeAll(async () => {
  await startEvalMongo();
  // 새 칸이 생기기 전에 만들어진 학교: 값이 아예 없다.
  const { insertedId } = await School(academyId).collection.insertOne({
    schoolId: "notif1",
    schoolName: "알림중",
    boardNotificationEvents: { newPost: true },
  });
  schoolId = insertedId;
}, 60000);

afterAll(stopEvalMongo);

test("값이 없는 학교는 켜짐이고, 끄면 그 칸만 꺼진다", async () => {
  expect(await isSchoolNotificationOn(academyId, schoolId, "classInvitation")).toBe(true);
  const { status, body } = await put({ notificationEvents: { classInvitation: false } });
  expect(status).toBe(200);
  expect(body.notificationEvents.classInvitation).toBe(false);
  expect(body.notificationEvents.docApproval).toBe(true);
  expect(body.boardNotificationEvents.newPost).toBe(true);
  expect(await isSchoolNotificationOn(academyId, schoolId, "classInvitation")).toBe(false);
  expect(await isSchoolNotificationOn(academyId, schoolId, "classApproval")).toBe(true);
});

test("보드 칸은 옛 화면이 보내던 꼴로도 바뀌고 다른 묶음은 그대로다", async () => {
  const { body } = await put({
    boardNotificationEvents: { newPost: false, boardInvitation: true, altFormApprovalRequest: false },
  });
  expect(body.boardNotificationEvents).toMatchObject({ newPost: false, boardInvitation: true });
  expect(body.notificationEvents.classInvitation).toBe(false);
});

test("빈 요청과 없는 학교는 저장하지 않는다", async () => {
  expect((await put({})).status).toBe(400);
  expect((await put({ notificationEvents: { classInvitation: "no" } })).status).toBe(400);
  expect((await put({ notificationEvents: { classInvitation: true } }, "0123456789abcdef01234567")).status).toBe(404);
});
