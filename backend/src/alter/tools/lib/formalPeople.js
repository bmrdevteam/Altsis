/**
 * 결재·회람 칸에 넣을 사람을 정한다. 값의 꼴은 응답 화면(formResponsePeople.ts·formApprovalGroup.ts)이 내는 꼴과 같다. No DB.
 *
 * 서버는 제출할 때 비어 있는 지정 단계를 말없이 뺀다(아무도 없으면 바로 승인). 그래서 지정하지 않은 단계가 있으면
 * 여기서 멈추고 묻는다.
 */
import { findPerson } from "../../../services/formResponsePeople.js";
import { getApprovalLineSteps, getCirculationConfig } from "../../../utils/approvalLine.js";

const squash = (text) => String(text || "").replace(/[\s「」]/g, "");
export const nameOf = (one) => String(one?.userName || one?.userId || "").trim();
const approverOf = (one) => ({ user: one.user, userId: String(one.userId), userName: nameOf(one) });
export const groupsOf = (form, kind) => (form.approvalGroups || []).filter((group) => (group.kind === "both" || group.kind === kind) && group.members?.length);
export const findGroup = (form, kind, name) => groupsOf(form, kind).find((group) => squash(group.title) === squash(name));

/** 묶음에서 지금 결재 후보가 아닌 사람들. 하나라도 있으면 그 묶음은 고를 수 없다. */
const lostIn = (group, candidates) => group.members.filter((member) => !findPerson(candidates, member.user)).map((member) => nameOf(member.user));

/** 단계 이름으로 단계 찾기: 번호, 이름, 「교감/연구소장」의 한쪽. */
export const stepAt = (picks, said) => {
  const want = squash(said);
  const no = /^\d+$/.test(want) ? Number(want) : 0;
  if (no) return picks[no - 1];
  return picks.find((step) => squash(step.label) === want) || picks.find((step) => String(step.label).split(/[·/,]/).map(squash).includes(want));
};

/** 사용자가 정하는 결재 단계. */
export const pickSteps = (field) => getApprovalLineSteps(field).filter((step) => step.mode === "pick");

/** 결재선 줄: 「부장 이바다 → 교장 박교장(고정)」. */
export const lineText = (steps) => steps.map((step) => `${step.label} ${nameOf(step.approver) || "(미지정)"}`).join(" → ");

/**
 * @param {object} form
 * @param {object} field 결재 칸
 * @param {{ approvers?: Array<{ step?: string, person: string }>, group?: string }} said
 * @param {object[]} candidates 결재 후보
 * @returns {{ error?: string, value?: object, steps?: object[], missing?: string[] }}
 */
export const approvalValue = (form, field, { approvers = [], group = "" }, candidates) => {
  if (group) {
    const hit = findGroup(form, "approver", group);
    if (!hit) return { error: `없는 결재선 묶음입니다: 「${group}」. 있는 묶음: ${groupsOf(form, "approver").map((one) => `「${one.title}」`).join(", ") || "없음"}` };
    // 묶음을 쓰면서 한 자리만 다른 사람으로 말했으면 그 자리만 바꾼다.
    const changed = new Map(approvers.map((one) => [one.step ? stepAt(hit.members, one.step) : null, one.person]));
    const people = hit.members.map((member) => ({ label: member.label, approver: findPerson(candidates, changed.get(member) || member.user) }));
    const lost = hit.members.filter((_, i) => !people[i].approver).map((member) => nameOf(member.user));
    if (lost.length) return { error: `묶음 「${hit.title}」의 ${lost.join(", ")}님은 지금 결재 후보가 아니라 이 묶음을 쓸 수 없습니다. approvalGroup과 approvers 없이 다시 부르면 결재자를 비운 임시 저장 카드가 나오니, 카드와 함께 결재자를 물으세요.` };
    const steps = people.map((one, order) => ({ order, label: one.label || `${order + 1}차 승인`, mode: "pick", approver: one.approver, status: "waiting" }));
    // 묶음은 양식의 결재선을 통째로 대신한다(화면과 같다). 양식에 고정된 결재자가 빠지면 카드에 알린다.
    const dropped = getApprovalLineSteps(field).filter((step) => step.mode === "fixed" && !steps.some((one) => String(one.approver?.userId) === String(step.approver?.userId)));
    return { value: wrap(steps, "group"), steps, missing: [], dropped };
  }
  const line = getApprovalLineSteps(field);
  const picks = line.filter((step) => step.mode === "pick");
  const chosen = new Map();
  for (const [i, one] of approvers.entries()) {
    const step = one.step ? stepAt(picks, one.step) : picks[i];
    if (!step) return { error: `지정할 수 없는 결재 단계입니다: 「${one.step || i + 1}」. 지정 단계: ${picks.map((each) => each.label).join(", ") || "없음"}` };
    const person = findPerson(candidates, one.person);
    if (!person) return { error: `결재 후보에서 「${one.person}」 한 사람을 정하지 못했습니다. 후보: ${candidates.slice(0, 40).map((each) => `${nameOf(each)}(${each.userId})`).join(", ")}` };
    chosen.set(step, approverOf(person));
  }
  const steps = line.map((step) => ({ order: step.order, label: step.label, mode: step.mode, approver: step.mode === "fixed" ? step.approver : chosen.get(step), status: "waiting" }));
  return { value: wrap(steps), steps, missing: steps.filter((step) => !step.approver?.userId).map((step) => step.label) };
};

const wrap = (steps, lineSource) => ({
  version: 2,
  ...(lineSource ? { lineSource } : {}),
  currentStep: 0,
  overallStatus: "pending",
  status: "pending",
  approver: steps.find((step) => step.approver?.userId)?.approver,
  steps,
  circulation: [],
});

/**
 * 회람 칸 값: 사람이나 묶음 이름들. 후보에 없는 이름은 빼고 unknown에 담는다. 회람은 곁들이는 칸인데 틀린 이름 하나마다
 * 기안을 통째로 돌려보내, 첫 품의서가 세 번 만에 카드 없이 끝났다(2026-12-28 #2847 48묶음, 두 번 다).
 */
export const circulationValue = (form, field, said = [], candidates) => {
  const cfg = getCirculationConfig(field);
  if (cfg.mode !== "pick") return { users: [], unknown: cfg.mode === "fixed" ? [...said] : [] };
  const users = [];
  const unknown = [];
  for (const name of said) {
    const group = findGroup(form, "circulation", name);
    const found = group ? group.members.map((member) => findPerson(candidates, member.user)).filter(Boolean) : [findPerson(candidates, name)].filter(Boolean);
    if (!found.length) unknown.push(name);
    for (const one of found) if (!users.some((each) => each.userId === String(one.userId))) users.push(approverOf(one));
  }
  return { users, unknown };
};

const groupText = (group) => `「${group.title}」(${group.members.slice(0, 8).map((member) => [member.label, nameOf(member.user)].filter(Boolean).join(" ")).join(", ")})`;

/** 모델이 읽을 결재선·회람 안내. */
export const peopleGuide = (form, fields, { approval, circulation }, last) => {
  const lines = [];
  for (const field of fields) {
    if (field.type === "approval") {
      const steps = getApprovalLineSteps(field);
      lines.push(`결재선 「${field.label}」: ${steps.map((step) => (step.mode === "fixed" ? `${step.label} ${nameOf(step.approver)}(고정)` : `${step.label}(지정할 자리)`)).join(" → ")}`);
      const all = groupsOf(form, "approver");
      const groups = all.filter((group) => !lostIn(group, approval).length);
      if (all.length > groups.length) lines.push(`지금 쓸 수 없는 묶음(결재 후보가 아닌 사람이 있음, 보기로 내지 마세요): ${all.filter((group) => !groups.includes(group)).map((group) => `「${group.title}」`).join(", ")}`);
      if (groups.length) lines.push(`결재선 묶음(approvalGroup): ${groups.map(groupText).join(" · ")}`);
      if (last?.length) lines.push(`지난번 내 결재선: ${lineText(last)}`);
      lines.push(`결재 후보: ${approval.slice(0, 80).map((one) => `${nameOf(one)}(${one.userId})`).join(", ") || "없음"}`);
    } else if (getCirculationConfig(field).mode === "pick") {
      const groups = groupsOf(form, "circulation");
      lines.push(`회람 「${field.label}」: 사용자가 말했거나 학교 규칙이 이 문서의 회람자를 정했을 때 circulation에 이름이나 묶음${groups.length ? `. 묶음: ${groups.map(groupText).join(" · ")}` : ""}${circulation.length ? "" : " (후보 없음)"}`);
    }
  }
  return lines;
};
