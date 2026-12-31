/**
 * 사용자 본인 구글 드라이브에서 고른 파일만 읽는다. 연결(OAuth)은 services/alterGoogleOAuth.js가 한다.
 *
 * - 범위: drive.file. 사용자가 구글 파일 고르기 창(Picker)에서 고른 파일에만 권한이 생긴다.
 *   드라이브 전체를 읽거나 검색하지 않는다.
 * - Alter는 이 연결에 저장된 「고른 파일」 목록에 있는 것만 읽는다(최대 20개). 쓰기·공유·삭제는 없다.
 * - 읽는 형식: 구글 문서·프레젠테이션(글자), 구글 시트(첫 시트 CSV), 텍스트·CSV·마크다운·JSON 파일.
 * - 서버 설정: 연결 설정에 더해 GOOGLE_PICKER_API_KEY(브라우저용 API 키), GOOGLE_CLOUD_PROJECT_NUMBER(앱 id).
 */
import { AlterConnection } from "../models/index.js";
import { serviceEnv } from "./serviceKeys/store.js";
import {
  assertGoogleEnabled,
  assertGoogleStaff,
  disconnectGoogle,
  getGoogleStatus,
  googleAccessToken,
  googleFail,
  googleFetch,
  googleNotConnected,
  startGoogleConnect,
  touchGoogleConnection,
} from "./alterGoogleOAuth.js";

export const GOOGLE_DRIVE_PROVIDER = "google_drive";
export const DRIVE_LIMITS = Object.freeze({ files: 20, readBytes: 1024 * 1024, readChars: 12000 });

const provider = GOOGLE_DRIVE_PROVIDER;
const FILES_URL = "https://www.googleapis.com/drive/v3/files";
const FILE_ID_RE = /^[A-Za-z0-9_-]{10,200}$/;

const EXPORTS = Object.freeze({
  "application/vnd.google-apps.document": "text/plain",
  "application/vnd.google-apps.presentation": "text/plain",
  "application/vnd.google-apps.spreadsheet": "text/csv",
});
const PLAIN_TYPES = new Set(["application/json", "application/csv", "application/x-yaml", "application/xml"]);

/** 읽을 수 있는 형식인가. */
export const isReadableDriveType = (mimeType) => {
  const type = String(mimeType || "");
  return Boolean(EXPORTS[type]) || type.startsWith("text/") || PLAIN_TYPES.has(type);
};

/** 파일 고르기 창 설정. 없으면 null. */
export const googlePickerConfig = (env = serviceEnv()) => {
  const apiKey = String(env.GOOGLE_PICKER_API_KEY || "").trim();
  const appId = String(env.GOOGLE_CLOUD_PROJECT_NUMBER || "").trim();
  if (!apiKey || !/^\d{4,20}$/.test(appId)) return null;
  return { apiKey, appId };
};

const fileView = (file) => ({
  fileId: file.fileId,
  name: file.name || "",
  mimeType: file.mimeType || "",
  readable: isReadableDriveType(file.mimeType),
  addedAt: file.addedAt || null,
});

/** 화면용 상태와 고른 파일 목록. */
export const getGoogleDriveStatus = async ({ academyId, user }, deps = {}) => {
  const picker = deps.picker === undefined ? googlePickerConfig() : deps.picker;
  const { doc, ...status } = await getGoogleStatus({ academyId, user, provider, extraConfigured: Boolean(picker) }, deps);
  const files = status.connected ? (doc?.files || []).map(fileView) : [];
  return { ...status, files, fileLimit: DRIVE_LIMITS.files };
};

export const startGoogleDriveConnect = (args, deps = {}) => startGoogleConnect({ ...args, provider }, deps);

export const disconnectGoogleDrive = (args, deps = {}) => disconnectGoogle({ ...args, provider }, deps);

/**
 * 파일 고르기 창을 열 값. 창은 사용자 브라우저에서 이 사용자 본인의 토큰(drive.file, 한 시간 안쪽)으로 뜬다.
 */
export const openGoogleDrivePicker = async ({ academyId, user, now = new Date() }, deps = {}) => {
  const picker = deps.picker === undefined ? googlePickerConfig() : deps.picker;
  if (!picker) {
    throw googleFail("GOOGLE_NOT_CONFIGURED", 503, "이 서버에는 구글 드라이브 파일 고르기 설정이 없습니다. 운영자에게 문의해 주세요.");
  }
  await assertGoogleStaff(academyId, user);
  const { token, expiresAt } = await googleAccessToken({ academyId, user, provider, now }, deps);
  return { accessToken: token, apiKey: picker.apiKey, appId: picker.appId, expiresAt };
};

const driveError = (status, reason = "") => {
  if (status === 404) {
    return googleFail("GOOGLE_DRIVE_NOT_FOUND", 404, "구글 드라이브에서 이 파일을 찾을 수 없습니다. 지워졌거나 권한이 바뀌었을 수 있습니다.");
  }
  if (status === 403 && reason === "exportSizeLimitExceeded") {
    return googleFail("GOOGLE_DRIVE_TOO_LARGE", 413, "파일이 너무 커서 구글이 글로 내보내 주지 않습니다. 더 작은 파일로 나눠 골라 주세요.");
  }
  if (status === 401 || status === 403) {
    return googleFail("GOOGLE_FORBIDDEN", 403, "구글 드라이브가 요청을 거절했습니다. 설정의 「Alter › 구글 연결」에서 다시 연결하거나 파일을 다시 골라 주세요.");
  }
  return googleFail("GOOGLE_UNAVAILABLE", 502, "구글 드라이브에 지금 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
};

/** 구글 오류 응답의 이유(예: exportSizeLimitExceeded). */
const errorReason = async (res) => {
  const body = await res.json().catch(() => ({}));
  return String(body?.error?.errors?.[0]?.reason || "");
};

const fileMeta = async (deps, token, fileId) => {
  const params = new URLSearchParams({ fields: "id,name,mimeType,trashed", supportsAllDrives: "true" });
  const res = await googleFetch(deps, `${FILES_URL}/${encodeURIComponent(fileId)}?${params}`, { method: "GET" }, token);
  if (!res.ok) throw driveError(res.status);
  return res.json().catch(() => ({}));
};

/**
 * 고르기 창에서 고른 파일을 목록에 더한다. 구글에 다시 물어 이 토큰으로 열리는 파일만 넣는다
 * (브라우저가 보낸 이름·형식은 믿지 않는다).
 * @returns {Promise<{ files: object[], added: number, skipped: number }>}
 */
export const addGoogleDriveFiles = async ({ academyId, user, fileIds, now = new Date() }, deps = {}) => {
  const ids = [...new Set((Array.isArray(fileIds) ? fileIds : []).map(String))];
  if (!ids.length || ids.length > DRIVE_LIMITS.files || ids.some((id) => !FILE_ID_RE.test(id))) {
    throw googleFail("GOOGLE_DRIVE_BAD_FILES", 400, "고른 파일이 올바르지 않습니다.");
  }
  await assertGoogleStaff(academyId, user);
  const { token, id, doc } = await googleAccessToken({ academyId, user, provider, now }, deps);
  const current = doc.files || [];
  const known = new Set(current.map((file) => file.fileId));
  const fresh = ids.filter((fileId) => !known.has(fileId));
  const overLimit = () =>
    googleFail(
      "GOOGLE_DRIVE_LIMIT",
      400,
      `고른 파일은 ${DRIVE_LIMITS.files}개까지 둘 수 있습니다. 쓰지 않는 파일을 빼고 다시 골라 주세요.`
    );
  if (current.length + fresh.length > DRIVE_LIMITS.files) throw overLimit();
  const added = [];
  let skipped = 0;
  for (const fileId of fresh) {
    try {
      const meta = await fileMeta(deps, token, fileId);
      if (meta.trashed || String(meta.id || "") !== fileId) {
        skipped += 1;
        continue;
      }
      added.push({
        fileId,
        name: String(meta.name || "").slice(0, 200),
        mimeType: String(meta.mimeType || "").slice(0, 120),
        addedAt: now,
      });
    } catch (err) {
      if (err?.code === "GOOGLE_UNAVAILABLE") throw err;
      skipped += 1;
    }
  }
  if (added.length) {
    // 동시에 두 번 더해도 한도를 넘거나 같은 파일이 두 번 들어가지 않게, 조건을 건 한 번의 쓰기로 넣는다.
    const write = await AlterConnection(academyId).updateOne(
      {
        _id: id,
        "files.fileId": { $nin: added.map((file) => file.fileId) },
        $expr: { $lte: [{ $size: "$files" }, DRIVE_LIMITS.files - added.length] },
      },
      { $push: { files: { $each: added } } }
    );
    if (!write.modifiedCount) throw overLimit();
  }
  const after = await AlterConnection(academyId).findById(id).select("files").lean();
  return { files: (after?.files || []).map(fileView), added: added.length, skipped };
};

/** 목록에서 뺀다. 구글 쪽 권한은 그대로이므로, 완전히 거두려면 연결을 끊는다. */
export const removeGoogleDriveFile = async ({ academyId, user, fileId }) => {
  const doc = await AlterConnection(academyId)
    .findOneAndUpdate(
      { user: user._id, provider },
      { $pull: { files: { fileId: String(fileId || "") } } },
      { new: true }
    )
    .select("files")
    .lean();
  return { files: (doc?.files || []).map(fileView) };
};

/** 고른 파일 목록(Alter 도구용). 연결이 없으면 알려 준다. */
export const listGoogleDriveFiles = async ({ academyId, user }, deps = {}) => {
  await assertGoogleEnabled(academyId, provider, deps);
  const doc = await AlterConnection(academyId).findOne({ user: user._id, provider, status: "active" }).select("files").lean();
  if (!doc) throw googleNotConnected(provider);
  return (doc.files || []).map(fileView);
};

/** 응답 본문을 maxBytes까지만 읽는다. 잘린 끝의 깨진 글자는 버린다. */
const readLimited = async (res, maxBytes) => {
  const reader = res.body?.getReader?.();
  let bytes;
  let cut = false;
  if (!reader) {
    const all = Buffer.from(await res.text(), "utf8");
    cut = all.length > maxBytes;
    bytes = all.subarray(0, maxBytes);
  } else {
    const chunks = [];
    let size = 0;
    for (;;) {
      // eslint-disable-next-line no-await-in-loop
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      if (size + chunk.length > maxBytes) {
        chunks.push(chunk.subarray(0, maxBytes - size));
        cut = true;
        await reader.cancel().catch(() => null);
        break;
      }
      chunks.push(chunk);
      size += chunk.length;
    }
    bytes = Buffer.concat(chunks);
  }
  const text = new TextDecoder("utf-8").decode(bytes);
  return { text: cut ? text.replace(/\uFFFD+$/, "") : text, cut };
};

/**
 * 고른 파일 하나의 글. 목록에 없는 파일은 읽지 않는다. 글은 다른 사람이 쓴 것일 수 있다.
 * @returns {Promise<{ fileId: string, name: string, mimeType: string, text: string, truncated: boolean }>}
 */
export const readGoogleDriveFile = async (
  { academyId, user, fileId, maxChars = DRIVE_LIMITS.readChars, now = new Date() },
  deps = {}
) => {
  const { token, id, doc } = await googleAccessToken({ academyId, user, provider, now }, deps);
  const file = (doc.files || []).find((item) => item.fileId === String(fileId || ""));
  if (!file) {
    throw googleFail("GOOGLE_DRIVE_NOT_SELECTED", 404, "고른 파일 목록에 없는 파일입니다. 설정의 「Alter › 구글 연결」에서 먼저 골라 주세요.");
  }
  // 고른 뒤 형식이 바뀌었을 수 있으니 구글에 다시 묻는다.
  const meta = await fileMeta(deps, token, file.fileId);
  const mimeType = String(meta.mimeType || file.mimeType || "");
  if (!isReadableDriveType(mimeType)) {
    throw googleFail(
      "GOOGLE_DRIVE_UNSUPPORTED",
      415,
      "이 형식은 아직 읽지 못합니다. 구글 문서·시트·프레젠테이션이나 텍스트 파일만 읽을 수 있습니다."
    );
  }
  const exportType = EXPORTS[mimeType];
  const url = exportType
    ? `${FILES_URL}/${encodeURIComponent(file.fileId)}/export?${new URLSearchParams({ mimeType: exportType })}`
    : `${FILES_URL}/${encodeURIComponent(file.fileId)}?${new URLSearchParams({ alt: "media", supportsAllDrives: "true" })}`;
  const res = await googleFetch(deps, url, { method: "GET" }, token);
  if (!res.ok) throw driveError(res.status, res.status === 403 ? await errorReason(res) : "");
  const { text, cut } = await readLimited(res, DRIVE_LIMITS.readBytes);
  await touchGoogleConnection(academyId, id, now);
  return {
    fileId: file.fileId,
    name: String(meta.name || file.name || ""),
    mimeType,
    text: text.slice(0, maxChars),
    truncated: cut || text.length > maxChars,
  };
};
