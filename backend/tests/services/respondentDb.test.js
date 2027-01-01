/** 응답에 남기는 낸 사람의 학년과 반(services/respondent.js). 메모리 Mongo로 본다. */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import mongoose from "mongoose";
import { respondentOf } from "../../src/services/respondent.js";
import { driveWorld } from "../helpers/driveWorld.js";

const world = driveWorld();
const { HOME, models } = world;
const user = { _id: new mongoose.Types.ObjectId(), userId: "s1", userName: "이도윤" };
const register = (more) => models.Registration(HOME).create({ season: new mongoose.Types.ObjectId(), school: String(world.school._id), schoolId: "s", schoolName: "학교", year: "2027", term: "1", user: user._id, userId: "s1", userName: "이도윤", role: "student", isActivated: true, ...more });
const classNow = async () => (await respondentOf({ academyId: HOME, board: world.board, user }))._respondentClass;

beforeEach(() => models.Registration(HOME).deleteMany({ user: user._id }));

test("지금 학기의 학년과 반을 적는다. 여러 학기면 늦게 시작한 것", async () => {
  await register({ grade: "1", group: "3", period: { start: "2026-03-02" } });
  await register({ grade: "2", group: "1", period: { start: "2027-03-02" } });
  await register({ grade: "9", period: { start: "2028-03-02" }, isActivated: false });
  expect(await classNow()).toEqual({ grade: "2", group: "1" });
});

test("다른 학교의 등록, 교사, 학년이 없는 학생은 적지 않는다", async () => {
  await register({ grade: "1", school: String(new mongoose.Types.ObjectId()) });
  await register({ grade: "1", role: "teacher" });
  await register({});
  expect(await classNow()).toBeUndefined();
});
