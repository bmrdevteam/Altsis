import {
  encryptedProjection,
  excludesEncryptedFields,
} from "../../src/utils/encryptedProjection.js";

describe("암호화 칸을 뺀 조회인지", () => {
  test("암호화 칸을 모두 빼면 참", () => {
    expect(excludesEncryptedFields({ evaluation: 0, info: 0 }, ["evaluation"])).toBe(true);
    expect(excludesEncryptedFields({ evaluation: false }, ["evaluation"])).toBe(true);
  });

  test("빼지 않았거나, 다른 칸만 뺐거나, 일부만 빼면 거짓", () => {
    expect(excludesEncryptedFields(undefined, ["evaluation"])).toBe(false);
    expect(excludesEncryptedFields({ info: 0 }, ["evaluation"])).toBe(false);
    expect(excludesEncryptedFields({ evaluation: 1 }, ["evaluation"])).toBe(false);
    expect(excludesEncryptedFields({ a: 0 }, ["a", "b"])).toBe(false);
    expect(excludesEncryptedFields({ a: 0 }, [])).toBe(false);
  });
});

describe("플러그인", () => {
  const hookOf = (encryptedFields) => {
    let hook;
    encryptedProjection({ pre: (_name, fn) => (hook = fn) }, { encryptedFields });
    return hook;
  };
  const queryWith = (projection) => ({ projection: () => projection, select: jest.fn() });

  test("암호화 칸을 뺀 조회는 암호문과 인증 칸도 함께 뺀다", () => {
    const query = queryWith({ evaluation: 0 });
    hookOf(["evaluation"]).call(query);
    expect(query.select).toHaveBeenCalledWith({ _ct: 0, _ac: 0 });
  });

  test("그 밖의 조회는 건드리지 않는다", () => {
    const query = queryWith({ info: 0 });
    hookOf(["evaluation"]).call(query);
    expect(query.select).not.toHaveBeenCalled();
  });
});
