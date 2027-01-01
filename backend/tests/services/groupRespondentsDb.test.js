/** 그룹(학생 전체 등)으로 연 보드의 제출 현황 대상. 학생의 할 일에는 있는데 현황은 0명이었다. 메모리 Mongo로 본다. */
jest.mock("p-queue", () => ({ __esModule: true, default: class { add(job) { return job(); } } }));
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());

import mongoose from "mongoose";
import { formRespondentIds } from "../../src/services/formRespondents.js";
import { driveWorld } from "../helpers/driveWorld.js";

const world = driveWorld();
const { HOME, models } = world;
const people = {};
const join = async (name, role, more = {}) => {
  const school = { school: world.school._id, schoolId: "grp", schoolName: "학교" };
  const user = await models.User(HOME).create({ userId: name, userName: name, auth: "member", schools: role === "parent" ? [] : [school], ...more.user });
  await models.Registration(HOME).create({ ...school, season: new mongoose.Types.ObjectId(), year: "2027", term: "1", user: user._id, userId: name, userName: name, role, isActivated: true, period: { start: "2020-01-01", end: "2099-12-31" }, ...more.reg });
  people[name] = String(user._id);
};
const board = (more) => ({ _id: new mongoose.Types.ObjectId(), school: world.school._id, schoolId: "grp", members: { groups: {}, users: [] }, ...more });
const names = (ids) => ids.map((id) => Object.keys(people).find((name) => people[name] === id)).sort();
const targets = async (form, more) => names(await formRespondentIds(HOME, form, board(more)));

beforeEach(async () => {
  for (const name of ["User", "Registration"]) await models[name](HOME).deleteMany({ userId: { $in: Object.keys(people) } });
  await join("student1", "student");
  await join("student2", "student");
  await join("student9", "student", { reg: { isActivated: false } });
  await join("teacher1", "teacher");
  await join("teacher2", "teacher");
  await join("academyadmin", "teacher", { user: { auth: "admin" } });
});

const groups = { student: true, teacher: false, manager: true, parent: false };

test("학생 전체로 연 보드는 지금 등록된 학생이 모두 대상이다", async () => {
  expect(await targets({}, { members: { groups, users: [] } })).toEqual(["student1", "student2"]);
});

test("따로 넣은 사람과 그룹을 합치고, 겹치는 사람은 한 번만 센다", async () => {
  const users = ["teacher1", "student1"].map((name) => ({ user: people[name], userId: name, userName: name }));
  expect(await targets({}, { members: { groups, users } })).toEqual(["student1", "student2", "teacher1"]);
});

test("교사 그룹이어도 만든 교사, 보드 운영자, 학원 관리자는 빠진다", async () => {
  const more = { members: { groups: { ...groups, teacher: true }, users: [] }, creator: people.teacher1 };
  expect(await targets({}, more)).toEqual(["student1", "student2", "teacher2"]);
  expect(await targets({ creator: people.teacher2 }, more)).toEqual(["student1", "student2"]);
});

test("활동에 응답자를 따로 정했으면 보드 그룹을 더하지 않는다", async () => {
  const members = { groups: {}, users: [{ user: people.student2, userId: "student2", userName: "student2" }] };
  expect(await targets({ members }, { members: { groups, users: [] } })).toEqual(["student2"]);
});
