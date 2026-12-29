/** 양식에 저장해 두고 불러 쓰는 결재·회람 그룹: 저장 값 다듬기와 결재선에 놓기. */
export const MAX_APPROVAL_GROUPS = 20;
export const MAX_GROUP_MEMBERS = 50;

export function formHasApprovalGroups(form) {
  return Array.isArray(form?.approvalGroups) && form.approvalGroups.length > 0;
}

export function sanitizeApprovalGroups(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seenIds = new Set();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    if (out.length >= MAX_APPROVAL_GROUPS) break;
    let id = String(item.id || "").trim();
    if (!id || seenIds.has(id)) {
      id = `ag_${out.length}_${Date.now()}`;
    }
    seenIds.add(id);
    const kind =
      item.kind === "approver" || item.kind === "circulation"
        ? item.kind
        : "both";
    const members = [];
    const seenUsers = new Set();
    const rawMembers = Array.isArray(item.members) ? item.members : [];
    for (const m of rawMembers) {
      if (members.length >= MAX_GROUP_MEMBERS) break;
      const user = m?.user || m;
      const userId = user?.userId ? String(user.userId) : "";
      if (!userId || seenUsers.has(userId)) continue;
      seenUsers.add(userId);
      members.push({
        label: String(m?.label || "").trim().slice(0, 200),
        user: {
          user: String(user.user || ""),
          userId,
          userName: String(user.userName || userId),
        },
      });
    }
    out.push({
      id,
      title: String(item.title || "").trim().slice(0, 200) || "그룹",
      kind,
      members,
    });
  }
  return out;
}

/**
 * 그룹에서 온 단계를 양식의 결재선에 놓는다. 그룹은 「지정」 자리만 대신하고 「고정」 승인자는 제자리에 남는다.
 * 지정 자리가 없으면 고정 단계 앞에 놓는다. 고정 승인자가 그룹에도 있으면 고정 단계 한 번만 결재한다.
 * 화면(frontend utils/approvalGroupLine.ts)과 같은 규칙이다.
 * @param {object[]} line 양식의 결재선(getApprovalLineSteps)
 * @param {object[]} steps 그룹의 단계
 */
export const placeGroupSteps = (line, steps) => {
  const fixed = line.filter((s) => s.mode === "fixed");
  const fixedIds = new Set(fixed.map((s) => String(s.approver?.userId || "")));
  const before = Math.max(line.findIndex((s) => s.mode === "pick"), 0);
  const own = steps.filter((s) => !fixedIds.has(String(s.approver?.userId)));
  return [...fixed.slice(0, before), ...own, ...fixed.slice(before)].map((s, order) => ({ ...s, order }));
};
