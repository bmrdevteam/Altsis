/**
 * 학교가 「AI에 보내지 않기」로 둔 기록 항목(School.formArchive[].keepFromAi).
 *
 * 상담이나 건강처럼 AI 회사로 나가면 안 되는 항목을 학교 관리자가 기록 양식에서 막아 둔다.
 * 막은 항목은 사람의 보기 권한과 상관없이 Alter가 읽지도, 세지도, 쓰지도 않는다. 기록을 AI로 가져가는
 * 모든 길(학생 기록 읽기·세기, 학사 검색, 초안, 저장·지우기 카드, 화면 문맥, 목표)이 이 판정 하나를 쓴다.
 * 항목 이름과 칸 이름은 학생 자료가 아니라 막지 않는다. 값이 없으면(예전 항목) 보낸다.
 */
export const isKeptFromAi = (item) => item?.keepFromAi === true;

/** 이름이 label인 항목이 막혀 있는지. */
export const isLabelKeptFromAi = (formArchive, label) =>
  (Array.isArray(formArchive) ? formArchive : []).some((item) => item?.label === label && isKeptFromAi(item));

/** 막힌 항목을 물었을 때 모델이 읽는 까닭. */
export const keptFromAiText = (labels) =>
  `${[labels].flat().map((label) => `「${label}」`).join(", ")}: 학교가 AI에 보내지 않기로 한 기록 항목이라 AI가 읽거나 쓰지 않습니다. 기록 화면에서 직접 보고 고칠 수 있고, 바꾸는 것은 학교 관리자가 기록 양식에서 합니다.`;

/** 기록 양식을 통째로 저장할 때, 이 값을 모르고 보낸 항목은 저장된 값을 이어 받는다(막아 둔 것이 저절로 풀리지 않게). */
export const withKeptFlags = (next, saved) =>
  next.map((item) => (item && item.keepFromAi === undefined && isLabelKeptFromAi(saved, item.label) ? { ...item, keepFromAi: true } : item));

/**
 * 문서함(출력 양식)이 보낸 글에 막힌 항목이 들었는지. 화면은 값을 실은 기록 항목의 이름(archiveLabels)을 함께 보낸다.
 * 이름을 보내지 않는 화면(배포 전에 열어 둔 창)은 막힌 항목이 있는 학교에서 든 것으로 본다.
 */
const docsHoldKept = (context, formArchive) => {
  const kept = (Array.isArray(formArchive) ? formArchive : []).filter(isKeptFromAi).map((item) => item.label);
  if (!kept.length) return false;
  const holds = (labels) => !Array.isArray(labels) || labels.some((label) => kept.includes(label));
  return (Boolean(context.chatSnapshot) && holds(context.chatSnapshot.archiveLabels)) || (Boolean(context.documentText) && holds(context.archiveLabels));
};

/** 화면이 함께 보낸 기록이 막힌 항목의 것이면 값(표 줄·화면 요약·글)을 뺀다. 어느 화면인지만 남긴다. */
export const withoutKeptRecords = (context, school) => {
  if (context?.pageType === "docs") {
    if (!docsHoldKept(context, school?.formArchive)) return context;
    const { chatSnapshot, documentText, fieldNames, ...rest } = context; // sourceText는 사용자가 붙인 파일이라 둔다
    return rest;
  }
  if (context?.pageType !== "archive" || !isLabelKeptFromAi(school?.formArchive, context.archiveLabel || context.label)) return context;
  const { rows, chatSnapshot, sourceText, ...rest } = context;
  return rest;
};
