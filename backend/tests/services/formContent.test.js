/** 양식 저장의 겹침 가리기: 데이터베이스 없이 순서만 본다. 실제 저장은 formContentDb.test.js가 본다. */
let mockRows;
let mockBeforeWrite;
const mockCopy = (value) => (value ? JSON.parse(JSON.stringify(value)) : value);
jest.mock("../../src/models/index.js", () => ({
  Form: () => ({
    findById: (id) => {
      const query = { select: () => query, lean: async () => mockCopy(mockRows[id]) };
      return query;
    },
    findOneAndUpdate: (filter, { $set }) => ({
      lean: async () => {
        mockBeforeWrite?.();
        const row = mockRows[filter._id];
        if (!row || ("updatedAt" in filter && (row.updatedAt ?? null) !== filter.updatedAt)) return null;
        Object.assign(row, mockCopy($set), { updatedAt: `${row.updatedAt ?? ""}+` });
        return mockCopy(row);
      },
    }),
  }),
}));

import { contentTagOf, saveFormContent } from "../../src/services/formContent.js";

const user = { userId: "a", userName: "시험관리자" };
const save = (title, baseTag) => saveFormContent({ academyId: "x", formId: "f", content: { title, data: [] }, baseTag, user });
beforeEach(() => {
  mockRows = { f: { title: "처음", data: [] } };
  mockBeforeWrite = undefined;
});

test("표가 맞으면 저장하고 새 표를 준다", async () => {
  const { form } = await save("고침", contentTagOf(mockRows.f));
  expect(form.contentTag).toBe(contentTagOf(mockRows.f));
  expect(mockRows.f.title).toBe("고침");
});

test("그사이 바뀌었으면 저장하지 않는다. 누가 했는지 모르면 이름을 붙이지 않는다", async () => {
  const old = contentTagOf(mockRows.f);
  await save("먼저");
  expect((await save("나중", old)).conflict).toMatchObject({ userName: "시험관리자", contentTag: contentTagOf(mockRows.f) });
  mockRows.f.title = "다른 길로 바뀜";
  expect((await save("나중", old)).conflict.userName).toBeUndefined();
  expect(mockRows.f.title).toBe("다른 길로 바뀜");
});

test("읽고 쓰는 사이에 다른 사람이 저장해도 덮지 않는다", async () => {
  const old = contentTagOf(mockRows.f);
  mockBeforeWrite = () => {
    mockBeforeWrite = undefined;
    Object.assign(mockRows.f, { title: "끼어든 저장", updatedAt: "뒤" });
  };
  expect((await save("나중", old)).conflict).toBeDefined();
  expect(mockRows.f.title).toBe("끼어든 저장");
});

test("저장된 때가 거듭 어긋나도 저장이 막히지 않는다", async () => {
  let n = 0;
  mockBeforeWrite = () => (mockRows.f.updatedAt = `${(n += 1)}`);
  expect((await save("고침", contentTagOf(mockRows.f))).form.title).toBe("고침");
});

test("양식이 없으면 빈 결과", async () => {
  mockRows = {};
  expect(await save("고침")).toEqual({});
});
