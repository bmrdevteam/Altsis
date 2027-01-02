/**
 * 시험용 가짜 DB 모델(#873). 실행기가 읽는 문서를 메모리에서 돌려준다.
 *
 * 쓰는 법(jest.mock 팩토리는 바깥 변수를 못 쓰므로 require로 같은 인스턴스를 가져온다):
 *   jest.mock("../../src/models/index.js", () =>
 *     require("../helpers/fakeModels.js").mockModelsModule(["AltForm", "Board"]));
 *   import { fakeModels } from "../helpers/fakeModels.js";
 *   fakeModels.reset(); fakeModels.put("AltForm", { _id: "form1", ... });
 *
 * 지원: Model(academyId).findById(id)[.lean()], .find({ _id: { $in } } | {})[.select()][.limit()][.lean()].
 * updateMany는 부를 수만 있고 문서를 바꾸지 않는다.
 * find는 _id $in 말고 다른 조건을 보지 않는다(limit·sort도 듣지 않는다). findOne은 넣은 첫 문서를 준다.
 * Academy는 뿌리 DB 모델이라 늘 가짜다: Academy.findOne({ academyId })[.select()][.lean()] — 넣은 학원이 없으면 null(시간대 없음 = 서울).
 * 가짜로 바꾸지 않은 모델은 진짜 모듈에서 꺼낸다. models/index.js는 mongodb 연결과 서로 불러 순환하므로
 * 펼쳐 복사하지 않고 쓸 때 읽는다.
 */

const state = { docs: {} };

const lazy = (value) => ({
  lean: async () => value,
  select() {
    return this;
  },
  limit() {
    return this;
  },
  sort() {
    return this;
  },
  then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
});

const fakeModel = (name) => () => ({
  findById: (id) => lazy((state.docs[name] || []).find((d) => String(d._id) === String(id)) || null),
  find: (query = {}) => {
    const ids = query?._id?.$in?.map(String);
    const all = state.docs[name] || [];
    return lazy(ids ? all.filter((d) => ids.includes(String(d._id))) : all);
  },
  findOne: () => lazy((state.docs[name] || [])[0] || null),
  updateMany: async () => ({ acknowledged: true }),
});

const fakeAcademy = {
  findOne: (query = {}) => lazy((state.docs.Academy || []).find((d) => d.academyId === query.academyId) || null),
};

export const fakeModels = {
  reset() {
    state.docs = {};
  },
  /** 모델 이름에 문서를 넣는다. 같은 문서 객체를 돌려주므로 시험에서 고쳐 상태를 바꿀 수 있다. */
  put(name, ...docs) {
    state.docs[name] = [...(state.docs[name] || []), ...docs];
    return docs[0];
  },
};

export const mockModelsModule = (names) => {
  const fakes = { __esModule: true, Academy: fakeAcademy };
  for (const name of names) fakes[name] = fakeModel(name);
  return new Proxy(fakes, {
    // eslint-disable-next-line no-undef
    get: (target, key) => (key in target ? target[key] : jest.requireActual("../../src/models/index.js")[key]),
  });
};
