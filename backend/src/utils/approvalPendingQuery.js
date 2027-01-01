/**
 * 결재 대기 건을 찾는 DB 조건.
 *
 * 마지막 결재자가 승인·반려해도 결재 칸의 approver·currentApproverUserId는 그 사람으로 남는다.
 * 그래서 "내가 결재자인 행"만으로 찾으면 최종 결재자에게는 끝난 결재 수백 건이 본문까지 딸려 왔고
 * (한도 500·200건에 걸려 오래된 대기 건이 빠지기도 했다), 결국 JS에서 isCurrentApprover로 버렸다.
 * 진행 중인 결재만 DB에서 고르도록 아래 조건을 덧붙인다. 판정은 여전히 isCurrentApprover가 한다.
 */

/**
 * 결재 칸 값이 진행 중이다. normalizeApprovalValue의 `overallStatus || status || "pending"`과 같은 범위.
 * @param {string} fid - 결재 칸 id
 */
export const pendingApprovalCondition = (fid) => ({
  $or: [
    { [`data.${fid}.overallStatus`]: "pending" },
    {
      [`data.${fid}.overallStatus`]: { $in: [null, ""] },
      [`data.${fid}.status`]: { $in: ["pending", null, ""] },
    },
  ],
});

/** 결재 칸 여럿 중 하나라도 진행 중 */
export const anyPendingApprovalCondition = (fieldIds) => ({
  $or: fieldIds.flatMap((fid) => pendingApprovalCondition(fid).$or),
});

/** 할 일 목록에 쓰는 행 칸만 (본문 제외) */
export const approverTodoProjection = (fieldIds) => ({
  form: 1,
  _respondentName: 1,
  _respondentClass: 1,
  _respondentId: 1,
  _submittedAt: 1,
  createdAt: 1,
  ...Object.fromEntries(fieldIds.map((fid) => [`data.${fid}`, 1])),
});
