/**
 * 출력 양식의 자료 연결이 같은 꾸러미의 기록 양식·칸·평가 항목 이름과 맞는지 본다(#2809).
 * 문서 그리기(frontend/src/editor/parser/blocks/ParsedTableBlock.tsx)가 읽는 방식 그대로 본다:
 *  - 반복 없는 표의 자료 칸: 경로 전체로 읽는다 → 한 벌 기록 양식(dataType "object")의 칸이어야 한다.
 *  - 반복하는 표의 자료 칸: 경로의 마지막 조각만 쓴다 → 그 표가 반복하는 자료(같은 기록 양식, 또는 평가)의 칸이어야 한다.
 *  - 조건·정렬의 `by`와 칸 조건의 `cell`은 반복하는 자료의 칸 이름이다.
 * 꾸러미에 없는 이름(학기 이름, 교과 머리)은 대상 학교의 설정이라, 써도 되는 것을 부르는 쪽이 준다.
 * DB를 읽거나 쓰지 않는다.
 */
import { SCHOOL_ID_PLACEHOLDER } from "./constants.js";

const RUNNING_TOTAL = "[누계합산]";
const TOTAL = "[합산]";
/** 평가 줄에 늘 있는 칸(backend/src/utils/docData.js groupEvaluationRows) */
const EVALUATION_BUILT_IN = Object.freeze(["학년도", "학년"]);
const BY_YEAR = "연도별";
const CREDIT = "단위수";

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** 발급할 때 시스템이 채우는 자리(services/docIssueInfo.js의 ISSUE_FIELDS)와 서명 */
const ISSUE = /^\{\{schoolId\}\}\/\/issue\/\/(no|school|date|dateDot|dateEn|year|month|day|sign\/\/[^/]+)$/;

/** 경로를 자리표시·갈래·나머지로 가른다. 자리표시로 시작하지 않으면 null. */
const partsOf = (path) => {
  const [school, section, ...rest] = String(path ?? "").split("//");
  return school === SCHOOL_ID_PLACEHOLDER && (section === "archive" || section === "evaluation") ? { section, rest } : null;
};

/** 기록 양식의 칸 이름으로 쓸 수 있는 것: 칸 이름, 합산을 켠 칸의 `[합산]`, 누계를 켠 칸의 `[누계합산]`. */
const recordKeysOf = (form) =>
  new Set((form.fields || []).flatMap((field) => [field.label, ...(field.total ? [`${field.label}${TOTAL}`] : []), ...(field.runningTotal ? [`${field.label}${RUNNING_TOTAL}`] : [])]));

/** 평가 줄의 칸 이름으로 쓸 수 있는 것. */
const evaluationKeysOf = (items, { terms, subjectHeads }) =>
  new Set([
    ...EVALUATION_BUILT_IN,
    ...subjectHeads,
    ...terms.flatMap((term) => [`${term}/${CREDIT}`, `${term}/${CREDIT}${TOTAL}`]),
    ...items.flatMap((item) => (item.combineBy === "year" ? [`${BY_YEAR}/${item.label}`] : terms.map((term) => `${term}/${item.label}`))),
  ]);

/**
 * 출력 양식 하나의 어긋난 자료 연결을 찾는다.
 * @param {{ title: string, data: object[] }} form 출력 양식(템플릿 본문: 학교 아이디는 자리표시)
 * @param {{ formArchive?: object[], formEvaluation?: object[] }} pack 같은 꾸러미의 기록 양식·평가 항목
 * @param {{ terms: string[], subjectHeads: string[] }} school 꾸러미 밖에서 오는 이름: 학기 이름, 교과 머리
 * @returns {{ problems: string[], used: { records: Set<string>, evaluations: Set<string> } }}
 *   problems가 비면 모두 맞는다. used는 양식이 가리킨 기록 양식 이름과 평가 항목 칸 이름
 */
export const checkPrintLinks = (form, pack, school) => {
  const records = new Map((pack.formArchive || []).map((one) => [one.label, one]));
  const evaluationKeys = evaluationKeysOf(pack.formEvaluation || [], school);
  const problems = [];
  const used = { records: new Set(), evaluations: new Set() };
  const bad = (blockId, what) => problems.push(`${form.title} ${blockId}: ${what}`);

  for (const block of form.data || []) {
    if (!isRecord(block?.data)) continue;
    if (block.type === "chart") {
      bad(block.id, "그래프 블록의 자료 연결은 이 검사가 알지 못한다");
      continue;
    }
    if (block.type !== "table") continue;
    const { dataRepeat, table } = block.data;
    const by = dataRepeat?.by || "";
    const source = by ? partsOf(by) : null;
    /** 반복하는 자료의 칸 이름 목록. 반복이 없으면 null. */
    let repeatKeys = null;
    if (by) {
      if (!source) bad(block.id, `반복 경로를 읽을 수 없다: ${by}`);
      else if (source.section === "evaluation" && source.rest.length === 0) repeatKeys = evaluationKeys;
      else if (source.section === "archive" && source.rest.length === 1 && records.get(source.rest[0])?.dataType === "array") {
        repeatKeys = recordKeysOf(records.get(source.rest[0]));
        used.records.add(source.rest[0]);
      } else bad(block.id, `반복할 수 없는 자료다(여러 줄 기록 양식이나 평가가 아니다): ${by}`);
      if (dataRepeat.index !== (table?.length ?? 0) - 1) bad(block.id, "반복 줄이 표의 마지막 줄이 아니다");
    }
    const noteKey = (key) => {
      if (source?.section === "evaluation") used.evaluations.add(key);
    };

    for (const kind of ["dataFilter", "dataOrFilter", "dataCellFilter", "dataOrder"]) {
      for (const rule of block.data[kind] || []) {
        if (!repeatKeys) bad(block.id, `${kind}: 반복이 없는 표의 조건이다`);
        else if (!repeatKeys.has(rule.by)) bad(block.id, `${kind}: 없는 이름 ${rule.by}`);
        else noteKey(rule.by);
        // 칸 조건은 비울 칸의 이름도 든다. 이름이 어긋나면 비워야 할 값이 그대로 보인다.
        if (kind === "dataCellFilter" && repeatKeys && !repeatKeys.has(rule.cell)) bad(block.id, `${kind}: 비울 칸이 없는 이름 ${rule.cell}`);
      }
    }

    for (const cell of (table || []).flat()) {
      for (const piece of cell?.dataText || []) {
        if (!isRecord(piece) || piece.tag !== "DATA") continue;
        if (!by && ISSUE.test(piece.location)) continue;
        const target = partsOf(piece.location);
        if (!target) {
          bad(block.id, `자료 경로를 읽을 수 없다: ${piece.location}`);
          continue;
        }
        if (by) {
          // 반복 줄은 마지막 조각만 쓰므로, 경로의 앞부분이 반복 경로와 같아야 편집기에 보이는 것과 그려지는 것이 같다.
          const key = target.rest[target.rest.length - 1];
          if (!piece.location.startsWith(`${by}//`) || target.rest.length !== (source?.rest.length ?? 0) + 1) bad(block.id, `반복하는 자료(${by})의 칸이 아니다: ${piece.location}`);
          else if (repeatKeys && !repeatKeys.has(key)) bad(block.id, `없는 이름: ${piece.location}`);
          else noteKey(key);
          continue;
        }
        const [label, field] = target.rest;
        const record = target.section === "archive" && target.rest.length === 2 ? records.get(label) : null;
        if (!record) bad(block.id, `없는 기록 양식이거나 반복 없이 읽을 수 없는 경로다: ${piece.location}`);
        else if (record.dataType !== "object") bad(block.id, `여러 줄 기록 양식은 반복으로만 읽힌다: ${piece.location}`);
        else if (!record.fields.some((one) => one.label === field)) bad(block.id, `없는 칸: ${piece.location}`);
        else used.records.add(label);
      }
    }
  }
  return { problems, used };
};
