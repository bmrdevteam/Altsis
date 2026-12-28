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

/** 「부장은 이바다」·「교감 결재는 한마루로」처럼 단계 이름 뒤 네 글자 안에 이어 말한 결재 후보. */
const GAP = 4;
const CUT = /[,→·/|(]/;
const saidFor = (step, text, candidates) => {
  const names = candidates.map((one) => ({ one, name: squash(nameOf(one)) })).filter(({ name }) => name.length > 1);
  for (const label of String(step.label).split(/[·/,]/).map(squash).filter(Boolean)) {
    for (let at = text.lastIndexOf(label); at >= 0; at = at ? text.lastIndexOf(label, at - 1) : -1) {
      const after = text.slice(at + label.length);
      const next = names.find(({ name }) => {
        const gap = after.indexOf(name);
        return gap >= 0 && gap <= GAP && !CUT.test(after.slice(0, gap));
      });
      // 「이바다 부장 정나무 교감」은 이름이 앞에 온다. 앞뒤에 다 이름이 있으면 어느 쪽인지 몰라 넣지 않는다.
      const prev = names.find(({ name }) => text.slice(0, at).endsWith(name));
      if (next || prev) return next && prev ? null : (next || prev).one;
    }
  }
  return null;
};
/**
 * 사용자가 말했는데 모델이 다시 부르며 빠뜨린 결재자. 「부장은 이바다, 교감은 정나무로」라고 했는데 카드가 미지정으로 나왔다(2026-12-29 forms20 tf-recalc).
 * 이번 말에 나온 단계는 이번 말만 본다. 한 사람이 두 단계에 걸리면 어느 쪽인지 몰라 넣지 않는다.
 */
const leftOutOf = (open, { now, heard, candidates }) => {
  const found = open.map((step) => {
    const inNow = String(step.label).split(/[·/,]/).map(squash).some((label) => label && now.includes(label));
    return { step: step.label, person: saidFor(step, inNow ? now : heard, candidates)?.userId };
  }).filter((one) => one.person);
  return found.filter((one) => found.filter((other) => other.person === one.person).length === 1).map((one) => ({ ...one, person: String(one.person) }));
};

/**
 * @param {object} form
 * @param {object} data 도구 입력
 * @param {{ said: string, now?: string, told?: string, candidates: object[], last?: object[]|null, before?: object|null }} facts
 *   said: 사용자 말과 대화. now: 이번 말. told: 사용자가 한 말만(Alter의 앞 답은 뺀다). last: 지난번 내 결재선. before: 고치는 중인 카드의 입력(이미 사용자에게 보인 결재자)
 * @returns {{ data: object }}
 */
export const settlePeople = (form, data, { said, now = said, told = said, candidates, last = null, before = null }) => {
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
  if (!group && heard) approvers.push(...leftOutOf(picks.filter((step) => !has(step)), { now: squash(now), heard: squash(told), candidates }));
  const known = new Set([...(group ? group.members.map((member) => member.user?.userId) : []), ...(last || []).map((step) => step.approver?.userId), ...(before?.approvers || []).map((one) => findPerson(candidates, one.person)?.userId)].filter(Boolean).map(String));
  const unsaid = !heard ? [] : approvers.filter((one) => {
    const person = findPerson(candidates, one.person);
    return person && !known.has(String(person.userId)) && !heard.includes(squash(nameOf(person))) && !heard.includes(squash(person.userId));
  });
  // 대신 정한 결재자는 넣지 않고 비워 둔다. 비운 단계가 있으면 임시 저장 카드가 되고, 누구로 할지는 카드와 함께 묻는다(formalResponse.js).
  const kept = approvers.filter((one) => !unsaid.includes(one));
  return { data: { ...data, document, approvers: kept.length ? kept : undefined, approvalGroup: keepGroup && groupName ? groupName : undefined } };
};
