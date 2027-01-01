/**
 * 수업 지우기. 수업 보드는 남기되 수업 연결(board.syllabus)은 푼다.
 * 예전에는 수업만 지워, 보드가 지운 수업에 연결된 채 「수업」 표시를 달고 남았고 「수업에서 열기」가 빈 수업으로 갔다(#2755).
 * 보드 글·활동·채팅은 그대로 둔다(보드까지 지울지는 정할 일이라 지우지 않는다).
 * @returns {Promise<number>} 연결을 푼 보드 수
 */
import { Board } from "../models/index.js";
import { removeKeptEvaluations } from "./keptEvaluation.js";

export const deleteSyllabus = async (academyId, syllabus) => {
  const unlinked = await Board(academyId).updateMany({ syllabus: syllabus._id }, { $unset: { syllabus: 1 } });
  await syllabus.delete();
  await removeKeptEvaluations(academyId, { syllabus: syllabus._id }); // 취소한 학생의 보관한 평가(#2552)
  return Number(unlinked?.modifiedCount) || 0;
};
