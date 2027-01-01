/**
 * 결재자를 학교 전체에서 고르는 활동(AltForm.settings.approverRange === "school").
 * 후보는 그 학교의 교사와 학교 관리자다. 보드 구성원이 아니어도 되고, 결재자가 되어도 보드가 열리지는 않는다:
 * 그 응답과 양식만 본다(altSheetRows.findById·altForms.find의 승인자 길). 할 일과 알림은 보드 대신 결재 창을 연다.
 */
import { Registration, User } from "../models/index.js";
import { loadSchoolManagers } from "./boards.js";

export const picksFromSchool = (form) => form?.settings?.approverRange === "school";

/**
 * @param {string} academyId
 * @param {{ school: unknown, schoolId?: string }} board
 * @returns {Promise<Array<{ user: unknown, userId: string, userName: string }>>} 이름 차례. 비활성 계정은 뺀다
 */
export const listSchoolApprovers = async (academyId, board) => {
  const [teachers, managers] = await Promise.all([
    Registration(academyId).distinct("user", { school: board.school, role: "teacher", isActivated: true }),
    loadSchoolManagers(academyId, board),
  ]);
  const people = await User(academyId)
    .find({ _id: { $in: [...teachers, ...managers.map((one) => one._id)] }, isActive: { $ne: false } })
    .select("userId userName")
    .lean();
  return people
    .map((one) => ({ user: one._id, userId: one.userId, userName: one.userName || one.userId }))
    .sort((a, b) => a.userName.localeCompare(b.userName, "ko"));
};
