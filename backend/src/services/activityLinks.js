/**
 * 활동 초안의 문항끼리 잇는 두 가지: 앞 답에 따라 보이는 문항(displayCondition)과 자리가 정해진 문항(duplicateCheck, 화면의 「신청 방식」).
 * 모델은 문항의 id를 모르므로 이름과 보기 글로 적고, 여기서 저장하는 꼴로 바꾼다. 짝이 맞지 않으면 버린다: 늘 보이는 문항이 안 보이는 문항보다 낫다.
 */
const CHOICES = new Set(["radio", "select", "multiSelect"]);
/** 자리를 셀 수 있는 문항. 화면의 signupRule.ts PICKABLE_TYPES와 같다. */
const SEATED = new Set([...CHOICES, "date", "multiDate", "time", "text", "number"]);
const SEATS_MAX = 1000;

const same = (text) => String(text ?? "").replace(/\s+/g, "");

export const ACTIVITY_LINK_RULE = `
- 앞의 답에 따라 어떤 사람에게만 물을 문항이면 그 문항에 "showWhen": {"label": "앞 문항의 label 그대로", "value": "그 문항의 보기 글 그대로"}를 넣으세요. 앞 문항은 select/radio/multiSelect만 됩니다.
- 고른 것마다 받을 수 있는 수가 정해져 있으면(선착순, 정원, 자리 예약) 그 문항에 "seats": 받을 수를 넣으세요. 찬 것은 더 고를 수 없게 됩니다. 날짜와 시각처럼 여러 문항을 묶어 한 자리로 셀 때는 묶을 문항마다 같은 수를 넣으세요. 교사가 수를 말하지 않았거나 추첨이면 넣지 않습니다.`;

const conditionOf = (wanted, before) => {
  if (!wanted || typeof wanted !== "object") return null;
  const target = before.find(({ label, type }) => CHOICES.has(type) && same(label) === same(wanted.label));
  const value = target?.options.find((option) => same(option) === same(wanted.value));
  if (!value) return null;
  return { enabled: true, logic: "and", conditions: [{ fieldId: String(target._id), operator: target.type === "multiSelect" ? "contains" : "equals", value }] };
};

/**
 * @param {object[]} fields 정리한 문항
 * @param {Map<object, object>} rawOf 정리한 문항 → 모델이 적은 문항
 */
export const linkActivityFields = (fields, rawOf) => {
  fields.forEach((field, at) => {
    if (field.permission === "owner") return;
    const raw = rawOf.get(field) || {};
    const condition = conditionOf(raw.showWhen, fields.slice(0, at));
    if (condition) field.displayCondition = condition;
    const seats = Math.floor(Number(raw.seats));
    if (SEATED.has(field.type) && seats >= 1 && seats <= SEATS_MAX) field.duplicateCheck = { enabled: true, mode: "free", allowedCount: seats };
  });
  return fields;
};

/** 다듬을 때 모델에게 보일 지금 문항. 저장 꼴의 이음을 모델이 쓰는 말로 바꾼다: 그대로 두면 답에 옮겨 적지 못해 다듬을 때마다 사라졌다. */
export const describeActivityLinks = (fields) => {
  const list = Array.isArray(fields) ? fields : [];
  const nameOf = new Map(list.map((field) => [String(field?._id || ""), field?.label]));
  return list.map((field) => {
    const { displayCondition, duplicateCheck, ...rest } = field || {};
    const [one, ...more] = displayCondition?.enabled ? displayCondition.conditions || [] : [];
    const label = one && !more.length && ["equals", "contains"].includes(one.operator) ? nameOf.get(String(one.fieldId)) : "";
    const seated = duplicateCheck?.enabled && duplicateCheck.mode !== "preRegistration";
    return {
      ...rest,
      ...(displayCondition && !label && { displayCondition }),
      ...(label && { showWhen: { label, value: one.value } }),
      ...(duplicateCheck && !seated && { duplicateCheck }),
      ...(seated && { seats: Number(duplicateCheck.allowedCount) || 1 }),
    };
  });
};
