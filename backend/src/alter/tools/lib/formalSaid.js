/**
 * 결재자는 사용자가 정한다. 모델이 넘긴 결재자·묶음을 사용자 말에 비추어 고른다. No DB.
 *
 * 2026-12-26 forms 측정에서 셋이 드러났다. ① 결재자를 말하지 않았는데 묶음 하나를 골라 카드를 냈다. ② 말한 두 사람이 든 묶음을 골라
 * 양식의 고정 결재자(교장)가 결재선에서 빠졌다. ③ 「교감은 한마루로 바꿔 줘」에 문서의 교감 자리만 바꿔, 글은 한마루인데 결재는 앞 사람에게 갔다.
 */
import { mapSlotFillsToValues, resolveDocResponseSlots } from "../../../services/formResponseSlots.js";
import { findPerson } from "../../../services/formResponsePeople.js";
import { respondentFields } from "./responseAnswers.js";
import { findGroup, groupsOf, nameOf, pickSteps, stepAt } from "./formalPeople.js";

const squash = (text) => String(text || "").replace(/\s+/g, "");

/** 문서의 사람 자리(부장·교감·담당자)에 쓴 값을 떼어 낸다. 결재 단계면 그 단계의 결재자로 본다. 글에는 코드가 결재선대로 넣는다. */
const takePeople = (form, entries, steps) => {
  const slots = respondentFields(form).filter((field) => field.type === "docResponse").flatMap((field) => resolveDocResponseSlots(String(field.content || field.template || "")));
  const people = [];
  const document = entries.filter((one) => {
    const at = mapSlotFillsToValues(slots, [{ key: one.slot, value: one.value }]).findIndex(Boolean);
    if (at < 0 || slots[at].kind !== "person") return true;
    const step = stepAt(steps, slots[at].name || slots[at].label);
    if (step) people.push({ step: step.label, person: one.value.trim() });
    return false;
  });
  return { document, people };
};

/** 넘긴 결재자가 모두 한 묶음의 사람이고, 사용자는 그 이름들이 아니라 묶음 이름을 말했으면 그 묶음 이름. */
const groupOfApprovers = (form, approvers = [], { heard, candidates }) => {
  const people = approvers.map((one) => findPerson(candidates, one.person));
  if (!heard || !people.length || people.some((one) => !one || heard.includes(squash(nameOf(one))))) return "";
  const inside = (group) => people.every((one) => group.members.some((member) => String(member.user?.userId) === String(one.userId)));
  return groupsOf(form, "approver").find((group) => heard.includes(squash(group.title)) && inside(group))?.title || "";
};

/**
 * @param {object} form
 * @param {object} data 도구 입력
 * @param {{ said: string, candidates: object[], last?: object[]|null, before?: object|null }} facts
 *   said: 사용자 말과 대화. last: 지난번 내 결재선. before: 고치는 중인 카드의 입력(이미 사용자에게 보인 결재자)
 * @returns {{ data?: object, error?: string }}
 */
export const settlePeople = (form, data, { said, candidates, last = null, before = null }) => {
  const field = respondentFields(form).find((one) => one.type === "approval");
  if (!field) return { data };
  const heard = squash(said);
  const picks = pickSteps(field);
  // 묶음 이름을 말했는데 그 묶음의 사람들을 하나씩 넘겼으면 묶음으로 본다(말하지 않은 결재자로 되물었다, forms tf-circulation).
  const spelledOut = data.approvalGroup ? "" : groupOfApprovers(form, data.approvers, { heard, candidates });
  const groupName = data.approvalGroup || spelledOut;
  let group = groupName ? findGroup(form, "approver", groupName) : null;
  const keepGroup = !heard || !group || heard.includes(squash(group.title)) || squash(before?.approvalGroup) === squash(group.title);
  const { document, people } = takePeople(form, data.document || [], group && keepGroup ? group.members : picks);
  const approvers = spelledOut ? [] : [...(data.approvers || [])];
  const has = (step) => approvers.some((one, i) => (one.step ? stepAt(picks, one.step) : picks[i]) === step);
  const put = (one) => {
    const step = stepAt(picks, one.step);
    const at = approvers.findIndex((each, i) => step && (each.step ? stepAt(picks, each.step) : picks[i]) === step);
    // 이번 말에 나온 이름이 앞 카드에서 가져온 이름을 이긴다.
    if (at < 0) approvers.push(one);
    else if (heard.includes(squash(one.person)) && !heard.includes(squash(nameOf(findPerson(candidates, approvers[at].person)) || approvers[at].person))) approvers[at] = one;
  };
  people.forEach(put);
  if (!keepGroup) {
    for (const member of group.members) {
      const step = stepAt(picks, member.label);
      if (step && !has(step) && heard.includes(squash(nameOf(member.user)))) approvers.push({ step: step.label, person: nameOf(member.user) });
    }
    group = null;
  }
  const known = new Set([...(group ? group.members.map((member) => member.user?.userId) : []), ...(last || []).map((step) => step.approver?.userId), ...(before?.approvers || []).map((one) => findPerson(candidates, one.person)?.userId)].filter(Boolean).map(String));
  const unsaid = !heard ? [] : approvers.filter((one) => {
    const person = findPerson(candidates, one.person);
    return person && !known.has(String(person.userId)) && !heard.includes(squash(nameOf(person))) && !heard.includes(squash(person.userId));
  });
  if (unsaid.length) {
    return { error: `사용자가 말하지 않은 결재자입니다: ${unsaid.map((one) => `${one.step ? `${one.step} ` : ""}${one.person}`).join(", ")}. 결재자는 대신 정하지 말고 단계(${picks.map((step) => step.label).join(", ")})마다 누구로 할지 ask_user로 한 번에 물으세요(내용은 준비됐다고 알리세요).` };
  }
  return { data: { ...data, document, approvers: approvers.length ? approvers : undefined, approvalGroup: keepGroup && groupName ? groupName : undefined } };
};
