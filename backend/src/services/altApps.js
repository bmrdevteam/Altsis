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
import { AltAppVersion } from "../models/AltAppVersion.js";
import { Board } from "../models/Board.js";
import { Academy } from "../models/index.js";
import { resolveAltBoardRole } from "./boards.js";
import { canManageForm } from "./altForms.js";
import { fileS3, fileBucket, signUrlForView } from "../_s3/fileBucket.js";
import {
  LIMITS,
  decideAction,
  isStaffRole,
  isWriteOpen,
  mongoCompare,
  policyFromShare,
  sanitizeCollectionName,
  sanitizeFields,
  sanitizeFilters,
  sanitizeRecordData,
  shareFromPolicy,
} from "./altAppPolicy.js";
import { capabilitiesFromHtml, isPlaceholderHtml } from "./altAppCanned.js";
import { assertAppDeclared } from "./altAppCapabilities.js";
import { assertAppHtml, toStoredCheck } from "./altAppCheck.js";
import {
  confirmPlanState,
  derivePlanFromApp,
  normalizeUnderstanding,
  presentPlan,
  renderPlanSpec,
} from "./altAppPlan.js";
import { answerAppQuestion, buildAskContext, runAppStudioTurn } from "./altAppStudio.js";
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
<title>새 앱</title>
<style>
  body { font-family: sans-serif; margin: 24px; color: #1f2933; }
</style>
</head>
<body>
  <h1>앱을 만들고 있어요</h1>
  <p>왼쪽에서 어떤 앱인지 말해 주세요.</p>
</body>
</html>`;

function fail(status, message, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code || "ERROR";
  return error;
}

async function activeCollections(academyId, appId) {
  return AltAppCollection(academyId)
    .find({ app: appId, isActive: true })
    .select("name label fields")
    .lean();
}

function storeReview(app, reviewed) {
  app.html = reviewed.html;
  app.needsMembers = !!reviewed.needsMembers;
  app.needsAi = !!reviewed.needsAi;
  app.check = toStoredCheck(reviewed);
  app.markModified("check");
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
    createdByName: record.createdByName || "",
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

export async function createAppActivity(academyId, user, input) {
  const board = await Board(academyId).findById(input.board);
  if (!board || board.isActive === false) throw fail(404, "보드를 찾을 수 없습니다.", "NOT_FOUND");
  const manager = isSchoolManager(user, board.school || board.schoolId);
  if (!canManageForm(board, user) && !manager) {
    throw fail(403, "앱을 만들 권한이 없습니다.", "FORBIDDEN");
  }
  const template = input.template ? getAppTemplate(input.template) : null;
  if (input.template && !template) throw fail(400, "예제를 찾을 수 없습니다.", "VALIDATION");
  const policyTemplate = template?.policyTemplate || input.policyTemplate || "submission";
  if (!["submission", "shared", "dashboard"].includes(policyTemplate)) {
    throw fail(400, "정책 템플릿이 올바르지 않습니다.", "VALIDATION");
  }
  const rawHtml = input.html || template?.html || "";
  let html = rawHtml || STARTER_HTML;
  let initialReview = null;
  if (rawHtml) {
    initialReview = assertAppHtml(rawHtml, {
      collections: template?.collections || [],
      action: "저장",
    });
    html = initialReview.html;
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
    html,
    check: initialReview ? toStoredCheck(initialReview) : undefined,
    needsMembers: !!initialReview?.needsMembers,
    needsAi: !!initialReview?.needsAi,
    policyTemplate,
    status: input.html || template ? "open" : "draft",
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
  await ensureRunnerIdentity(academyId, app);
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
  }, { collections: template.collections });
  for (const collection of template.collections) {
    await saveCollection(academyId, formId, user, collection);
  }
  return getAppBundle(academyId, formId, user);
}

const RUNNER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomRunnerCode(length) {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let index = 0; index < length; index += 1) {
    out += RUNNER_ALPHABET[bytes[index] % RUNNER_ALPHABET.length];
  }
  return out;
}

export async function ensureRunnerIdentity(academyId, app) {
  if (app.runnerToken && app.shortCode) return app;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (!app.runnerToken) app.runnerToken = randomRunnerCode(12);
    if (!app.shortCode) app.shortCode = randomRunnerCode(6);
    try {
      await app.save();
      return app;
    } catch (error) {
      if (error?.code !== 11000) throw error;
      app.runnerToken = "";
      app.shortCode = "";
    }
  }
  throw fail(500, "앱 주소를 만들지 못했습니다.", "ERROR");
}

export async function getAppBundle(academyId, formId, user) {
  const context = await loadAppContext(academyId, formId, user);
  await ensureRunnerIdentity(academyId, context.app);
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

export async function updateAppDefinition(academyId, formId, user, input, options = {}) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff && String(context.form.creator) !== String(user._id)) {
    throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  }
  if (input.title != null) context.form.title = String(input.title).slice(0, 120);
  if (input.description != null) context.form.description = String(input.description).slice(0, 2000);
  if (input.openAt !== undefined) context.form.settings.openAt = input.openAt || undefined;
  if (input.closeAt !== undefined) context.form.settings.closeAt = input.closeAt || undefined;
  if (input.memberVisible != null) context.form.isDraft = !input.memberVisible;
  if (input.html != null) {
    const collections = options.collections || await activeCollections(academyId, context.app._id);
    const reviewed = assertAppHtml(input.html, { collections, action: "저장" });
    storeReview(context.app, reviewed);
    context.app.htmlRevision += 1;
  }
  if (input.whoCanSubmit || input.whoCanSee) {
    const current = shareFromPolicy(context.app.policyTemplate);
    context.app.policyTemplate = policyFromShare({
      whoCanSubmit: input.whoCanSubmit || current.whoCanSubmit,
      whoCanSee: input.whoCanSee || current.whoCanSee,
    });
  }
  if (input.receiving === "paused" || input.receiving === "open") {
    context.app.status = input.receiving === "paused" ? "closed" : "open";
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
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const name = sanitizeCollectionName(input.name);
  const fields = sanitizeFields(input.fields);
  const count = await AltAppCollection(academyId).countDocuments({
    app: context.app._id,
    isActive: true,
    name: { $ne: name },
  });
  if (count >= LIMITS.collections) throw fail(400, "기록 종류가 너무 많습니다.", "VALIDATION");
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
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const collection = await AltAppCollection(academyId).findOne({
    app: context.app._id,
    name: sanitizeCollectionName(name),
    isActive: true,
  });
  if (!collection) throw fail(404, "기록 칸을 찾을 수 없습니다.", "NOT_FOUND");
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
  if (!collection) throw fail(404, "기록 칸을 찾을 수 없습니다.", "NOT_FOUND");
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
    createdByName: principal.user?.userName || (principal.publicSubject ? "손님" : ""),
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
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  return AltAppAsset(academyId)
    .find({ app: context.app._id, isActive: true })
    .sort({ createdAt: -1 })
    .limit(LIMITS.assetsPerApp)
    .lean();
}

export async function saveAsset(academyId, formId, principal, file, meta = {}) {
  const context = principal.context || (await loadAppContext(academyId, formId, principal.user));
  const purpose = meta.purpose === "asset" ? "asset" : "upload";
  if (purpose === "asset" && !context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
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

export async function removeAsset(academyId, formId, user, assetId) {
  const context = await loadAppContext(academyId, formId, user);
  const asset = await AltAppAsset(academyId).findOne({
    _id: assetId,
    app: context.app._id,
    isActive: true,
  });
  if (!asset) throw fail(404, "파일을 찾을 수 없습니다.", "NOT_FOUND");
  const ownUpload = asset.uploader && String(asset.uploader) === String(user._id);
  if (!context.isStaff && !ownUpload) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  asset.isActive = false;
  await asset.save();
  return asset;
}

export async function issuePublicLink(academyId, formId, user, input, ip) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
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
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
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
  }, { collections: manifest.collections || [] });
  for (const collection of manifest.collections) {
    await saveCollection(academyId, formId, user, collection);
  }
  return context;
}

export async function exportPackage(academyId, formId, user) {
  const bundle = await getAppBundle(academyId, formId, user);
  if (!bundle.isStaff && String(bundle.form.creator) !== String(user._id)) {
    throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  }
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

export function studentVisibleHtml(app, form) {
  if (app?.publishedHtml) return app.publishedHtml;
  if (form && form.isDraft === false && app?.status === "open" && app?.html) return app.html;
  return "";
}

export function presentApp(app, form, isStaff) {
  const plain = typeof app?.toObject === "function" ? app.toObject() : { ...(app || {}) };
  const published = studentVisibleHtml(plain, form);
  plain.share = shareFromPolicy(plain.policyTemplate);
  plain.hasPublished = !!published;
  plain.hasUnpublishedChanges = !!isStaff && String(plain.html || "") !== String(published || "");
  plain.unpublishedEdits = isStaff ? Number(plain.unpublishedEdits || 0) : 0;
  plain.runnerToken = plain.runnerToken || "";
  plain.shortCode = plain.shortCode || "";
  plain.suggestions = Array.isArray(plain.suggestions) ? plain.suggestions : [];
  plain.plan = presentPlan(plain.plan);
  plain.chat = (plain.chat || []).map((line) => ({
    role: line.role,
    text: line.text,
    at: line.at,
    revision: line.revision || undefined,
  }));
  plain.savedRevisions = (plain.revisions || []).map((item) => item.revision).filter(Boolean);
  delete plain.revisions;
  if (!isStaff) {
    plain.html = published;
    plain.publishedHtml = published;
    plain.chat = [];
    delete plain.check;
    delete plain.plan;
  }
  return plain;
}

async function syncDataNeeds(academyId, context, dataNeeds, user) {
  const names = new Set();
  for (const need of dataNeeds || []) {
    if (!need?.name) continue;
    names.add(need.name);
    await saveCollection(academyId, context.form._id, user, {
      name: need.name,
      label: need.label,
      fields: need.fields,
    });
  }
  if (!names.size) return;
  const existing = await AltAppCollection(academyId).find({ app: context.app._id, isActive: true });
  for (const collection of existing) {
    if (names.has(collection.name)) continue;
    const used = await AltAppRecord(academyId).countDocuments({
      collectionId: collection._id,
      isActive: true,
    });
    if (used > 0) continue;
    collection.isActive = false;
    await collection.save();
  }
}

function appendChat(app, userText, assistantText, revision) {
  const chat = Array.isArray(app.chat) ? app.chat.map((line) => ({
    role: line.role,
    text: line.text,
    at: line.at,
    revision: line.revision,
  })) : [];
  const at = new Date();
  if (userText) chat.push({ role: "user", text: String(userText).slice(0, 2000), at });
  if (assistantText) {
    chat.push({
      role: "assistant",
      text: String(assistantText).slice(0, 2000),
      at,
      ...(revision ? { revision } : {}),
    });
  }
  app.chat = chat.slice(-40);
  app.markModified("chat");
}

function writePlan(app, plan) {
  const current = app.plan || {};
  app.plan = {
    status: plan.status || "none",
    revision: Number(plan.revision || 0),
    confirmed: plan.confirmed || null,
    proposals: Array.isArray(plan.proposals) ? plan.proposals : [],
    versions: Array.isArray(plan.versions) ? plan.versions : [],
    understanding: plan.understanding !== undefined ? plan.understanding : (current.understanding || null),
    askedCount: plan.askedCount != null ? plan.askedCount : Number(current.askedCount || 0),
    interview: plan.interview !== undefined ? plan.interview : (current.interview || null),
  };
  app.markModified("plan");
}

function interviewFromResult(result) {
  if (!result) return undefined;
  if (result.interview) return result.interview;
  if (!result.message && !result.question && !result.readyToBuild) return undefined;
  return {
    message: result.message || result.reply || "",
    question: result.question || null,
    options: Array.isArray(result.options) ? result.options : [],
    multi: !!result.multi,
    readyToBuild: !!result.readyToBuild,
  };
}

export async function recordPlanTurn(academyId, formId, user, { message, result }) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const current = context.app.plan || {};
  const proposal = result?.proposal;
  const proposals = proposal ? [proposal] : (result?.proposals || []);
  writePlan(context.app, {
    status: current.status === "confirmed"
      ? "confirmed"
      : (proposals.length ? "proposed" : "planning"),
    revision: current.revision || 0,
    confirmed: current.confirmed || null,
    proposals,
    versions: current.versions || [],
    understanding: result?.understanding !== undefined ? result.understanding : current.understanding,
    askedCount: result?.askedCount != null ? result.askedCount : current.askedCount,
    interview: interviewFromResult(result),
  });
  const opener = !message || message === "시작";
  appendChat(context.app, opener ? "" : message, result?.message || result?.reply || "");
  await context.app.save();
  return getAppBundle(academyId, formId, user);
}

export async function savePlanUnderstanding(academyId, formId, user, raw) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const current = context.app.plan || {};
  writePlan(context.app, {
    status: current.status === "confirmed" ? "confirmed" : "planning",
    revision: current.revision || 0,
    confirmed: current.confirmed || null,
    proposals: current.proposals || [],
    versions: current.versions || [],
    understanding: normalizeUnderstanding(raw),
    askedCount: current.askedCount || 0,
    interview: current.interview || null,
  });
  await context.app.save();
  return getAppBundle(academyId, formId, user);
}

export async function confirmAppPlan(academyId, formId, user, rawPlan, { rebuild = false, academy, model = "" } = {}) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const next = confirmPlanState(context.app.plan, rawPlan);
  writePlan(context.app, next);
  await context.app.save();
  const placeholder = isPlaceholderHtml(context.app.html);
  if (!placeholder && !rebuild) {
    appendChat(context.app, "이 계획 저장", "계획을 저장했습니다. 화면은 그대로입니다.");
    await context.app.save();
    const bundle = await getAppBundle(academyId, formId, user);
    bundle.reply = "계획을 저장했습니다. 화면은 그대로입니다.";
    return { bundle, generated: false };
  }
  const spec = renderPlanSpec(next.confirmed);
  const draft = await runAppStudioTurn({
    academyId,
    user,
    academy,
    message: spec,
    currentHtml: context.app.html || "",
    mode: placeholder ? "draft" : "edit",
    model,
    collections: next.confirmed.collections,
    plan: next.confirmed,
  });
  if (draft.keptPrevious) {
    const retry = { ...next, proposals: [next.confirmed] };
    writePlan(context.app, retry);
    appendChat(context.app, placeholder ? "이대로 만들기" : "이 계획으로 고치기", draft.reply);
    await context.app.save();
    return { keptPrevious: true, draft, plan: presentPlan(retry) };
  }
  const bundle = await applyStudioDraft(academyId, formId, user, {
    ...draft,
    message: rebuild ? "이 계획으로 고치기" : "이대로 만들기",
  });
  bundle.reply = draft.reply;
  return { bundle, generated: true, draft };
}

export async function deriveAppPlan(academyId, formId, user) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const collections = await activeCollections(academyId, context.app._id);
  const result = derivePlanFromApp({
    title: context.form.title,
    description: context.form.description,
    collections,
    capabilities: [
      context.app.needsMembers ? "members" : "",
      context.app.needsAi ? "ai" : "",
    ].filter(Boolean),
    policyTemplate: context.app.policyTemplate,
  });
  const current = context.app.plan || {};
  writePlan(context.app, {
    status: current.status === "confirmed" ? "confirmed" : "proposed",
    revision: current.revision || 0,
    confirmed: current.confirmed || null,
    proposals: result.proposals,
    versions: current.versions || [],
  });
  appendChat(context.app, "", result.reply);
  await context.app.save();
  const bundle = await getAppBundle(academyId, formId, user);
  bundle.reply = result.reply;
  bundle.proposals = result.proposals;
  return bundle;
}

export async function applyStudioDraft(academyId, formId, user, draft) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const existing = await activeCollections(academyId, context.app._id);
  const schema = draft.keepMeta
    ? existing
    : (Array.isArray(draft.dataNeeds) && draft.dataNeeds.length ? draft.dataNeeds : existing);
  const reviewed = assertAppHtml(draft.html, { collections: schema, action: "저장" });
  storeReview(context.app, reviewed);
  context.app.htmlRevision += 1;
  const caps = Array.isArray(draft.capabilities) ? draft.capabilities : [];
  context.app.needsMembers = reviewed.needsMembers || caps.includes("members");
  context.app.needsAi = reviewed.needsAi || caps.includes("ai");
  if (!draft.keepMeta) {
    if (draft.title) context.form.title = String(draft.title).slice(0, 120);
    if (draft.description != null) context.form.description = String(draft.description).slice(0, 2000);
    if (draft.share) context.app.policyTemplate = policyFromShare(draft.share);
  }
  context.form.markModified("settings");
  await context.form.save();
  await context.app.save();
  if (!draft.keepMeta && Array.isArray(draft.dataNeeds) && draft.dataNeeds.length) {
    await syncDataNeeds(academyId, context, draft.dataNeeds, user);
  }
  const chat = Array.isArray(context.app.chat) ? context.app.chat.map((line) => ({
    role: line.role,
    text: line.text,
    at: line.at,
  })) : [];
  if (draft.message) {
    const at = new Date();
    chat.push({ role: "user", text: String(draft.message).slice(0, 2000), at });
    chat.push({
      role: "assistant",
      text: String(draft.reply || "화면을 만들었습니다.").slice(0, 2000),
      at,
      revision: context.app.htmlRevision,
    });
  }
  context.app.chat = chat.slice(-40);
  context.app.markModified("chat");
  const snaps = Array.isArray(context.app.revisions)
    ? context.app.revisions.map((item) => ({ revision: item.revision, html: item.html }))
    : [];
  snaps.push({ revision: context.app.htmlRevision, html: context.app.html });
  context.app.revisions = snaps.slice(-8);
  context.app.markModified("revisions");
  if (context.app.publishedHtml && String(context.app.html || "") !== String(context.app.publishedHtml || "")) {
    context.app.unpublishedEdits = Number(context.app.unpublishedEdits || 0) + 1;
  }
  if (Array.isArray(draft.suggestions) && draft.suggestions.length) {
    context.app.suggestions = draft.suggestions.slice(0, 3).map((item) => String(item).slice(0, 80));
  }
  if (context.app.plan && Array.isArray(context.app.plan.proposals) && context.app.plan.proposals.length) {
    context.app.plan.proposals = [];
    context.app.markModified("plan");
  }
  await ensureRunnerIdentity(academyId, context.app);
  await context.app.save();
  return getAppBundle(academyId, formId, user);
}

export async function restoreDraftRevision(academyId, formId, user, revision) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const snap = (context.app.revisions || []).find((item) => Number(item.revision) === Number(revision));
  if (!snap?.html) throw fail(404, "그 화면을 찾을 수 없습니다.", "NOT_FOUND");
  context.app.html = validateHtml(snap.html);
  context.app.htmlRevision += 1;
  const flags = capabilitiesFromHtml(context.app.html);
  context.app.needsMembers = flags.needsMembers;
  context.app.needsAi = flags.needsAi;
  if (context.app.publishedHtml && String(context.app.html) !== String(context.app.publishedHtml)) {
    context.app.unpublishedEdits = Number(context.app.unpublishedEdits || 0) + 1;
  }
  await context.app.save();
  return getAppBundle(academyId, formId, user);
}

export async function publishApp(academyId, formId, user) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const collections = await activeCollections(academyId, context.app._id);
  const reviewed = assertAppHtml(context.app.html, { collections, action: "게시" });
  const html = reviewed.html;
  assertAppDeclared(html);
  storeReview(context.app, reviewed);
  context.app.publishedHtml = html;
  context.app.publishedRevision = context.app.htmlRevision || 1;
  context.app.publishedAt = new Date();
  context.app.unpublishedEdits = 0;
  if (context.app.status === "draft") context.app.status = "open";
  context.form.isDraft = false;
  await context.form.save();
  await context.app.save();
  await AltAppVersion(academyId).create({
    app: context.app._id,
    form: context.form._id,
    revision: context.app.publishedRevision,
    html,
    summary: "게시",
    publishedAt: context.app.publishedAt,
  });
  const stale = await AltAppVersion(academyId)
    .find({ app: context.app._id })
    .sort({ publishedAt: -1 })
    .skip(8)
    .select("_id");
  if (stale.length) {
    await AltAppVersion(academyId).deleteMany({ _id: { $in: stale.map((item) => item._id) } });
  }
  return getAppBundle(academyId, formId, user);
}

export async function listAppVersions(academyId, formId, user) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const versions = await AltAppVersion(academyId)
    .find({ app: context.app._id })
    .sort({ publishedAt: -1 })
    .select("revision summary publishedAt")
    .lean();
  return versions;
}

export async function restoreAppVersion(academyId, formId, user, revision) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const version = await AltAppVersion(academyId).findOne({
    app: context.app._id,
    revision: Number(revision),
  });
  if (!version) throw fail(404, "이전 게시 내용을 찾을 수 없습니다.", "NOT_FOUND");
  context.app.html = validateHtml(version.html);
  context.app.htmlRevision += 1;
  const flags = capabilitiesFromHtml(context.app.html);
  context.app.needsMembers = flags.needsMembers;
  context.app.needsAi = flags.needsAi;
  await context.app.save();
  return getAppBundle(academyId, formId, user);
}

export async function listSubmissions(academyId, formId, user) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  const collections = await AltAppCollection(academyId)
    .find({ app: context.app._id, isActive: true })
    .sort({ createdAt: 1 })
    .lean();
  const records = await AltAppRecord(academyId)
    .find({ app: context.app._id, isActive: true })
    .sort({ createdAt: -1 })
    .limit(500);
  return {
    collections: collections.map((collection) => ({
      name: collection.name,
      label: collection.label || collection.name,
      fields: collection.fields || [],
    })),
    records: records.map(presentRecord),
  };
}

function memberRoleLabel(board, userId) {
  const role = resolveAltBoardRole(board, { _id: userId, auth: "member" });
  if (role === "admin" || role === "writer") return "선생님";
  return "학생";
}

export async function listAppMembers(academyId, formId, user) {
  const context = await loadAppContext(academyId, formId, user);
  if (!context.app.needsMembers) {
    throw fail(403, "이 앱은 구성원 정보를 쓰지 않습니다.", "FORBIDDEN");
  }
  const seen = new Set();
  const members = [];
  const push = (id, name) => {
    const key = String(id || name || "");
    if (!key || seen.has(key)) return;
    seen.add(key);
    members.push({
      name: String(name || "이름 없음").slice(0, 40),
      role: id ? memberRoleLabel(context.board, id) : "선생님",
    });
  };
  if (context.board.creator) push(context.board.creator, context.board.creatorName);
  for (const member of context.board.members?.users || []) {
    push(member.user, member.userName);
  }
  return { members };
}

export async function askApp(academyId, formId, user, prompt) {
  const context = await loadAppContext(academyId, formId, user);
  if (!user?._id) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  if (!context.app.needsAi) throw fail(403, "이 앱은 질문 기능을 쓰지 않습니다.", "FORBIDDEN");
  const records = await AltAppRecord(academyId)
    .find({ app: context.app._id, owner: user._id, isActive: true })
    .sort({ createdAt: -1 })
    .limit(40);
  const packed = buildAskContext(records.map((record) => ({
    createdAt: record.createdAt,
    data: mapData(record.data),
  })));
  const academy = await Academy.findOne({ academyId }, "+aiApiKey");
  const answer = await answerAppQuestion({
    academyId,
    user,
    academy,
    prompt,
    packed,
  });
  return answer;
}

export async function loadRunnerMeta(academyId, token) {
  if (!academyId) throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  const app = await AltApp(academyId).findOne({
    runnerToken: String(token || "").trim(),
    isActive: true,
  });
  if (!app) throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  const form = await AltForm(academyId).findById(app.form);
  if (!form || form.isActive === false) throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  return { app, form };
}

export async function loadRunnerByToken(academyId, token, user) {
  const app = await AltApp(academyId).findOne({
    runnerToken: String(token || "").trim(),
    isActive: true,
  });
  if (!app) throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  return getAppBundle(academyId, app.form, user);
}

export async function loadRunnerByShort(academyId, code, user) {
  const app = await AltApp(academyId).findOne({
    shortCode: String(code || "").trim().toUpperCase(),
    isActive: true,
  });
  if (!app) throw fail(404, "앱을 찾을 수 없습니다.", "NOT_FOUND");
  return getAppBundle(academyId, app.form, user);
}

export async function listMyApps(academyId, user) {
  const forms = await AltForm(academyId)
    .find({ kind: "app", isActive: true })
    .sort({ updatedAt: -1 })
    .limit(100);
  const apps = [];
  for (const form of forms) {
    try {
      const bundle = await getAppBundle(academyId, form._id, user);
      const published = !!studentVisibleHtml(bundle.app, bundle.form);
      if (!bundle.isStaff && !published) continue;
      apps.push({
        formId: String(form._id),
        title: form.title,
        description: form.description || "",
        boardId: String(bundle.board._id),
        boardName: bundle.board.name || "",
        schoolId: bundle.board.schoolId || "",
        runnerToken: bundle.app.runnerToken,
        shortCode: bundle.app.shortCode,
        canEdit: !!bundle.isStaff,
        published,
        updatedAt: form.updatedAt,
      });
    } catch (error) {
      if (error?.status !== 403 && error?.status !== 404) throw error;
    }
  }
  return apps;
}

export { audit, STARTER_HTML };
