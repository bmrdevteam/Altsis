/**
 * 학생 기록·평가처럼 잠가 두는 칸(mongoose-encryption)에 키 두 벌을 쓰게 한다. 잠그는 모델은 모두 이 플러그인을 단다.
 *
 * mongoose-encryption은 키를 하나만 알아서, 키를 바꾸는 순간 옛 글을 읽지 못한다. 그래서 옛 키를 _OLD로 함께 두면
 * 읽을 때는 새 키와 옛 키를 차례로 써 보고, 저장은 늘 새 키로만 한다. 저장된 옛 글은 services/keyRotation.js가 새 키로 옮기고,
 * 다 옮긴 뒤 _OLD를 지운다.
 */
import mongoose from "mongoose";
import encrypt from "mongoose-encryption";

/** E: 평가·출석(ENCKEY_E·SIGKEY_E), A: 학생 기록·발급 문서(ENCKEY_A·SIGKEY_A) */
const keysOf = (keySet, suffix, env) => ({
  encryptionKey: env[`ENCKEY_${keySet}${suffix}`],
  signingKey: env[`SIGKEY_${keySet}${suffix}`],
});
const isSet = ({ encryptionKey, signingKey }) => Boolean(encryptionKey?.trim() && signingKey?.trim());

const oldKeysOf = (keySet, env) => {
  const keys = keysOf(keySet, "_OLD", env);
  return isSet(keys) ? keys : null;
};

/** 옛 키가 놓여 있는가(옮기는 중인가) */
export const hasOldKeys = (env = process.env) => ["E", "A"].some((keySet) => oldKeysOf(keySet, env) !== null);

/** 키 한 벌로 잠그고 푸는 일(mongoose-encryption의 메서드)만 꺼낸다. */
const cipherOf = (keys, encryptedFields) => {
  const schema = new mongoose.Schema({});
  schema.plugin(encrypt, { ...keys, encryptedFields });
  return schema.methods;
};

/** 새 키로 해 보고, 안 되면 옛 키로 한다. 둘 다 안 되면 새 키의 오류를 낸다. */
const eitherKey = (current, old) =>
  function (...args) {
    try {
      return current.apply(this, args);
    } catch (err) {
      try {
        return old.apply(this, args);
      } catch {
        throw err;
      }
    }
  };

const { Binary } = mongoose.mongo;

/** 서명은 모델 이름을 함께 넣어 만든다. 모델의 문서가 아닌 것에 이름을 달아 준다. */
const named = (raw, modelName) => Object.defineProperty({ ...raw }, "constructor", { value: { modelName }, enumerable: false });

const isSignedBy = (cipher, raw, modelName) => {
  try {
    cipher.authenticateSync.call(raw, modelName);
    return true;
  } catch {
    return false;
  }
};

const unlocked = (cipher, { _id, _ct, _ac }, encryptedFields) => {
  const doc = { _id, _ct, _ac };
  cipher.decryptSync.call(doc);
  return Object.fromEntries(encryptedFields.map((field) => [field, doc[field]]));
};

/**
 * DB에서 바로 읽은 문서({ _id, _ct, _ac })를 새 키로 다시 잠근다. 저장하지 않고 쓸 값만 돌려준다.
 * 되읽어 처음과 같은지까지 본 것만 내놓는다: 잘못 잠근 값으로 덮으면 되돌릴 수 없다.
 * @returns {Promise<{ state: "current" } | { state: "moved", set: { _ct: unknown, _ac: unknown } } | { state: "unreadable" }>}
 */
const createRewrap = ({ current, old, encryptedFields }) =>
  async (raw, modelName) => {
    if (isSignedBy(current, raw, modelName)) return { state: "current" };
    if (!old || !isSignedBy(old, raw, modelName)) return { state: "unreadable" };
    const values = unlocked(old, raw, encryptedFields);
    const next = named({ _id: raw._id, ...values }, modelName);
    await new Promise((resolve, reject) => current.encrypt.call(next, (err) => (err ? reject(err) : resolve())));
    next._ct = new Binary(next._ct);
    current.sign.call(next, () => {});
    const set = { _ct: next._ct, _ac: new Binary(next._ac) };
    const readBack = { _id: raw._id, ...set };
    if (!isSignedBy(current, readBack, modelName) || JSON.stringify(unlocked(current, readBack, encryptedFields)) !== JSON.stringify(values)) {
      throw new Error(`새 키로 다시 잠근 값이 처음과 다릅니다(${modelName} ${raw._id}).`);
    }
    return { state: "moved", set };
  };

/**
 * mongoose 스키마 플러그인.
 * @param {import("mongoose").Schema} schema
 * @param {{ keySet: "E"|"A", encryptedFields: string[], env?: Record<string, string|undefined> }} options
 */
export const encryptedFieldsPlugin = (schema, { keySet, encryptedFields, env = process.env }) => {
  const keys = keysOf(keySet, "", env);
  const oldKeys = oldKeysOf(keySet, env);
  schema.plugin(encrypt, { ...keys, encryptedFields });
  const current = { ...schema.methods };
  const old = oldKeys && cipherOf(oldKeys, encryptedFields);
  if (old) {
    schema.methods.authenticateSync = eitherKey(current.authenticateSync, old.authenticateSync);
    schema.methods.decryptSync = eitherKey(current.decryptSync, old.decryptSync);
  }
  const rewrap = createRewrap({ current, old, encryptedFields });
  schema.statics.rewrapWithCurrentKey = function (raw) {
    return rewrap(raw, this.modelName);
  };
};
