/**
 * 백업 파일로 학원 데이터 한 종류를 통째로 바꾼다(controllers/academyBackup.js의 restoreBackup이 쓴다).
 *
 * 지금 데이터는 새 데이터가 모두 준비된 뒤에만 바뀐다. 임시 컬렉션에 전부 넣어 보고, 끝까지 성공하면 이름을 바꿔 한 번에 갈아 끼운다.
 * 도중에 실패하면 임시 컬렉션만 지우므로 기존 데이터는 그대로다.
 */
import mongoose from "mongoose";
import _ from "lodash";
import { logger } from "../log/logger.js";
import { sentenceError } from "../messages/sentences.js";
import { academyModel, BACKUP_KINDS } from "./academyModels.js";

/** save()를 거쳐야 암호화되는 모델 */
const ENCRYPTED_MODELS = new Set(["archives", "enrollments"]);
const BATCH = 500;
const NAMESPACE_NOT_FOUND = 26;
const DUPLICATE_KEY = 11000;

const refuse = (kind, params) => sentenceError(kind, params, { status: 400 });
const isDuplicate = (err) => err?.code === DUPLICATE_KEY;
const isBadRow = (err) => ["ValidationError", "CastError", "StrictModeError"].includes(err?.name);

const nativeOf = (Model) => Model.db.db.collection(Model.collection.name);

/**
 * 원래 모델과 같은 이름·스키마로 다른 컬렉션을 가리키는 모델.
 * 암호화 서명에 모델 이름이 들어가므로 이름이 같아야 하고, 그래서 모델 목록이 따로인 연결 객체를 쓴다(소켓은 함께 쓴다).
 */
const stagingModelOf = (Model) => {
  const db = Model.db.useDb(Model.db.db.databaseName, { noListener: true });
  // 뒤늦게 도는 자동 생성이 이름을 바꾼 뒤에 임시 컬렉션을 다시 만들지 않게 한다
  Object.assign(db.config, { autoIndex: false, autoCreate: false });
  const name = `${Model.collection.name}_restore_${new mongoose.Types.ObjectId()}`;
  return db.model(Model.modelName, Model.schema, name);
};

/** 지금 컬렉션의 인덱스를 그대로 옮긴다. 컬렉션이 아직 없으면 스키마의 인덱스를 만든다. */
const copyIndexes = async (Model, Staging) => {
  const indexes = await nativeOf(Model)
    .indexes()
    .catch((err) => {
      if (err.code === NAMESPACE_NOT_FOUND) return null;
      throw err;
    });
  if (!indexes) return Staging.createIndexes();
  const extra = indexes.filter(({ name }) => name !== "_id_").map((index) => _.omit(index, ["v", "ns"]));
  if (extra.length > 0) await nativeOf(Staging).createIndexes(extra);
};

const throwRowError = (err, row) => {
  if (isDuplicate(err)) throw refuse("backupRowDuplicated");
  if (isBadRow(err)) {
    // 값은 개인정보일 수 있어 어느 칸인지만 남긴다
    logger.warn(`restoreBackup: row ${row} is invalid: ${Object.keys(err.errors ?? {}).join(", ") || err.name}`);
    throw refuse("backupRowInvalid", { n: row });
  }
  throw err;
};

/** 한 묶음을 넣는다. 모두 끝나기를 기다린 뒤에 실패를 알린다(늦은 저장이 지운 임시 컬렉션을 되살리지 않게). */
const insertBatch = async (Staging, rows, encrypted) => {
  const docs = rows.map(({ document }) => new Staging(document));
  const results = await Promise.allSettled(docs.map((doc) => (encrypted ? doc.save() : doc.validate())));
  const failed = results.findIndex(({ status }) => status === "rejected");
  if (failed >= 0) throwRowError(results[failed].reason, rows[failed].n);
  if (encrypted) return;
  await Staging.insertMany(docs).catch((err) => {
    if (isDuplicate(err)) throw refuse("backupRowDuplicated");
    throw err;
  });
};

/** 오류를 알릴 때 쓰는, 파일에서의 순서(1부터)를 붙인다. */
const numbered = (documents) => documents.map((document, index) => ({ n: index + 1, document }));

/** 종류를 알아볼 때 읽어 보는 문서 수 */
const KIND_SAMPLE = 100;

/**
 * 파일이 고른 종류의 백업인지. 스키마에 없는 칸이 더 적은 다른 종류가 있으면 그 종류의 파일로 본다.
 * mongoose는 모르는 칸을 말없이 버리므로, 보지 않으면 다른 종류의 파일이 빈 문서로 들어간다.
 */
export const looksLikeBackupOf = (title, academyId, documents) => {
  const keys = _.uniq(documents.slice(0, KIND_SAMPLE).flatMap((document) => Object.keys(document)));
  const unknownIn = (kind) => {
    const known = new Set(Object.keys(academyModel(kind, academyId).schema.paths).map((path) => path.split(".")[0]));
    return keys.filter((key) => !known.has(key)).length;
  };
  const own = unknownIn(title);
  return BACKUP_KINDS.every((kind) => unknownIn(kind) >= own);
};

/**
 * 사용자 복구에서 백업 파일이 정할 수 없는 것을 지금 데이터에서 가져온다.
 *  - 소유자(owner)는 모든 학원을 다루는 등급이다. 파일로는 새로 만들 수도, 있는 소유자를 고치거나 지울 수도 없다.
 *  - 비밀번호는 백업에 담기지 않는다(models/User.js의 select: false). 지금 있는 계정은 지금 비밀번호를 그대로 쓰고, 파일에 적힌 값은 버린다.
 *  - authVersion도 지금 값을 쓴다. 옛 값으로 돌리면 비밀번호를 바꿔 끊은 세션이 되살아난다.
 */
const planUsers = async (User, academyId, documents) => {
  const [owners, others] = _.partition(await nativeOf(User).find({}).toArray(), { auth: "owner" });
  const ownerIds = new Set(owners.map(({ _id }) => String(_id)));
  const rows = numbered(documents)
    .filter(({ document }) => !ownerIds.has(String(document._id)))
    .map(({ n, document }) => ({ n, document: { ..._.omit(document, "password"), academyId } }));

  const finish = async (Staging) => {
    const staged = nativeOf(Staging);
    // mongoose가 바꿔 읽은 뒤의 값으로 본다. 파일의 글자만 보면 다른 꼴로 적은 등급을 놓친다.
    if ((await staged.countDocuments({ auth: "owner" })) > 0) throw refuse("backupOwnerAccount");
    const updates = others.map(({ _id, password, authVersion = 0 }) => ({
      updateOne: { filter: { _id }, update: { $set: { authVersion, ...(password && { password }) } } },
    }));
    const known = updates.length > 0 ? (await staged.bulkWrite(updates, { ordered: false })).matchedCount : 0;
    if (owners.length > 0) await staged.insertMany(owners);
    return { withoutPassword: rows.length - known };
  };
  return { rows, finish };
};

const planOthers = (documents) => ({ rows: numbered(documents), finish: async () => ({ withoutPassword: 0 }) });

const fillStaging = async (Model, Staging, { rows, finish }, encrypted) => {
  await Staging.db.db.createCollection(Staging.collection.name);
  await copyIndexes(Model, Staging);
  for (let start = 0; start < rows.length; start += BATCH) {
    await insertBatch(Staging, rows.slice(start, start + BATCH), encrypted);
  }
  return finish(Staging).catch((err) => {
    throw isDuplicate(err) ? refuse("backupRowDuplicated") : err;
  });
};

/**
 * @param {string} title academyModel이 아는 이름
 * @param {string} academyId
 * @param {Object[]} documents
 * @returns {Promise<{ withoutPassword: number }>} 비밀번호 없이 되살아난 계정 수(지금은 없던 계정)
 * @throws 파일이 잘못되면 status 400과 문장이 실린 오류. 그때 기존 데이터는 그대로다.
 */
export const restoreModel = async (title, academyId, documents) => {
  const bad = documents.findIndex((row) => !_.isPlainObject(row));
  if (bad >= 0) throw refuse("backupRowInvalid", { n: bad + 1 });
  if (documents.length === 0) throw refuse("backupEmpty");
  if (!looksLikeBackupOf(title, academyId, documents)) throw refuse("backupOtherKind");

  const Model = academyModel(title, academyId);
  const plan = title === "users" ? await planUsers(Model, academyId, documents) : planOthers(documents);
  const Staging = stagingModelOf(Model);
  try {
    const result = await fillStaging(Model, Staging, plan, ENCRYPTED_MODELS.has(title));
    await nativeOf(Staging).rename(Model.collection.name, { dropTarget: true });
    return result;
  } catch (err) {
    await nativeOf(Staging)
      .drop()
      .catch((dropErr) => {
        if (dropErr.code !== NAMESPACE_NOT_FOUND) logger.warn(`restoreBackup: staging drop failed: ${dropErr.message}`);
      });
    throw err;
  }
};
