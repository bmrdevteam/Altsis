/**
 * 꾸러미 적용 계획(#2791): 대상 학교·학기의 지금 상태를 보고 「들어갈 것 / 건너뛸 것」을 정한다.
 * DB를 읽지도 쓰지도 않는다 — 미리 보기와 적용이 같은 계획을 쓰도록 셈만 따로 두었다(읽기·쓰기는 templatePack.js).
 *
 * 원칙: 이미 있는 것은 덮어쓰지 않는다.
 *  - 같은 이름의 기록 양식·평가 항목이 있으면 건너뛴다(있는 항목의 칸은 손대지 않는다 → 학생 값이 든 칸이 바뀌지 않는다).
 *  - 양식(시간표·강의계획서·출력)은 학원 공용이라 같은 학원의 다른 학교에 적용하면 이름이 늘 겹친다.
 *    같은 이름에 내용까지 같으면 건너뛰고(그 양식을 학기에 지정한다), 내용이 다르면 있는 양식은 두고
 *    「이름 (학교 이름)」으로 새로 만든다 — 출력 양식은 경로의 학교 아이디가 학교마다 달라 이 경우다. 그 이름도 있으면 건너뛴다.
 *  - 휴지통에 같은 이름의 기록 양식이 있으면 건너뛴다(그 이름에는 학생 값이 남아 있을 수 있다).
 *  - 값이 든 학기의 평가 항목·시간표·강의계획서는 화면의 저장과 같이 잠긴 것으로 보고 건너뛴다.
 *  - 학기에 이미 지정된 시간표·강의계획서 양식은 바꾸지 않는다.
 */
import { EVALUATION_ITEM, PACK_PARTS, RECORD_FORM } from "../constants/templates.js";

/** 건너뛰는 까닭. 화면 문구 사전(`admin:forms.pack.reason.<값>`)의 키다. */
export const SKIP_REASONS = Object.freeze({
  EXISTS: "exists",
  IN_TRASH: "inTrash",
  NO_SEASON: "noSeason",
  HAS_DATA: "hasData",
  ASSIGNED: "assigned",
  NOT_CREATED: "notCreated",
});

/** 학기에 지정하는 갈래: 양식 종류 → { 계획의 갈래 이름, 학기의 칸, 값이 있는지 보는 열쇠 } */
export const SEASON_FORM_PARTS = Object.freeze({
  timetable: Object.freeze({ part: "seasonTimetable", field: "formTimetable", usage: "timetable" }),
  syllabus: Object.freeze({ part: "seasonSyllabus", field: "formSyllabus", usage: "syllabus" }),
});

/** 같은 이름의 다른 양식이 있을 때 붙이는 이름. 어느 학교에 맞춘 양식인지 드러난다. */
export const packFormAltTitle = (title, school) => `${title} (${school.schoolName || school.schoolId || ""})`;

/** 키 순서와 무관하게 같은 내용인지 본다. */
const canonical = (value) =>
  JSON.stringify(value, (_key, inner) =>
    inner && typeof inner === "object" && !Array.isArray(inner) ? Object.fromEntries(Object.keys(inner).sort().map((key) => [key, inner[key]])) : inner
  );

const add = (part, name) => ({ part, name, action: "add" });
const skip = (part, name, reason) => ({ part, name, action: "skip", reason });

/** 고른 갈래만. 고르지 않았으면 전부. 모르는 갈래가 섞였으면 null. */
export const partsOf = (asked) => {
  if (asked === undefined || asked === null) return [...PACK_PARTS];
  if (!Array.isArray(asked) || asked.some((part) => !PACK_PARTS.includes(part))) return null;
  return PACK_PARTS.filter((part) => asked.includes(part));
};

const hasAssignedForm = (form) => Array.isArray(form?.data) && form.data.length > 0;

/**
 * @param {object} input
 * @param {{ formArchive: object[], formEvaluation: object[], forms: object[] }} input.values 변환기(importPack)가 준 값
 * @param {string[]} input.parts 적용할 갈래(partsOf의 결과)
 * @param {{ formArchive?: object[], deletedFormArchive?: object[] }} input.school 대상 학교
 * @param {{ formEvaluation?: object[], formTimetable?: object, formSyllabus?: object } | null} input.season 고른 학기. 없으면 null
 * @param {{ type: string, title: string, data: object[] }[]} input.existingForms 이름이 겹칠 수 있는 기존 양식(변환기로 정리한 본문)
 * @param {{ evaluation?: boolean, timetable?: boolean, syllabus?: boolean }} input.usage 그 학기에 값이 있는지
 * @returns {{ part: string, name: string, action: "add"|"skip", reason?: string, from?: string }[]} 들어가는 순서대로.
 *   from은 꾸러미 안의 이름과 다른 이름으로 만들 때의 원래 이름이다
 */
export const planPackApply = ({ values, parts, school, season, existingForms, usage = {} }) => {
  const items = [];

  if (parts.includes(RECORD_FORM)) {
    const live = new Set((school.formArchive || []).map((item) => item.label));
    const trashed = new Set((school.deletedFormArchive || []).map((item) => item.label));
    for (const { label } of values.formArchive) {
      if (live.has(label)) items.push(skip(RECORD_FORM, label, SKIP_REASONS.EXISTS));
      else if (trashed.has(label)) items.push(skip(RECORD_FORM, label, SKIP_REASONS.IN_TRASH));
      else items.push(add(RECORD_FORM, label));
    }
  }

  if (parts.includes(EVALUATION_ITEM)) {
    const live = new Set((season?.formEvaluation || []).map((item) => item.label));
    for (const { label } of values.formEvaluation) {
      if (!season) items.push(skip(EVALUATION_ITEM, label, SKIP_REASONS.NO_SEASON));
      else if (live.has(label)) items.push(skip(EVALUATION_ITEM, label, SKIP_REASONS.EXISTS));
      else if (usage.evaluation) items.push(skip(EVALUATION_ITEM, label, SKIP_REASONS.HAS_DATA));
      else items.push(add(EVALUATION_ITEM, label));
    }
  }

  const existing = new Map(existingForms.map((form) => [`${form.type}//${form.title}`, form]));
  /** 양식 하나를 어떤 이름으로 넣을지. usable: 그 이름의 양식을 학기에 지정해도 되는지(새로 만들거나, 내용이 같은 양식이 있다). */
  const placeForm = (form) => {
    const sameAs = (title) => {
      const found = existing.get(`${form.type}//${title}`);
      return found ? canonical(found.data) === canonical(form.data) : null;
    };
    const asIs = sameAs(form.title);
    if (asIs === null) return { title: form.title, action: "add", usable: true };
    if (asIs) return { title: form.title, action: "skip", usable: true };
    const alt = packFormAltTitle(form.title, school);
    const asAlt = sameAs(alt);
    return asAlt === null ? { title: alt, action: "add", usable: true } : { title: alt, action: "skip", usable: asAlt };
  };

  const planForms = (type) => {
    if (!parts.includes(type)) return;
    const placed = values.forms.filter((form) => form.type === type).map((form) => ({ form, ...placeForm(form) }));
    for (const { form, title, action } of placed) {
      items.push({ ...(action === "add" ? add(type, title) : skip(type, title, SKIP_REASONS.EXISTS)), ...(title === form.title ? {} : { from: form.title }) });
    }
    const assign = SEASON_FORM_PARTS[type];
    if (!assign || placed.length === 0) return;
    // 학기에는 양식 하나만 지정된다: 꾸러미에 든 그 종류의 첫 양식.
    const [first] = placed;
    const reason = !season
      ? SKIP_REASONS.NO_SEASON
      : !first.usable
        ? SKIP_REASONS.NOT_CREATED
        : usage[assign.usage]
          ? SKIP_REASONS.HAS_DATA
          : hasAssignedForm(season[assign.field])
            ? SKIP_REASONS.ASSIGNED
            : null;
    items.push(reason ? skip(assign.part, first.title, reason) : add(assign.part, first.title));
  };
  planForms("timetable");
  planForms("syllabus");
  planForms("print");

  return items;
};
