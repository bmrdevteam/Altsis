/**
 * 웹앱 접근 권한 — 누가 앱을 보고, 설계를 다루고, 응답 파일을 지울 수 있는지.
 * altApps.js의 모든 작업이 여기 함수로 권한을 확인한다. 길마다 따로 확인하면 하나를 빠뜨리기 쉽다.
 */
import { AltForm } from "../models/AltForm.js";
import { AltApp } from "../models/AltApp.js";
import { AltAppRecord } from "../models/AltAppRecord.js";
import { Board } from "../models/Board.js";
import { resolveAltBoardRole } from "./boards.js";
import { decideAction, isStaffRole, isWriteOpen } from "./altAppPolicy.js";
import { isSchoolManager } from "../utils/schoolManager.js";

export function fail(status, message, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code || "ERROR";
  return error;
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

export function owns(record, principal) {
  if (!record) return false;
  if (principal.user && record.owner && String(record.owner) === String(principal.user._id)) return true;
  if (principal.publicSubject && record.ownerKey === principal.publicSubject) return true;
  return false;
}

/**
 * 관리자가 아닌 사람은 자기가 올린 응답 파일만, 그 응답을 고칠 수 있을 때만 지운다.
 * 앱 자료(purpose: asset)는 관리자만 다룬다. 마감 뒤에는 제출한 파일을 지울 수 없다.
 */
export async function assertCanRemoveOwnUpload(academyId, context, user, asset) {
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
