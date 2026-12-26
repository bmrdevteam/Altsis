/**
 * Academy 비밀값(aiApiKey, aiImageApiKey, emailSmtp.pass)을 DB에서는 감싸 두고, 읽은 문서에서는 평문으로 둔다.
 * lean 결과와 일반 문서 모두 같은 모양이라 기존 호출부(academy.aiApiKey)는 바뀌지 않는다.
 */
import { openSecret, sealSecret } from "../utils/secretBox.js";

const KEYS = ["aiApiKey", "aiImageApiKey"];

/** 일반 문서는 내부 값(_doc)을 직접 고쳐 변경 표시를 남기지 않는다. */
const fieldsOf = (doc) => (doc && doc.$__ && doc._doc ? doc._doc : doc);

export const openAcademySecrets = (doc) => {
  const fields = fieldsOf(doc);
  if (!fields || typeof fields !== "object") return doc;
  for (const key of KEYS) if (typeof fields[key] === "string") fields[key] = openSecret(fields[key]);
  const smtp = fieldsOf(fields.emailSmtp);
  if (smtp && typeof smtp.pass === "string") smtp.pass = openSecret(smtp.pass);
  return doc;
};

const sealIn = (target) => {
  if (!target || typeof target !== "object") return;
  for (const key of KEYS) if (typeof target[key] === "string") target[key] = sealSecret(target[key]);
  if (typeof target["emailSmtp.pass"] === "string") {
    target["emailSmtp.pass"] = sealSecret(target["emailSmtp.pass"]);
  }
  if (target.emailSmtp && typeof target.emailSmtp.pass === "string") {
    const smtp = typeof target.emailSmtp.toObject === "function" ? target.emailSmtp.toObject() : target.emailSmtp;
    target.emailSmtp = { ...smtp, pass: sealSecret(smtp.pass) };
  }
};

export const sealAcademyUpdate = (update) => {
  if (!update || typeof update !== "object" || Array.isArray(update)) return update;
  sealIn(update);
  sealIn(update.$set);
  sealIn(update.$setOnInsert);
  return update;
};

const READS = ["find", "findOne", "findOneAndUpdate", "findOneAndReplace", "findOneAndDelete", "findOneAndRemove"];
const WRITES = ["updateOne", "updateMany", "update", "findOneAndUpdate", "replaceOne", "findOneAndReplace"];

export const installAcademySecretHooks = (schema) => {
  schema.pre("save", function sealOnSave(next) {
    for (const key of KEYS) if (this.isModified(key) && typeof this[key] === "string") this[key] = sealSecret(this[key]);
    if (this.emailSmtp && this.isModified("emailSmtp") && typeof this.emailSmtp.pass === "string") {
      this.emailSmtp.pass = sealSecret(this.emailSmtp.pass);
    }
    next();
  });
  // 저장한 뒤 메모리의 문서는 다시 평문으로 둔다(저장 직후 키를 쓰는 호출부가 있다).
  schema.post("save", function openAfterSave(doc) {
    openAcademySecrets(doc);
  });
  // 저장이 실패해도 메모리의 문서는 평문으로 되돌린다(잡아서 계속 쓰는 호출부가 있을 수 있다).
  schema.post("save", function openAfterFailedSave(error, doc, next) {
    openAcademySecrets(doc);
    next(error);
  });
  schema.pre(WRITES, function sealOnUpdate() {
    sealAcademyUpdate(this.getUpdate());
  });
  schema.post(READS, function openAfterRead(result) {
    if (Array.isArray(result)) result.forEach(openAcademySecrets);
    else openAcademySecrets(result);
  });
};

/**
 * 예전 평문 값을 감쌀 $set. 바꿀 것이 없으면 null. 감싼 값과 빈 값은 건드리지 않는다.
 * scripts/encryptAcademySecrets.js가 쓴다.
 */
export const academySecretMigration = (row, key) => {
  const $set = {};
  for (const field of KEYS) {
    if (typeof row?.[field] !== "string" || !row[field]) continue;
    const sealed = sealSecret(row[field], key);
    if (sealed !== row[field]) $set[field] = sealed;
  }
  const pass = row?.emailSmtp?.pass;
  if (typeof pass === "string" && pass) {
    const sealed = sealSecret(pass, key);
    if (sealed !== pass) $set["emailSmtp.pass"] = sealed;
  }
  return Object.keys($set).length ? $set : null;
};
