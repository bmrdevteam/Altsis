/** 결재받는 글(기안·품의·내부결재)을 말하는 낱말. 기안 쓰기 갈래(skills/work/filingSkill.js)와 낼 양식 고르기(find_my_form)가 같이 쓴다. */
export const FILING_WORD_RE = /기안|품의|내부\s*결재/;

const FAMILY = "보호자";
/** 보호자가 확인하는 칸이 있는 양식은 학생이 내는 것이다. 교사의 기안을 여기에 넣지 않는다. */
export const isFamilyForm = (form) => (form?.fields || []).some((field) => String(field?.label || "").includes(FAMILY));
