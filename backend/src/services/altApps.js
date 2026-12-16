/**
 * 웹앱 활동의 생성, 조회, 기록, 파일, 공개 링크, 삭제.
 */
import crypto from "crypto";
import { AltForm } from "../models/AltForm.js";
import { AltSheet } from "../models/AltSheet.js";
import { AltApp } from "../models/AltApp.js";
import { AltAppCollection } from "../models/AltAppCollection.js";
import { AltAppRecord } from "../models/AltAppRecord.js";
import { AltAppAsset } from "../models/AltAppAsset.js";
import { AltAppPublicLink } from "../models/AltAppPublicLink.js";
import { AltAppAudit } from "../models/AltAppAudit.js";
import { Board } from "../models/Board.js";
import { resolveAltBoardRole } from "./boards.js";
import { fileS3, fileBucket, signUrlForView } from "../_s3/fileBucket.js";
import {
  LIMITS,
  decideAction,
  isStaffRole,
  isWriteOpen,
  mongoCompare,
  sanitizeCollectionName,
  sanitizeFields,
  sanitizeFilters,
  sanitizeRecordData,
} from "./altAppPolicy.js";
import { validateHtml, validateManifest } from "./altAppPackage.js";
import {
  parseVisitorKey,
  publicSubjectFromHash,
  splitPublicToken,
} from "./altAppToken.js";
import { getAppTemplate } from "./altAppTemplates.js";
import { isSchoolManager } from "../utils/schoolManager.js";

const STARTER_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>웹앱</title>
<style>
  body { font-family: sans-serif; margin: 24px; color: #1f2933; }
  button { padding: 8px 12px; }
</style>
</head>
<body>
  <p>이 화면에 웹앱을 만들 수 있습니다.</p>
</body>
</html>`;

function fail(status, message, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code || "ERROR";
  return error;
}

export function mapData(value) {
  if (value instanceof Map) return Object.fromEntries(value.entries());
  if (value && typeof value === "object") return { ...value };
  return {};
}

export function presentRecord(record) {
  return {
    _id: String(record._id),
    collection: record.collectionName,
    owner: record.owner ? String(record.owner) : null,
    ownerKey: record.ownerKey || "",
    data: mapData(record.data),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

async function audit(academyId, { app, form, action, actorId, ip, meta }) {
  try {
    await AltAppAudit(academyId).create({
      app,
      form,
      action,
      actorId: actorId || "",
      ip: ip || "",
      meta,
    });
  } catch {
    // 감사 기록 실패가 앱 작업을 막지 않는다.
  }
}

export async function loadBoardRole(academyId, board, user) {
  return resolveAltBoardRole(board, user, null);
}

export async function loadAppContext(academyId, formId, user) {
  const form = await AltForm(academyId).findOne({ _id: formId, isActive: true });
  if (!form || form.kind !== "app") throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  const board = await Board(academyId).findById(form.board);
  if (!board || board.isActive === false) throw fail(404, "보드를 찾을 수 없습니다.", "NOT_FOUND");
  const app = await AltApp(academyId).findOne({ form: form._id, isActive: true });
  if (!app) throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  const role = user ? await loadBoardRole(academyId, board, user) : null;
  const isStaff = isStaffRole(role)
    || !!(user && isSchoolManager(user, board.school || board.schoolId))
    || !!(user && form.creator && String(form.creator) === String(user._id));
  if (user && !role && !isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  if (form.isDraft && user && String(form.creator) !== String(user._id) && role !== "admin") {
    throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  }
  return { form, board, app, role, isStaff };
}

/**
 * 앱 설계(HTML·정책·컬렉션·파일 목록·공개 링크·내보내기)를 다루는 권한.
 * 보드 관리자·작성자, 학교 관리자, 앱을 만든 사람만 해당한다. 응답자는 기록 정책(decideAction)으로만 움직인다.
 * 설계를 바꾸는 길은 모두 이 함수를 거친다. 길마다 따로 확인하면 하나를 빠뜨리기 쉽다.
 */
export function assertAppManager(context) {
  if (!context?.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  return context;
}

export async function loadManagedAppContext(academyId, formId, user) {
  return assertAppManager(await loadAppContext(academyId, formId, user));
}

export async function createAppActivity(academyId, user, input) {
  const board = await Board(academyId).findById(input.board);
  if (!board || board.isActive === false) throw fail(404, "보드를 찾을 수 없습니다.", "NOT_FOUND");
  const role = await loadBoardRole(academyId, board, user);
  const manager = isSchoolManager(user, board.school || board.schoolId);
  if (!isStaffRole(role) && !manager) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const template = input.template ? getAppTemplate(input.template) : null;
  if (input.template && !template) throw fail(400, "예제를 찾을 수 없습니다.", "VALIDATION");
  const policyTemplate = template?.policyTemplate || input.policyTemplate || "submission";
  if (!["submission", "shared", "dashboard"].includes(policyTemplate)) {
    throw fail(400, "정책 템플릿이 올바르지 않습니다.", "VALIDATION");
  }
  const form = await AltForm(academyId).create({
    kind: "app",
    board: board._id,
    school: board.school,
    creator: user._id,
    creatorId: user.userId,
    creatorName: user.userName,
    title: String(input.title || template?.title || "웹앱").slice(0, 120),
    description: String(input.description || template?.description || "").slice(0, 2000),
    fields: [],
    settings: {
      allowResubmit: false,
      openAt: input.openAt || undefined,
      closeAt: input.closeAt || undefined,
    },
    isDraft: true,
  });
  const sheet = await AltSheet(academyId).create({
    form: form._id,
    board: board._id,
    school: board.school,
    name: form.title,
  });
  form.sheet = sheet._id;
  await form.save();
  const app = await AltApp(academyId).create({
    form: form._id,
    board: board._id,
    school: board.school,
    html: input.html ? validateHtml(input.html) : template?.html || STARTER_HTML,
    policyTemplate,
    status: "open",
  });
  if (template) {
    for (const collection of template.collections) {
      await AltAppCollection(academyId).create({
        app: app._id,
        form: form._id,
        name: collection.name,
        label: collection.label,
        fields: collection.fields,
      });
    }
  }
  return { form, app };
}

export async function applyAppTemplate(academyId, formId, user, templateId) {
  const template = getAppTemplate(templateId);
  if (!template) throw fail(400, "예제를 찾을 수 없습니다.", "VALIDATION");
  await updateAppDefinition(academyId, formId, user, {
    title: template.title,
    description: template.description,
    policyTemplate: template.policyTemplate,
    html: template.html,
    status: "open",
  });
  for (const collection of template.collections) {
    await saveCollection(academyId, formId, user, collection);
  }
  return getAppBundle(academyId, formId, user);
}

export async function getAppBundle(academyId, formId, user) {
  const context = await loadAppContext(academyId, formId, user);
  const collections = await AltAppCollection(academyId)
    .find({ app: context.app._id, isActive: true })
    .sort({ createdAt: 1 })
    .lean();
  const links = context.isStaff
    ? await AltAppPublicLink(academyId)
        .find({ app: context.app._id })
        .sort({ createdAt: -1 })
        .lean()
    : [];
  const assetCount = await AltAppAsset(academyId).countDocuments({
    app: context.app._id,
    isActive: true,
  });
  return { ...context, collections, links, assetCount };
}

export async function updateAppDefinition(academyId, formId, user, input) {
  const context = await loadManagedAppContext(academyId, formId, user);
  if (input.title != null) context.form.title = String(input.title).slice(0, 120);
  if (input.description != null) context.form.description = String(input.description).slice(0, 2000);
  if (input.openAt !== undefined) context.form.settings.openAt = input.openAt || undefined;
  if (input.closeAt !== undefined) context.form.settings.closeAt = input.closeAt || undefined;
  if (input.memberVisible != null) context.form.isDraft = !input.memberVisible;
  if (input.html != null) {
    context.app.html = validateHtml(input.html);
    context.app.htmlRevision += 1;
  }
  if (input.policyTemplate) {
    if (!["submission", "shared", "dashboard"].includes(input.policyTemplate)) {
      throw fail(400, "정책 템플릿이 올바르지 않습니다.", "VALIDATION");
    }
    context.app.policyTemplate = input.policyTemplate;
  }
  if (input.status) {
    if (!["draft", "open", "closed"].includes(input.status)) {
      throw fail(400, "상태가 올바르지 않습니다.", "VALIDATION");
    }
    context.app.status = input.status;
  }
  context.form.markModified("settings");
  await context.form.save();
  await context.app.save();
  return context;
}

export async function saveCollection(academyId, formId, user, input) {
  const context = await loadManagedAppContext(academyId, formId, user);
  const name = sanitizeCollectionName(input.name);
  const fields = sanitizeFields(input.fields);
  const count = await AltAppCollection(academyId).countDocuments({
    app: context.app._id,
    isActive: true,
    name: { $ne: name },
  });
  if (count >= LIMITS.collections) throw fail(400, "컬렉션이 너무 많습니다.", "VALIDATION");
  const collection = await AltAppCollection(academyId).findOneAndUpdate(
    { app: context.app._id, name },
    {
      $set: {
        form: context.form._id,
        label: String(input.label || name).slice(0, 80),
        fields,
        isActive: true,
      },
      $setOnInsert: { app: context.app._id, name },
    },
    { upsert: true, new: true }
  );
  return collection;
}

export async function removeCollection(academyId, formId, user, name) {
  const context = await loadManagedAppContext(academyId, formId, user);
  const collection = await AltAppCollection(academyId).findOne({
    app: context.app._id,
    name: sanitizeCollectionName(name),
    isActive: true,
  });
  if (!collection) throw fail(404, "컬렉션을 찾을 수 없습니다.", "NOT_FOUND");
  collection.isActive = false;
  await collection.save();
  await AltAppRecord(academyId).updateMany(
    { collectionId: collection._id, isActive: true },
    { isActive: false }
  );
  return collection;
}

async function collectionOrThrow(academyId, appId, name) {
  const collection = await AltAppCollection(academyId).findOne({
    app: appId,
    name: sanitizeCollectionName(name),
    isActive: true,
  });
  if (!collection) throw fail(404, "컬렉션을 찾을 수 없습니다.", "NOT_FOUND");
  return collection;
}

function owns(record, principal) {
  if (!record) return false;
  if (principal.user && record.owner && String(record.owner) === String(principal.user._id)) return true;
  if (principal.publicSubject && record.ownerKey === principal.publicSubject) return true;
  return false;
}

export async function queryRecords(academyId, formId, principal, query) {
  const context = principal.context || (await loadAppContext(academyId, formId, principal.user));
  const collection = await collectionOrThrow(academyId, context.app._id, query.collection);
  const decision = decideAction({
    template: context.app.policyTemplate,
    role: context.role,
    linkMode: principal.linkMode,
    action: "select",
    writeOpen: true,
    isStaff: context.isStaff,
  });
  if (!decision) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const filters = sanitizeFilters(collection.fields, query.filters);
  const mongo = { app: context.app._id, collectionId: collection._id, isActive: true };
  if (decision === "own") {
    if (principal.user) mongo.owner = principal.user._id;
    else mongo.ownerKey = principal.publicSubject || "__none__";
  }
  for (const filter of filters) {
    mongo[`data.${filter.field}`] = mongoCompare(filter.op, filter.value);
  }
  const limit = Math.min(LIMITS.pageSize, Math.max(1, Number(query.limit) || 50));
  const skip = Math.min(LIMITS.maxSkip, Math.max(0, Number(query.skip) || 0));
  const sortKey = query.sort || "createdAt";
  const sortField = sortKey === "createdAt" ? "createdAt" : `data.${sortKey}`;
  const allowedSort = sortKey === "createdAt" || collection.fields.some((field) => field.key === sortKey);
  if (!allowedSort) throw fail(400, "정렬 필드가 올바르지 않습니다.", "VALIDATION");
  const records = await AltAppRecord(academyId)
    .find(mongo)
    .sort({ [sortField]: query.descending === false || query.descending === "false" ? 1 : -1 })
    .skip(skip)
    .limit(limit);
  return { records: records.map(presentRecord), collection };
}

export async function createRecord(academyId, formId, principal, input) {
  const context = principal.context || (await loadAppContext(academyId, formId, principal.user));
  const collection = await collectionOrThrow(academyId, context.app._id, input.collection);
  const decision = decideAction({
    template: context.app.policyTemplate,
    role: context.role,
    linkMode: principal.linkMode,
    action: "insert",
    writeOpen: isWriteOpen(context.form, context.app),
    isStaff: context.isStaff,
  });
  if (!decision) throw fail(403, "지금은 기록을 추가할 수 없습니다.", "FORBIDDEN");
  const count = await AltAppRecord(academyId).countDocuments({ app: context.app._id, isActive: true });
  if (count >= LIMITS.recordsPerApp) throw fail(400, "기록 한도에 도달했습니다.", "VALIDATION");
  const data = sanitizeRecordData(collection.fields, input.data);
  await assertFileFields(academyId, context.app._id, collection.fields, data);
  const record = await AltAppRecord(academyId).create({
    app: context.app._id,
    form: context.form._id,
    board: context.board._id,
    collectionId: collection._id,
    collectionName: collection.name,
    owner: principal.user?._id || null,
    ownerKey: principal.user ? String(principal.user._id) : principal.publicSubject || "",
    data,
  });
  return presentRecord(record);
}

export async function updateRecord(academyId, formId, principal, recordId, input) {
  const context = principal.context || (await loadAppContext(academyId, formId, principal.user));
  const record = await AltAppRecord(academyId).findOne({
    _id: recordId,
    form: context.form._id,
    isActive: true,
  });
  if (!record) throw fail(404, "기록을 찾을 수 없습니다.", "NOT_FOUND");
  const decision = decideAction({
    template: context.app.policyTemplate,
    role: context.role,
    linkMode: principal.linkMode,
    action: "update",
    writeOpen: isWriteOpen(context.form, context.app),
    isStaff: context.isStaff,
  });
  if (!decision || (decision === "own" && !owns(record, principal))) {
    throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  }
  const collection = await AltAppCollection(academyId).findById(record.collectionId);
  const patch = sanitizeRecordData(collection?.fields || [], input.data, { partial: true });
  await assertFileFields(academyId, context.app._id, collection?.fields || [], patch);
  const next = { ...mapData(record.data), ...patch };
  record.data = next;
  record.markModified("data");
  await record.save();
  return presentRecord(record);
}

export async function removeRecord(academyId, formId, principal, recordId) {
  const context = principal.context || (await loadAppContext(academyId, formId, principal.user));
  const record = await AltAppRecord(academyId).findOne({
    _id: recordId,
    form: context.form._id,
    isActive: true,
  });
  if (!record) throw fail(404, "기록을 찾을 수 없습니다.", "NOT_FOUND");
  const decision = decideAction({
    template: context.app.policyTemplate,
    role: context.role,
    linkMode: principal.linkMode,
    action: "delete",
    writeOpen: isWriteOpen(context.form, context.app),
    isStaff: context.isStaff,
  });
  if (!decision || (decision === "own" && !owns(record, principal))) {
    throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  }
  record.isActive = false;
  await record.save();
  return presentRecord(record);
}

async function assertFileFields(academyId, appId, fields, data) {
  const fileKeys = (fields || []).filter((field) => field.type === "file").map((field) => field.key);
  for (const key of fileKeys) {
    if (!(key in data) || !data[key]) continue;
    const asset = await AltAppAsset(academyId).findOne({
      _id: data[key],
      app: appId,
      isActive: true,
    });
    if (!asset) throw fail(400, "파일을 찾을 수 없습니다.", "VALIDATION");
  }
}

export async function listAssets(academyId, formId, user) {
  const context = await loadManagedAppContext(academyId, formId, user);
  return AltAppAsset(academyId)
    .find({ app: context.app._id, isActive: true })
    .sort({ createdAt: -1 })
    .limit(LIMITS.assetsPerApp)
    .lean();
}

export async function saveAsset(academyId, formId, principal, file, meta = {}) {
  const context = principal.context || (await loadAppContext(academyId, formId, principal.user));
  const purpose = meta.purpose === "asset" ? "asset" : "upload";
  if (purpose === "asset") assertAppManager(context);
  if (purpose === "upload") {
    const decision = decideAction({
      template: context.app.policyTemplate,
      role: context.role,
      linkMode: principal.linkMode,
      action: "insert",
      writeOpen: isWriteOpen(context.form, context.app),
      isStaff: context.isStaff,
    });
    if (!decision && !context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  }
  const count = await AltAppAsset(academyId).countDocuments({ app: context.app._id, isActive: true });
  if (count >= LIMITS.assetsPerApp) throw fail(400, "파일 한도에 도달했습니다.", "VALIDATION");
  const asset = await AltAppAsset(academyId).create({
    app: context.app._id,
    form: context.form._id,
    board: context.board._id,
    purpose,
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    key: file.key,
    uploader: principal.user?._id || null,
    publicSubject: principal.publicSubject || "",
    record: meta.recordId || null,
    fieldKey: meta.fieldKey || "",
  });
  return asset;
}

export async function signedAssetUrl(academyId, formId, principal, assetId) {
  const context = principal.context || (await loadAppContext(academyId, formId, principal.user));
  const asset = await AltAppAsset(academyId).findOne({
    _id: assetId,
    app: context.app._id,
    isActive: true,
  });
  if (!asset) throw fail(404, "파일을 찾을 수 없습니다.", "NOT_FOUND");
  const expectedPrefix = `${academyId}/apps/${context.form._id}/`;
  if (!String(asset.key).startsWith(expectedPrefix) || String(asset.key).includes("..")) {
    throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  }
  let allowed = context.isStaff || asset.purpose === "asset";
  if (!allowed && principal.publicSubject && asset.publicSubject === principal.publicSubject) allowed = true;
  if (!allowed && asset.uploader && principal.user && String(asset.uploader) === String(principal.user._id)) {
    allowed = true;
  }
  if (!allowed && asset.record) {
    const record = await AltAppRecord(academyId).findOne({ _id: asset.record, isActive: true });
    const select = decideAction({
      template: context.app.policyTemplate,
      role: context.role,
      linkMode: principal.linkMode,
      action: "select",
      writeOpen: true,
      isStaff: context.isStaff,
    });
    if (select === true || (select === "own" && owns(record, principal))) allowed = true;
  }
  if (!allowed) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const preSignedUrl = signUrlForView(asset.key, 300);
  return {
    asset,
    preSignedUrl,
    expiryDate: new Date(Date.now() + 300 * 1000).toISOString(),
  };
}

/**
 * 관리자가 아닌 사람은 자기가 올린 응답 파일만, 그 응답을 고칠 수 있을 때만 지운다.
 * 앱 자료(purpose: asset)는 관리자만 다룬다. 마감 뒤에는 제출한 파일을 지울 수 없다.
 */
async function assertCanRemoveOwnUpload(academyId, context, user, asset) {
  const ownUpload = asset.uploader && String(asset.uploader) === String(user._id);
  if (!ownUpload || asset.purpose === "asset") throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const decision = decideAction({
    template: context.app.policyTemplate,
    role: context.role,
    linkMode: null,
    action: asset.record ? "update" : "insert",
    writeOpen: isWriteOpen(context.form, context.app),
    isStaff: false,
  });
  if (!decision) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  if (decision === "own" && asset.record) {
    const record = await AltAppRecord(academyId).findOne({ _id: asset.record, isActive: true });
    if (record && !owns(record, { user })) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  }
}

export async function removeAsset(academyId, formId, user, assetId) {
  const context = await loadAppContext(academyId, formId, user);
  const asset = await AltAppAsset(academyId).findOne({
    _id: assetId,
    app: context.app._id,
    isActive: true,
  });
  if (!asset) throw fail(404, "파일을 찾을 수 없습니다.", "NOT_FOUND");
  if (!context.isStaff) await assertCanRemoveOwnUpload(academyId, context, user, asset);
  asset.isActive = false;
  await asset.save();
  return asset;
}

export async function issuePublicLink(academyId, formId, user, input, ip) {
  const context = await loadManagedAppContext(academyId, formId, user);
  const mode = input.mode === "read" ? "read" : "submit";
  context.form.isDraft = false;
  if (context.app.status === "draft") context.app.status = "open";
  await context.form.save();
  await context.app.save();
  const secret = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(secret).digest("hex");
  const link = await AltAppPublicLink(academyId).create({
    app: context.app._id,
    form: context.form._id,
    tokenHash,
    mode,
    expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    createdBy: user._id,
  });
  await audit(academyId, {
    app: context.app._id,
    form: context.form._id,
    action: "public-link.create",
    actorId: String(user._id),
    ip,
    meta: { mode },
  });
  return { link, token: `${academyId}.${secret}` };
}

export async function revokePublicLink(academyId, formId, user, linkId, ip) {
  const context = await loadManagedAppContext(academyId, formId, user);
  const link = await AltAppPublicLink(academyId).findOne({ _id: linkId, app: context.app._id });
  if (!link) throw fail(404, "링크를 찾을 수 없습니다.", "NOT_FOUND");
  link.revokedAt = new Date();
  await link.save();
  const openRead = await AltAppPublicLink(academyId).countDocuments({
    app: context.app._id,
    mode: "read",
    revokedAt: null,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  });
  await audit(academyId, {
    app: context.app._id,
    form: context.form._id,
    action: "public-link.revoke",
    actorId: String(user._id),
    ip,
  });
  return { link, closePublic: openRead === 0, appId: String(context.app._id) };
}

/**
 * @param {string} token
 * @param {{ visitorKey?: string, requireVisitor?: boolean }} [options]
 */
export async function resolvePublicLink(token, options = {}) {
  const parts = splitPublicToken(token);
  if (!parts) throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  const link = await AltAppPublicLink(parts.academyId).findOne({ tokenHash: parts.tokenHash });
  if (!link || link.revokedAt) throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  if (link.expiresAt && new Date(link.expiresAt).getTime() < Date.now()) {
    throw fail(403, "링크가 만료되었습니다.", "FORBIDDEN");
  }
  const stored = Buffer.from(link.tokenHash, "hex");
  const given = Buffer.from(parts.tokenHash, "hex");
  if (stored.length !== given.length || !crypto.timingSafeEqual(stored, given)) {
    throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  }
  const form = await AltForm(parts.academyId).findOne({ _id: link.form, isActive: true, kind: "app" });
  if (form?.isDraft) throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  const app = await AltApp(parts.academyId).findOne({ _id: link.app, isActive: true });
  const board = form ? await Board(parts.academyId).findById(form.board) : null;
  if (!form || !app || !board) throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  const collections = await AltAppCollection(parts.academyId)
    .find({ app: app._id, isActive: true })
    .lean();
  const visitor = parseVisitorKey(options.visitorKey);
  if (options.requireVisitor && !visitor) {
    throw fail(400, "방문자 식별자가 필요합니다.", "VALIDATION");
  }
  return {
    academyId: parts.academyId,
    link,
    form,
    app,
    board,
    collections,
    publicSubject: publicSubjectFromHash(parts.tokenHash, visitor || undefined),
    linkMode: link.mode,
    isStaff: false,
    role: null,
  };
}

export async function applyPackage(academyId, formId, user, manifest, html) {
  const context = await updateAppDefinition(academyId, formId, user, {
    title: manifest.title,
    description: manifest.description,
    policyTemplate: manifest.policyTemplate,
    html,
  });
  for (const collection of manifest.collections) {
    await saveCollection(academyId, formId, user, collection);
  }
  return context;
}

export async function exportPackage(academyId, formId, user) {
  const bundle = assertAppManager(await getAppBundle(academyId, formId, user));
  const manifest = validateManifest({
    sdkVersion: "1",
    title: bundle.form.title,
    description: bundle.form.description,
    policyTemplate: bundle.app.policyTemplate,
    collections: bundle.collections.map((collection) => ({
      name: collection.name,
      label: collection.label,
      fields: collection.fields,
    })),
    assets: [],
  });
  return { manifest, html: bundle.app.html || "" };
}

export async function purgeAppByForm(academyId, formId) {
  const app = await AltApp(academyId).findOne({ form: formId });
  if (!app) return;
  app.isActive = false;
  app.status = "closed";
  await app.save();
  await AltAppCollection(academyId).updateMany({ app: app._id }, { isActive: false });
  await AltAppRecord(academyId).updateMany({ app: app._id }, { isActive: false });
  const assets = await AltAppAsset(academyId).find({ app: app._id, isActive: true });
  await AltAppAsset(academyId).updateMany({ app: app._id }, { isActive: false });
  await AltAppPublicLink(academyId).updateMany(
    { app: app._id, revokedAt: null },
    { revokedAt: new Date() }
  );
  if (assets.length && fileBucket) {
    const objects = assets.slice(0, 200).map((asset) => ({ Key: asset.key }));
    await new Promise((resolve) => {
      fileS3.deleteObjects({ Bucket: fileBucket, Delete: { Objects: objects } }, () => resolve());
    });
  }
  const { dropAppSubscribers } = await import("./altAppRealtime.js");
  await dropAppSubscribers(academyId, String(app._id));
}

export { audit, STARTER_HTML };
