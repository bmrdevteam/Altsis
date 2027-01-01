/** 보안 키 바꾸기: 두 키로 읽고 새 키로만 저장하며, 옛 글을 빠짐없이 새 키로 옮긴다. */
import { randomBytes } from "crypto";
import mongoose from "mongoose";
import { createKeyRotation } from "../../src/services/keyRotation.js";
import { encryptedFieldsPlugin, hasOldKeys } from "../../src/utils/encryptedFields.js";

const { Binary } = mongoose.mongo;
const key = (bytes) => randomBytes(bytes).toString("base64");
const pair = (suffix = "") => ({ [`ENCKEY_E${suffix}`]: key(32), [`SIGKEY_E${suffix}`]: key(64) });
const OLD = pair();
const NEW = pair();
const asOld = ({ ENCKEY_E, SIGKEY_E }) => ({ ENCKEY_E_OLD: ENCKEY_E, SIGKEY_E_OLD: SIGKEY_E });
const EVALUATION = { 점수: 95, 의견: "잘했습니다. ~!@", 표: [{ 가: null }], 빈칸: "" };

/** 키가 다른 서버마다 따로 컴파일한 같은 이름의 모델 */
const modelWith = (env) => {
  const schema = new mongoose.Schema({ studentName: String, evaluation: { type: Object } });
  schema.plugin(encryptedFieldsPlugin, { keySet: "E", encryptedFields: ["evaluation"], env });
  return mongoose.createConnection().model("Enrollment", schema);
};

/** save가 DB에 적는 것(pre save 훅이 잠그고 서명한 뒤의 문서) */
const stored = async (Model, evaluation = EVALUATION) => {
  const doc = new Model({ studentName: "가나", evaluation });
  await new Promise((resolve, reject) => doc.encrypt((err) => (err ? reject(err) : resolve())));
  doc.sign(() => {});
  const { _id, studentName, _ct, _ac } = doc.toObject({ virtuals: false });
  return { _id, studentName, _ct: new Binary(_ct.buffer ?? _ct), _ac: new Binary(_ac.buffer ?? _ac) };
};
const read = (Model, raw) => Model.hydrate({ ...raw }).evaluation;

const before = modelWith(OLD);
const moving = modelWith({ ...NEW, ...asOld(OLD) });
const after = modelWith(NEW);

describe("두 키로 읽고 새 키로 저장하기", () => {
  test("옛 키만 아는 글을 새 서버가 읽고, 저장하면 새 키로 잠긴다", async () => {
    const old = await stored(before);
    expect(read(before, old)).toEqual(EVALUATION);
    expect(() => read(after, old)).toThrow();
    expect(read(moving, old)).toEqual(EVALUATION);
    const saved = await stored(moving);
    expect(read(after, saved)).toEqual(EVALUATION);
    expect(() => read(before, saved)).toThrow();
  });

  test("옮기는 중에도 고쳐진 글은 읽지 않는다", async () => {
    const raw = await stored(before);
    const bytes = Buffer.from(raw._ct.buffer);
    bytes[bytes.length - 1] ^= 1;
    expect(() => read(moving, { ...raw, _ct: new Binary(bytes) })).toThrow();
  });

  test("옛 키 두 개가 다 있어야 옮기는 중이다", () => {
    expect(hasOldKeys({ ...NEW, ...asOld(OLD) })).toBe(true);
    expect(hasOldKeys({ ...NEW, ENCKEY_E_OLD: " ", SIGKEY_E_OLD: "x" })).toBe(false);
    expect(hasOldKeys(NEW)).toBe(false);
  });
});

/** model.collection이 하는 일 가운데 옮기기가 쓰는 것만 */
const withRows = (Model, rows, { onUpdate } = {}) => {
  const collection = {
    find: (query) => {
      let found = rows.filter((row) => row._ct && (!query._id || String(row._id) > String(query._id.$gt)));
      const cursor = {
        sort: () => { found = [...found].sort((a, b) => (String(a._id) < String(b._id) ? -1 : 1)); return cursor; },
        limit: (n) => { found = found.slice(0, n); return cursor; },
        toArray: async () => found.map((row) => ({ _id: row._id, _ct: row._ct, _ac: row._ac })),
      };
      return cursor;
    },
    updateOne: async ({ _id, _ct }, { $set }) => {
      await onUpdate?.(_id);
      const row = rows.find((one) => one._id === _id && one._ct === _ct);
      if (row) Object.assign(row, $set);
      return { matchedCount: row ? 1 : 0 };
    },
  };
  return { collection, rewrapWithCurrentKey: (raw) => Model.rewrapWithCurrentKey(raw) };
};
const rotationOf = (places, more) =>
  createKeyRotation({ listPlaces: async () => places.map((model, at) => ({ name: `m${at}`, model })), claim: async () => true, pause: async () => {}, ...more });

describe("옛 글 옮기기", () => {
  test("여러 모델의 옛 글을 모두 옮기고, 다시 돌아 남은 것이 없을 때 끝난다", async () => {
    const first = await Promise.all(Array.from({ length: 230 }, (_, n) => stored(n % 3 ? before : after, { 점수: n })));
    const second = [...(await Promise.all([stored(before), stored(before)])), { _id: new mongoose.Types.ObjectId(), studentName: "잠근 칸 없음" }];
    const rotation = rotationOf([withRows(moving, first), withRows(moving, second)]);
    await rotation.tick();
    expect(rotation.isFinished()).toBe(false);
    await rotation.tick();
    expect(rotation.isFinished()).toBe(true);
    expect(first.map((row) => read(after, row).점수)).toEqual(Array.from({ length: 230 }, (_, n) => n));
    expect(second.slice(0, 2).map((row) => read(after, row))).toEqual([EVALUATION, EVALUATION]);
    expect(second[2]._ct).toBeUndefined();
    expect(first[0].studentName).toBe("가나");
  });

  test("옮기는 사이 사람이 저장한 글은 덮지 않는다", async () => {
    const rows = [await stored(before)];
    const saved = await stored(moving, { 점수: "새로 저장" });
    const model = withRows(moving, rows, { onUpdate: async () => Object.assign(rows[0], { _id: rows[0]._id, _ct: saved._ct, _ac: saved._ac }) });
    await rotationOf([model]).tick();
    expect(rows[0]._ct).toBe(saved._ct);
  });

  test("시간이 차면 멈췄다가 그 자리에서 잇고, 다른 서버가 맡은 동안은 쉰다", async () => {
    const rows = await Promise.all(Array.from({ length: 250 }, () => stored(before)));
    let clock = 0;
    let mine = false;
    const rotation = rotationOf([withRows(moving, rows)], { now: () => (clock += 15_000), claim: async () => mine });
    const moved = () => rows.filter((row) => { try { return Boolean(read(after, row)); } catch { return false; } }).length;
    await rotation.tick();
    expect(moved()).toBe(0);
    mine = true;
    await rotation.tick();
    expect(moved()).toBe(100);
    for (let n = 0; n < 12 && !rotation.isFinished(); n += 1) await rotation.tick();
    expect([moved(), rotation.isFinished()]).toEqual([250, true]);
  });

  test("풀리지 않는 글은 그대로 두고 나머지를 끝낸다", async () => {
    const stranger = await stored(modelWith(pair()));
    const rows = [stranger, await stored(before)];
    const kept = { ...stranger };
    const rotation = rotationOf([withRows(moving, rows)]);
    await rotation.tick();
    await rotation.tick();
    expect(rows[0]).toEqual(kept);
    expect(read(after, rows[1])).toEqual(EVALUATION);
    expect(rotation.isFinished()).toBe(true);
  });
});
