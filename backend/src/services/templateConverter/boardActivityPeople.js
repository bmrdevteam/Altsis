/**
 * 보드 활동 템플릿의 「학원 안 사람 정보」(#2778 후속).
 *
 * 템플릿 본문(payload)에는 사람이 없다. 그러면 같은 학원에서 같은 결재선을 되풀이해 쓸 때마다 결재자를 다시 지정해야 하므로,
 * 본문과 따로 사람 정보만 모아 두었다가(collect) 같은 학원에서 적용할 때 본문에 되살린다(restore).
 * 이 값은 학원 밖으로 나가는 본문에 섞이지 않는다 — 템플릿 문서의 별도 칸(Template.localPeople)에만 둔다.
 * 자리는 칸 id와 결재 단계의 순번, 결재 그룹 id로 가리킨다. DB를 읽거나 쓰지 않는다.
 */
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const plainOf = (value) => JSON.parse(JSON.stringify(value ?? null));
const personOf = (raw) => (isRecord(raw) && raw.userId ? { user: String(raw.user || ""), userId: String(raw.userId), userName: String(raw.userName || "") } : null);
const peopleOf = (list) => (Array.isArray(list) ? list.map(personOf).filter(Boolean) : []);

/**
 * 저장된 활동에서 결재자·회람 대상·결재 그룹 구성원만 모은다.
 * @param {object} form AltForm 문서 또는 lean 객체
 * @returns {{ fields: Record<string, { approvers?: Record<string, object>, lineReaders?: object[], readers?: object[] }>, groups: Record<string, { label: string, user: object }[]> } | null} 사람이 하나도 없으면 null
 */
export const collectBoardActivityPeople = (form) => {
  const source = plainOf(form);
  if (!isRecord(source)) return null;
  const fields = {};
  for (const field of source.fields || []) {
    if (!isRecord(field) || field._id == null) continue;
    const entry = {};
    const approvers = {};
    (field.approvalLine?.steps || []).forEach((step, index) => {
      const person = personOf(step?.approver);
      if (person) approvers[index] = person;
    });
    if (Object.keys(approvers).length > 0) entry.approvers = approvers;
    const lineReaders = peopleOf(field.approvalLine?.circulation?.users);
    if (lineReaders.length > 0) entry.lineReaders = lineReaders;
    const readers = peopleOf(field.circulation?.users);
    if (readers.length > 0) entry.readers = readers;
    if (Object.keys(entry).length > 0) fields[String(field._id)] = entry;
  }
  const groups = {};
  for (const group of source.approvalGroups || []) {
    const members = (Array.isArray(group?.members) ? group.members : [])
      .map((member) => ({ label: String(member?.label || ""), user: personOf(member?.user) }))
      .filter((member) => member.user);
    if (group?.id && members.length > 0) groups[String(group.id)] = members;
  }
  return Object.keys(fields).length > 0 || Object.keys(groups).length > 0 ? { fields, groups } : null;
};

/** 모아 둔 사람의 계정 번호 목록(겹침 없이). 적용할 때 아직 학원에 있는 계정인지 찾는 데 쓴다. */
export const peopleUserIds = (people) => {
  const ids = new Set();
  const add = (person) => person?.user && ids.add(String(person.user));
  for (const entry of Object.values(people?.fields || {})) {
    Object.values(entry.approvers || {}).forEach(add);
    (entry.lineReaders || []).forEach(add);
    (entry.readers || []).forEach(add);
  }
  for (const members of Object.values(people?.groups || {})) members.forEach((member) => add(member.user));
  return [...ids];
};

/**
 * 템플릿 본문에 사람 정보를 되살린다. 본문은 고치지 않고 새 값을 돌려준다.
 * @param {object} portable 템플릿 본문(칸 id가 실려 있다)
 * @param {object|null} people collectBoardActivityPeople의 결과
 * @param {(person: object) => object|null} current 지금도 학원에 있는 계정이면 지금의 사람 정보, 아니면 null
 * @returns {{ portable: object, restored: number, missing: number }} missing: 계정이 없어 되살리지 못한 자리 수
 */
export const restoreBoardActivityPeople = (portable, people, current) => {
  const count = { restored: 0, missing: 0 };
  if (!isRecord(portable) || !isRecord(people)) return { portable, ...count };
  const revive = (person) => {
    const found = current(person);
    count[found ? "restored" : "missing"] += 1;
    return found;
  };
  const reviveAll = (list) => list.map(revive).filter(Boolean);

  const fields = (portable.fields || []).map((field) => {
    const entry = isRecord(field) ? people.fields?.[String(field._id)] : null;
    if (!entry) return field;
    const next = { ...field };
    if (isRecord(next.approvalLine)) {
      next.approvalLine = { ...next.approvalLine };
      if (entry.approvers && Array.isArray(next.approvalLine.steps)) {
        next.approvalLine.steps = next.approvalLine.steps.map((step, index) => {
          const approver = entry.approvers[index] ? revive(entry.approvers[index]) : null;
          return approver ? { ...step, approver } : step;
        });
      }
      if (entry.lineReaders && isRecord(next.approvalLine.circulation)) {
        next.approvalLine.circulation = { ...next.approvalLine.circulation, users: reviveAll(entry.lineReaders) };
      }
    }
    if (entry.readers && isRecord(next.circulation)) next.circulation = { ...next.circulation, users: reviveAll(entry.readers) };
    return next;
  });

  const approvalGroups = (portable.approvalGroups || []).map((group) => {
    const members = isRecord(group) ? people.groups?.[String(group.id)] : null;
    if (!members) return group;
    return { ...group, members: members.map((member) => ({ label: member.label, user: revive(member.user) })).filter((member) => member.user) };
  });

  return { portable: { ...portable, fields, approvalGroups }, ...count };
};
