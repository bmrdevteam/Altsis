/**
 * 교과목 항목 저장을 메모리 Mongo로 본다.
 * 값이 없던 학교, 보낸 것만 바뀌는 것, 함께 저장, 학교 조회에 섞여 나가지 않는 것.
 */
import { findSubjectItems, updateSubjectItems } from "../../src/controllers/schoolSubjectItems.js";
import { School } from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
let schoolId;

const call = async (handler, body, _id = schoolId) => {
  const out = {};
  const res = {
    status: (code) => ((out.status = code), res),
    send: (sent) => ((out.body = sent), res),
  };
  await handler({ user: { academyId }, params: { _id }, body }, res);
  return out;
};
const put = (body, _id) => call(updateSubjectItems, body, _id);
const calculus = (values) => ({ column: "과목", name: "미적분", values });

beforeAll(async () => {
  await startEvalMongo();
  // 새 칸이 생기기 전에 만들어진 학교: 값이 아예 없다.
  const { insertedId } = await School(academyId).collection.insertOne({ schoolId: "items1", schoolName: "항목중" });
  schoolId = insertedId;
}, 60000);

afterAll(stopEvalMongo);

test("값이 없는 학교는 빈 항목이고, 처음 저장할 수 있다", async () => {
  expect((await call(findSubjectItems)).body.subjectItems).toEqual({ labels: [], names: [] });
  const saved = await put({ labels: ["영어"], names: [calculus([{ label: "영어", value: "Calculus" }])] });
  expect(saved.status).toBe(200);
  expect((await call(findSubjectItems)).body).toEqual(saved.body);
});

test("두 사람이 함께 항목과 값을 저장해도 둘 다 남는다", async () => {
  const both = await Promise.all([
    put({ names: [{ column: "과목", name: "화법과 작문", values: [{ label: "영어", value: "Speech" }] }] }),
    put({ names: [{ column: "교과", name: "수학", values: [{ label: "영어", value: "Mathematics" }] }] }),
  ]);
  expect(both.map(({ status }) => status)).toEqual([200, 200]);
  const { names } = (await call(findSubjectItems)).body.subjectItems;
  expect(names.map(({ name }) => name).sort()).toEqual(["미적분", "수학", "화법과 작문"].sort());
});

test("이름을 바꾸면 값이 따라가고, 빼면 값까지 지운다", async () => {
  const renamed = await put({ rename: { from: "영어", to: "English" } });
  expect(renamed.body.subjectItems.names).toContainEqual(calculus([{ label: "English", value: "Calculus" }]));
  expect((await put({ labels: [] })).body.subjectItems).toEqual({ labels: [], names: [] });
});

test("학교를 그냥 읽으면 항목은 나가지 않는다", async () => {
  await put({ labels: ["영어"] });
  expect((await School(academyId).findById(schoolId).lean()).subjectItems).toBeUndefined();
});

test("잘못된 요청과 없는 학교는 저장하지 않는다", async () => {
  expect((await put({})).status).toBe(400);
  expect((await put({ labels: ["영/어"] })).status).toBe(400);
  expect((await put({ rename: { from: "없음", to: "영어2" } })).status).toBe(400);
  expect((await put({ labels: ["영어"] }, "0123456789abcdef01234567")).status).toBe(404);
});
