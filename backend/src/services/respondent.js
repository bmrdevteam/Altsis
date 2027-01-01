/**
 * 응답에 적는 낸 사람(이름, 아이디, 낼 때의 학년과 반).
 * 학년과 반은 출력 양식의 「학년·반」 자리에 쓴다. 다음 해에 학년이 올라가도 낸 서류가 바뀌지 않게 응답에 남긴다.
 */
import { Registration } from "../models/index.js";

/** 지금 학기의 학생 등록에서 읽은 학년과 반. 학생이 아니거나 적혀 있지 않으면 undefined */
const classOf = async (academyId, school, user) => {
  const registration = await Registration(academyId)
    .findOne({ user: user._id, school, role: "student", isActivated: true })
    .sort({ "period.start": -1, _id: -1 })
    .select("grade group")
    .lean();
  const { grade = "", group = "" } = registration || {};
  return grade || group ? { grade, group } : undefined;
};

/** @param {{ academyId: string, board: { school: import("mongoose").Types.ObjectId }, user: object }} input */
export const respondentOf = async ({ academyId, board, user }) => ({
  _respondent: user._id,
  _respondentId: user.userId,
  _respondentName: user.userName,
  _respondentClass: await classOf(academyId, board.school, user),
});
