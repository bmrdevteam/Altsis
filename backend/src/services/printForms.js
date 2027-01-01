/**
 * 출력 양식(Form.type "print")의 열람 권한과 발급 설정.
 * 열람 권한은 원래 controllers/forms.js 안에 있었다. 문서 자료·발급·신청 API도 같은 판정을 써야 해서 이곳으로 옮겼다.
 */
import mongoose from "mongoose";
import { Registration } from "../models/index.js";
import {
  hasAnySchoolManagerRole,
  isSchoolManager,
} from "../utils/schoolManager.js";
import { MAX_GROUP_MEMBERS } from "../utils/approvalLine.js";
import { sentence } from "../messages/sentences.js";

/**
 * 저장된 열람 권한을 읽는다. 값이 없거나 모자라면 기본값으로 채운다(교사만 열림).
 * 권한을 고치는 세 API가 이 한 곳으로 읽어, 한 칸을 고칠 때 다른 칸(학부모 등)이 지워지지 않게 한다.
 * @param {object|undefined} raw form.permissionView
 * @returns {{ teacher: boolean, student: boolean, parent: boolean, exceptions: object[] }}
 */
export const readPermissionView = (raw) => ({
  teacher: raw?.teacher ?? true,
  student: raw?.student ?? false,
  parent: raw?.parent ?? false,
  exceptions: raw?.exceptions || [],
});

/** 열람 권한에서 켜고 끄는 역할 */
export const PERMISSION_VIEW_ROLES = Object.freeze(["teacher", "student", "parent"]);

/** 이 양식의 학교 관리자인지. 학교가 적히지 않은 양식은 아카데미의 것이라 어느 학교든 학교 관리자면 된다. */
const managesForm = (form, user) =>
  form.school ? isSchoolManager(user, form.school) : hasAnySchoolManagerRole(user);

/**
 * 사용자의 양식 열람 권한 확인
 * @param {Object} form - 양식 문서
 * @param {Object} user - req.user
 * @param {string|null} role - "student" | "teacher" | "parent" | null
 * @returns {boolean}
 */
export const hasFormViewPermission = (form, user, role) => {
  if (managesForm(form, user)) return true;

  const permission = form.permissionView;
  if (!permission) {
    return role === "teacher";
  }

  for (let exception of permission.exceptions || []) {
    if (exception.userId === user.userId) {
      return exception.isAllowed;
    }
  }

  // 학부모는 학부모 권한을 따른다(학생 권한과 따로 켠다, #2363).
  if (role && permission[role] === true) {
    return true;
  }

  return false;
};

/**
 * 사용자의 역할 조회 (아카데미 내 활성 등록 기준)
 * @param {string} academyId
 * @param {Object} user - req.user
 * @returns {Promise<string|null>} "student" | "teacher" | null
 */
export const getUserRole = async (academyId, user) => {
  const registration = await Registration(academyId).findOne({
    user: user._id,
    isActivated: true,
  });
  return registration?.role || null;
};

/** 이 양식을 볼 수 있는지. 양식 화면(RForm)과 문서 자료·발급이 함께 쓴다. */
export const canViewForm = async (academyId, user, form) => {
  if (!form) return false;
  if (managesForm(form, user)) return true;
  return hasFormViewPermission(form, user, await getUserRole(academyId, user));
};

/**
 * 이 양식의 발급본을 볼 수 있는지. 학부모로만 보는 사람(그 학생의 교사·학교 관리자·본인이 아닌)은 양식이 학부모에게 열려 있어야 한다.
 * 지워진 양식은 열려 있는지 알 수 없어 보이지 않는다.
 */
export const canViewIssuesOf = (form, user, facts) => {
  if (!facts) return false;
  if (!facts.parent || facts.self || facts.manager || facts.teacher) return true;
  return Boolean(form) && hasFormViewPermission(form, user, "parent");
};

export const ISSUE_VIEWS = Object.freeze(["live", "issued", "both"]);
const MAX_STEPS = 10;
const LABEL_MAX = 40;

const cleanPerson = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const userId = typeof raw.userId === "string" ? raw.userId.trim() : "";
  if (!userId || userId.length > 80) return null;
  const user =
    typeof raw.user === "string" && mongoose.Types.ObjectId.isValid(raw.user)
      ? raw.user
      : raw.user instanceof mongoose.Types.ObjectId
        ? String(raw.user)
        : undefined;
  return {
    user,
    userId,
    userName: String(raw.userName || "").slice(0, 80),
  };
};

/**
 * 양식의 발급 설정. 설정이 없는 양식은 지금처럼(실시간 보기만, 신청·바로 발급 꺼짐).
 * @param {object} form
 */
export const issueSettings = (form) => {
  const raw = form?.issue && typeof form.issue === "object" ? form.issue : {};
  return {
    view: ISSUE_VIEWS.includes(raw.view) ? raw.view : "live",
    request: raw.request === true,
    direct: raw.direct === true,
    print: raw.print !== false,
    approvalLine: {
      steps: Array.isArray(raw.approvalLine?.steps) ? raw.approvalLine.steps : [],
      circulation: raw.approvalLine?.circulation || { mode: "off", users: [] },
    },
  };
};

/** 학생 본인이 실시간 보기를 쓸 수 있는지. 교사·관리자는 발급 전에 확인해야 하므로 늘 볼 수 있다. */
export const studentCanViewLive = (form) => issueSettings(form).view !== "issued";

/**
 * 결재선 함수(utils/approvalLine.js)가 읽는 결재 칸 모양. 보드 양식의 결재 칸과 같은 꼴이라 함수를 그대로 쓴다.
 * @param {object} form
 */
export const issueApprovalField = (form) => ({
  label: form?.title || "문서 신청",
  required: true,
  approvalLine: issueSettings(form).approvalLine,
});

/**
 * 관리자가 보낸 발급 설정을 검사하고 저장할 모양으로 만든다.
 * 지정 결재자는 이름·아이디만 받고, 실제 사용자인지는 컨트롤러가 사용자 목록으로 다시 본다.
 * @param {unknown} raw
 * @returns {{ ok: true, value: object } | { ok: false, message: string }}
 */
export const sanitizeIssueSettings = (raw) => {
  if (!raw || typeof raw !== "object") return { ok: false, ...sentence("issueSettingsMissing") };
  const view = ISSUE_VIEWS.includes(raw.view) ? raw.view : null;
  if (!view) return { ok: false, ...sentence("issueViewInvalid") };
  const request = raw.request === true;
  const direct = raw.direct === true;
  // 학생·학부모 화면의 인쇄 단추. 보내지 않은 예전 화면은 지금처럼 허용으로 본다.
  const print = raw.print !== false;

  const rawSteps = Array.isArray(raw.approvalLine?.steps) ? raw.approvalLine.steps : [];
  if (rawSteps.length > MAX_STEPS) {
    return { ok: false, ...sentence("issueStepsMax", { n: MAX_STEPS }) };
  }
  const steps = [];
  for (let i = 0; i < rawSteps.length; i += 1) {
    const step = rawSteps[i] || {};
    const label = String(step.label || "").trim().slice(0, LABEL_MAX) || `${i + 1}차 승인`;
    const mode = step.mode === "fixed" ? "fixed" : "pick";
    const approver = mode === "fixed" ? cleanPerson(step.approver) : undefined;
    // 신청을 껐으면 결재선은 쓰이지 않고 화면에도 없다. 사람을 아직 안 정한 단계가 저장을 막지 않게 한다.
    if (request && mode === "fixed" && !approver) {
      return { ok: false, ...sentence("issueStepApproverRequired", { label }) };
    }
    steps.push({ order: i, label, mode, ...(approver ? { approver } : {}) });
  }
  if (request && steps.length === 0) {
    return { ok: false, ...sentence("issueRequestNeedsStep") };
  }

  const rawCirc = raw.approvalLine?.circulation || {};
  const circMode = ["off", "pick", "fixed"].includes(rawCirc.mode) ? rawCirc.mode : "off";
  const circUsers =
    circMode === "fixed"
      ? (Array.isArray(rawCirc.users) ? rawCirc.users : []).map(cleanPerson).filter(Boolean)
      : [];
  if (circUsers.length > MAX_GROUP_MEMBERS) {
    return { ok: false, ...sentence("issueCirculationMax", { n: MAX_GROUP_MEMBERS }) };
  }
  if (request && circMode === "fixed" && circUsers.length === 0) {
    return { ok: false, ...sentence("issueCirculationRequired") };
  }

  return {
    ok: true,
    value: {
      view,
      request,
      direct,
      print,
      approvalLine: { steps, circulation: { mode: circMode, users: circUsers } },
    },
  };
};

/** 설정에 적힌 사람(지정 결재자·회람자)의 아이디 목록. 컨트롤러가 실제 사용자로 바꿔 끼운다. */
export const issueSettingsPeople = (value) => [
  ...value.approvalLine.steps.map((step) => step.approver).filter(Boolean),
  ...value.approvalLine.circulation.users,
];
