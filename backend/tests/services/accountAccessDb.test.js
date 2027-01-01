/**
 * 계정이나 학원을 끈 뒤 이미 가진 것(세션·열린 소켓·예약·알림 구독)으로 접속할 수 있는지(메모리 Mongo).
 * 토큰은 alterAccessTokensDb·alterOAuthGrantsDb가 본다. 다시 켜면 모두 전처럼 되어야 한다.
 */
import mongoose from "mongoose";
import { Academy, PushSubscription, Registration, User } from "../../src/models/index.js";
import { findActiveAccount, isAcademyOpen, restoreSessionAccount } from "../../src/services/accountAccess.js";
import { setAcademyActivated } from "../../src/services/academyActivation.js";
import { loadScheduleRunContext } from "../../src/services/alterScheduleContext.js";
import { setUsersActive } from "../../src/services/userActivation.js";
import { loadSubscriptionsByUser } from "../../src/services/webPushSend.js";
import { bumpAuthVersion } from "../../src/utils/authVersion.js";
import { setSessionSocketSweeper } from "../../src/utils/sessionSockets.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
/** 뿌리 DB의 학원 문서. 시험 환경의 Academy는 빈 객체라 이 파일에서만 채운다. */
const academy = { academyId, isActivated: true, save: async () => {} };
const findAcademy = ({ academyId: id }) => {
  const found = Promise.resolve(id === academyId ? academy : null);
  return Object.assign(found, { select: () => ({ lean: () => found }) });
};
const before = Academy.findOne;
let teacher;
let stamp;

beforeAll(async () => {
  await startEvalMongo();
  Academy.findOne = findAcademy;
});
afterAll(async () => {
  Academy.findOne = before;
  setSessionSocketSweeper(null);
  await stopEvalMongo();
});
beforeEach(async () => {
  academy.isActivated = true;
  await User(academyId).deleteMany({});
  teacher = await User(academyId).create({ userId: "access1", userName: "접속교사", auth: "member", academyId });
  stamp = { _id: String(teacher._id), academyId, authVersion: 0 };
});

const deactivate = () => setUsersActive(academyId, [String(teacher._id)], false);
const reactivate = () => User(academyId).updateOne({ _id: teacher._id }, { $set: { isActive: true } });

describe("세션", () => {
  test("켜진 학원의 활성 계정은 이어진다", async () => {
    const user = await restoreSessionAccount(stamp);
    expect(String(user._id)).toBe(stamp._id);
    expect(user.academyId).toBe(academyId);
  });

  test("학부모로만 등록된 계정은 표시가 없었어도 학부모 전용으로 이어지고, 계정은 고치지 않는다", async () => {
    await Registration(academyId).collection.insertOne({ user: teacher._id, role: "parent" });
    const user = await restoreSessionAccount(stamp);
    expect(user.isParent).toBe(true);
    await user.save();
    expect((await User(academyId).findById(teacher._id)).isParent).toBe(false);
    await Registration(academyId).deleteMany({ user: teacher._id });
  });

  test("계정을 끄면 끝나고, 다시 켜면 된다", async () => {
    await deactivate();
    expect(await restoreSessionAccount(stamp)).toBeNull();
    await reactivate();
    expect(await restoreSessionAccount(stamp)).toBeTruthy();
  });

  test("학원을 끄면 이미 로그인한 사람도 끝나고, 다시 켜면 된다", async () => {
    await setAcademyActivated(academyId, false);
    expect(await isAcademyOpen(academyId)).toBe(false);
    expect(await restoreSessionAccount(stamp)).toBeNull();
    await setAcademyActivated(academyId, true);
    expect(await restoreSessionAccount(stamp)).toBeTruthy();
  });

  test("소유자의 root는 학원 상태와 상관없이 열려 있다", async () => {
    expect(await isAcademyOpen("root")).toBe(true);
  });

  test("비밀번호가 바뀌기 전 세션, 지운 계정, 없는 학원은 끝난다", async () => {
    expect(await restoreSessionAccount({ ...stamp, academyId: "nosuch" })).toBeNull();
    expect(await restoreSessionAccount({ ...stamp, academyId: "constructor" })).toBeNull();
    bumpAuthVersion(teacher);
    await teacher.save();
    expect(await restoreSessionAccount(stamp)).toBeNull();
    expect(await restoreSessionAccount({ ...stamp, authVersion: 1 })).toBeTruthy();
    await User(academyId).deleteOne({ _id: teacher._id });
    expect(await findActiveAccount(academyId, stamp._id)).toBeNull();
  });
});

describe("세션 밖의 길", () => {
  test("비활성 계정의 예약은 건너뛴다", async () => {
    const doc = { user: teacher._id, season: new mongoose.Types.ObjectId(), trigger: "time" };
    const resolveAccess = async () => ({ academy: { alterSchedulesEnabled: true } });
    expect(String((await loadScheduleRunContext(academyId, doc, { resolveAccess })).user._id)).toBe(stamp._id);
    await deactivate();
    await expect(loadScheduleRunContext(academyId, doc, { resolveAccess })).rejects.toMatchObject({
      code: "SCHEDULE_USER_MISSING",
      skip: true,
    });
  });

  test("비활성 계정의 브라우저에는 알림을 보내지 않는다", async () => {
    await PushSubscription(academyId).deleteMany({});
    await PushSubscription(academyId).create({
      user: teacher._id,
      userId: teacher.userId,
      endpoint: "https://push.example/1",
      keys: { p256dh: "p", auth: "a" },
    });
    expect((await loadSubscriptionsByUser(academyId, [teacher._id])).size).toBe(1);
    await deactivate();
    expect((await loadSubscriptionsByUser(academyId, [teacher._id])).size).toBe(0);
  });

  test("계정이나 학원을 끌 때만 열린 소켓을 바로 다시 본다", async () => {
    let sweeps = 0;
    setSessionSocketSweeper(() => {
      sweeps += 1;
    });
    await deactivate();
    expect(sweeps).toBe(1);
    await deactivate(); // 이미 꺼진 계정: 바뀐 것이 없다
    expect(sweeps).toBe(1);
    await setAcademyActivated(academyId, false);
    expect(sweeps).toBe(2);
    await setAcademyActivated(academyId, true);
    expect(sweeps).toBe(2);
  });
});
