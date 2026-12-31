/** 양식 저장의 겹침 가리기(services/formContent.js)를 메모리 Mongo와 실제 컨트롤러로 본다. 자료는 지어낸 것이다. */
import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { Form } from "../../src/models/index.js";
import * as forms from "../../src/controllers/forms.js";

const plain = (value) => JSON.parse(JSON.stringify(value));
const person = (userId, userName) => ({ _id: new mongoose.Types.ObjectId(), academyId: EVAL_ACADEMY, userId, userName, auth: "admin", schools: [] });
const first = person("sample-admin-1", "시험관리자1");
const second = person("sample-admin-2", "시험관리자2");
const block = (text) => [{ id: "a", type: "paragraph", data: { text, style: {} } }];

let id;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  await Form(EVAL_ACADEMY).deleteMany({});
  // 예전 양식: 편집기가 만든 표시도, 고친 때도 없다.
  const { insertedId } = await Form(EVAL_ACADEMY).collection.insertOne({ type: "print", title: "성적표", data: block("처음"), userId: "old", userName: "옛사람" });
  id = String(insertedId);
});

const call = async (handler, user, req = {}) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, query: {}, params: { _id: id }, ...req }, res);
  return { status: res._getStatusCode(), body: plain(res._getData() || {}) };
};
const open = async (user) => (await call(forms.find, user, { query: { contentTag: "true" } })).body.form;
const save = (user, text, baseTag) => call(forms.update, user, { body: { title: "성적표", data: block(text), baseTag } });
const stored = async () => (await Form(EVAL_ACADEMY).findById(id).lean()).data[0].data.text;

test("예전 양식도 열어서 저장할 수 있고, 이어서 다시 저장할 수 있다", async () => {
  const form = await open(first);
  const saved = await save(first, "고침", form.contentTag);
  expect(saved.status).toBe(200);
  expect((await save(first, "또 고침", saved.body.form.contentTag)).status).toBe(200);
  expect(await stored()).toBe("또 고침");
});

test("다른 사람이 먼저 저장했으면 저장하지 않고 누가 언제 했는지 알린다", async () => {
  const [mine, theirs] = [await open(first), await open(second)];
  await save(second, "먼저 저장", theirs.contentTag);
  const blocked = await save(first, "내 것", mine.contentTag);
  expect(blocked.status).toBe(409);
  expect(blocked.body).toMatchObject({ message: "FORM_SAVED_ELSEWHERE", userName: "시험관리자2" });
  expect(Date.parse(blocked.body.savedAt)).not.toBeNaN();
  expect(await stored()).toBe("먼저 저장");

  // 덮어쓰기: 알린 내용의 표로 다시 보낸다.
  expect((await save(first, "내 것", blocked.body.contentTag)).status).toBe(200);
  expect(await stored()).toBe("내 것");
});

test("같은 때에 저장해도 한 사람만 저장된다", async () => {
  const { contentTag } = await open(first);
  const results = await Promise.all([save(first, "하나", contentTag), save(second, "둘", contentTag)]);
  expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
});

test("권한만 바꾼 것과 같은 내용을 다시 보낸 것은 겹침이 아니다", async () => {
  const { contentTag } = await open(first);
  await call(forms.updatePermission, second, { body: { student: true } });
  expect((await save(first, "고침", contentTag)).status).toBe(200);
  expect((await save(first, "고침", contentTag)).status).toBe(200);
});

test("내용 표를 보내지 않으면 전처럼 저장하고, 누가 저장했는지는 양식에 싣지 않는다", async () => {
  expect((await save(first, "고침")).status).toBe(200);
  expect(await stored()).toBe("고침");
  expect((await call(forms.find, first)).body.form.contentSaved).toBeUndefined();
  expect((await call(forms.find, first)).body.form.contentTag).toBeUndefined();
  expect((await open(first)).contentSaved).toBeUndefined();
});

test("고치던 내용으로 사본을 만들고 원본은 그대로 둔다", async () => {
  const { status, body } = await call(forms.copy, first, { body: { title: "성적표", data: block("내 것") } });
  expect(status).toBe(200);
  expect(body.form.data[0].data.text).toBe("내 것");
  expect(String(body.form._id)).not.toBe(id);
  expect(await stored()).toBe("처음");
});
