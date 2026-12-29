/**
 * 문서 자료·발급본·신청 API가 함께 쓰는 읽기와 자리 판정.
 * 판정 규칙은 services/docData.js docViewerFacts(학생 본인·학교 관리자·그 학기 교사) 하나다.
 */
import mongoose from "mongoose";
import { Form, Registration } from "../models/index.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { docViewerFacts } from "./docData.js";

export const isId = (value) =>
  typeof value === "string" && mongoose.Types.ObjectId.isValid(value);

/** 학생 등록 하나(학생 역할만). */
export const loadStudentReg = async (academyId, rid) => {
  if (!isId(rid)) return null;
  const reg = await Registration(academyId).findById(rid).lean();
  return reg?.role === "student" ? reg : null;
};

/** 출력 양식 하나. data는 필요할 때만 읽는다. */
export const loadPrintForm = async (academyId, formId, { withData = false } = {}) => {
  if (!isId(formId)) return null;
  const query = Form(academyId).findById(formId);
  if (!withData) query.select("-data");
  const form = await query.lean();
  return form?.type === "print" ? form : null;
};

/** 발급·재발급처럼 교직원이 하는 일: 학교 관리자 또는 그 학생 학기의 교사. */
export const isStaff = (facts) => Boolean(facts?.manager || facts?.teacher);

/**
 * 발급본·신청의 대상 학생에 대한 자리. 학생 등록이 지워졌으면 본인·학교 관리자만 남긴다.
 * @param {{ registration: unknown, user: unknown }} target
 * @param {unknown} schoolId
 */
export const factsForTarget = async (academyId, user, target, schoolId) => {
  const reg = await Registration(academyId).findById(target?.registration).lean();
  if (reg) return docViewerFacts(academyId, user, reg);
  const self = String(target?.user || "") === String(user._id);
  const manager = isSchoolManager(user, schoolId);
  if (!self && !manager) return null;
  return { self, manager, teacher: false, userId: user._id, studentReg: null };
};

/** 결재선 어느 단계에든 들어 있는 사람인지(결재할 신청의 문서를 미리 보기 위해). */
export const isRequestApprover = (request, userId) =>
  (request?.approval?.steps || []).some((step) => step?.approver?.userId === userId);
