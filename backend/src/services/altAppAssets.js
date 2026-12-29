/**
 * 웹앱 파일 — 올리기, 열기, 지우기와 한도.
 *
 * - 누구의 파일인지는 isOwnUpload 한 곳에서 정한다. 열기와 기록에 붙이기가 같은 규칙을 쓴다.
 * - 권한과 한도는 파일을 받기 전에 본다(assertCanUpload). 받을 수 없는 파일은 저장소에 쓰지 않는다.
 * - 지운 파일은 저장소에서도 지우고 학원 용량을 돌려준다(releaseObjects).
 */
import { deleteDriveFiles } from "../_s3/driveFiles.js";
import { signUrlForView } from "../_s3/fileBucket.js";
import { logger } from "../log/logger.js";
import { AltAppAsset } from "../models/AltAppAsset.js";
import { AltAppRecord } from "../models/AltAppRecord.js";
import { incrementStorageUsage } from "./academyStorage.js";
import {
  assertAppManager,
  assertCanRemoveOwnUpload,
  fail,
  loadAppContext,
  loadManagedAppContext,
  owns,
} from "./altAppAccess.js";
import { LIMITS, decideAction, isWriteOpen } from "./altAppPolicy.js";

const URL_SECONDS = 300;

const contextOf = async (academyId, formId, principal) =>
  principal.context || (await loadAppContext(academyId, formId, principal.user));

/** 이 사람(또는 이 방문자)이 직접 올린 파일인가. */
function isOwnUpload(asset, principal) {
  if (principal.user) return !!asset.uploader && String(asset.uploader) === String(principal.user._id);
  return !!principal.publicSubject && asset.publicSubject === principal.publicSubject;
}

/**
 * 기록의 파일 칸에는 앱 자료나 자기가 올린 파일만 넣는다. 관리자는 앱의 어느 파일이든 넣는다.
 * 이미 저장된 값을 그대로 다시 보내는 것은 막지 않는다.
 */
export async function assertFileFields(academyId, context, principal, fields, data, saved = {}) {
  const fileKeys = (fields || []).filter((field) => field.type === "file").map((field) => field.key);
  for (const key of fileKeys) {
    if (!data[key] || String(data[key]) === String(saved[key] || "")) continue;
    const asset = await AltAppAsset(academyId).findOne({ _id: data[key], app: context.app._id, isActive: true });
    if (!asset || !(context.isStaff || asset.purpose === "asset" || isOwnUpload(asset, principal))) {
      throw fail(400, "파일을 찾을 수 없습니다.", "VALIDATION");
    }
  }
}

/** 로그인한 사람의 몫과 방문자의 몫을 따로 세므로 목록은 둘을 합친 만큼 보인다. */
export async function listAssets(academyId, formId, user) {
  const context = await loadManagedAppContext(academyId, formId, user);
  return AltAppAsset(academyId)
    .find({ app: context.app._id, isActive: true })
    .sort({ createdAt: -1 })
    .limit(LIMITS.assetsPerApp * 2)
    .lean();
}

/** 앱 자료는 관리자만, 응답 파일은 기록을 추가할 수 있는 사람만 올린다. */
function assertUploadAllowed(context, principal, purpose) {
  if (purpose === "asset") {
    assertAppManager(context);
    return;
  }
  const allowed = decideAction({
    template: context.app.policyTemplate,
    role: context.role,
    linkMode: principal.linkMode,
    action: "insert",
    writeOpen: isWriteOpen(context.form, context.app),
    isStaff: context.isStaff,
  });
  if (!allowed && !context.isStaff) throw fail(403, "권한이 없습니다.", "FORBIDDEN");
}

/** 방문자가 한도를 다 써도 학교 사람은 올릴 수 있게 몫을 나눠 센다. */
async function assertUploadRoom(academyId, context, principal, addBytes) {
  const files = await AltAppAsset(academyId)
    .find({ app: context.app._id, isActive: true, uploader: principal.user ? { $ne: null } : null })
    .select("size")
    .lean();
  const bytes = files.reduce((sum, file) => sum + (file.size || 0), addBytes);
  if (files.length >= LIMITS.assetsPerApp || bytes > LIMITS.appBytes) {
    throw fail(400, "파일 한도에 도달했습니다.", "VALIDATION");
  }
}

/** 파일을 받기 전에 본다. 용도(purpose)와 정확한 크기는 받은 뒤에 알 수 있어 saveAsset이 한 번 더 본다. */
export async function assertCanUpload(academyId, principal) {
  const { context } = principal;
  if (!context.isStaff) assertUploadAllowed(context, principal, "upload");
  await assertUploadRoom(academyId, context, principal, 0);
}

export async function saveAsset(academyId, formId, principal, file, meta = {}) {
  const context = await contextOf(academyId, formId, principal);
  const purpose = meta.purpose === "asset" ? "asset" : "upload";
  assertUploadAllowed(context, principal, purpose);
  await assertUploadRoom(academyId, context, principal, file.size || 0);
  return AltAppAsset(academyId).create({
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
}

/** 자기가 올린 것이 아니면, 그 파일이 달린 기록을 읽을 수 있을 때만 연다. */
async function canOpen(academyId, context, principal, asset) {
  if (context.isStaff || asset.purpose === "asset" || isOwnUpload(asset, principal)) return true;
  if (!asset.record) return false;
  const select = decideAction({
    template: context.app.policyTemplate,
    role: context.role,
    linkMode: principal.linkMode,
    action: "select",
    writeOpen: true,
    isStaff: context.isStaff,
  });
  if (select !== "own") return select;
  return owns(await AltAppRecord(academyId).findOne({ _id: asset.record, isActive: true }), principal);
}

export async function signedAssetUrl(academyId, formId, principal, assetId) {
  const context = await contextOf(academyId, formId, principal);
  const asset = await AltAppAsset(academyId).findOne({ _id: assetId, app: context.app._id, isActive: true });
  if (!asset) throw fail(404, "파일을 찾을 수 없습니다.", "NOT_FOUND");
  const inApp = String(asset.key).startsWith(`${academyId}/apps/${context.form._id}/`) && !String(asset.key).includes("..");
  if (!inApp || !(await canOpen(academyId, context, principal, asset))) {
    throw fail(403, "권한이 없습니다.", "FORBIDDEN");
  }
  return {
    asset,
    preSignedUrl: signUrlForView(asset.key, URL_SECONDS),
    expiryDate: new Date(Date.now() + URL_SECONDS * 1000).toISOString(),
  };
}

/**
 * 이미 닫은(isActive: false) 파일을 저장소에서 지우고 학원 용량을 돌려준다.
 * 실패해도 요청은 끝낸다. 남은 파일은 scripts/countLeftoverAppFiles.js가 센다.
 */
async function releaseObjects(academyId, assets) {
  if (!assets.length) return;
  try {
    await deleteDriveFiles(assets.map((asset) => asset.key));
    await incrementStorageUsage(academyId, -assets.reduce((sum, asset) => sum + (asset.size || 0), 0));
  } catch (error) {
    logger.error(`alt app files not released (${academyId}, ${assets.length}): ${error.message}`);
  }
}

export async function removeAsset(academyId, formId, user, assetId) {
  const context = await loadAppContext(academyId, formId, user);
  const asset = await AltAppAsset(academyId).findOne({ _id: assetId, app: context.app._id, isActive: true });
  if (!asset) throw fail(404, "파일을 찾을 수 없습니다.", "NOT_FOUND");
  if (!context.isStaff) await assertCanRemoveOwnUpload(academyId, context, user, asset);
  asset.isActive = false;
  await asset.save();
  await releaseObjects(academyId, [asset]);
  return asset;
}

/** 앱을 지울 때 남은 파일을 모두 지운다. */
export async function removeAppAssets(academyId, appId) {
  const assets = await AltAppAsset(academyId).find({ app: appId, isActive: true });
  await AltAppAsset(academyId).updateMany({ app: appId }, { isActive: false });
  await releaseObjects(academyId, assets);
}
