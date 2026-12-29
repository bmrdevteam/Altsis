import {
  decryptLeanResult,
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
    encryptedProjection({ pre: (_name, fn) => (hook = fn), post: () => {}, methods: {} }, { encryptedFields });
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

describe("lean 조회의 암호문 풀기(#2733)", () => {
  test("실제 암호화 모델: lean으로 읽어도 data가 풀려 나온다", async () => {
    const { default: mongoose } = await import("mongoose");
    const { default: encrypt } = await import("mongoose-encryption");
    const schema = new mongoose.Schema({ user: String, data: Object });
    schema.plugin(encryptedProjection, { encryptedFields: ["data"] });
    schema.plugin(encrypt, { encryptionKey: Buffer.alloc(32, 1).toString("base64"), signingKey: Buffer.alloc(64, 2).toString("base64"), encryptedFields: ["data"] });
    const Model = mongoose.model("LeanDecryptTest", schema);
    const doc = new Model({ user: "u1", data: { 종합의견: "성실함", 봉사활동실적: [{ 시간: "2" }] } });
    await new Promise((resolve, reject) => doc.encrypt((err) => (err ? reject(err) : resolve())));
    const raw = doc.toObject({ depopulate: true });
    expect(raw._ct).toBeTruthy();
    expect(raw.data).toBeUndefined();
    decryptLeanResult([raw, null], schema.methods.decryptSync);
    expect(raw.data).toEqual({ 종합의견: "성실함", 봉사활동실적: [{ 시간: "2" }] });
    expect(raw._ct).toBeUndefined();
    expect(raw._ac).toBeUndefined();
  });

  test("lean이 아니거나 암호문이 없으면 건드리지 않는다", () => {
    const decrypt = jest.fn();
    decryptLeanResult({ user: "u1" }, decrypt);
    decryptLeanResult(null, decrypt);
    expect(decrypt).not.toHaveBeenCalled();
  });
});
