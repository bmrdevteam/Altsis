/**
 * 꾸러미 맞추기(#2808): 꾸러미 본문에 글자로 박힌 학교 말(학기 이름·학년·교과 이름)을 받는 학교의 이름으로 바꿔 쓴다.
 *
 * 받는 학교의 학기 이름이 다르면(「1학기」 ↔ 「1쿼터」) 출력 양식의 평가 칸(`학교//evaluation//1학기/성취도`)이 비고,
 * 학년·교과 이름이 다르면 그 이름을 조건값으로 쓰는 표가 빈다. 이름이 있는 자리는 한 곳(mapPackNames)만 안다 —
 * 찾기(packNames)와 바꿔 쓰기(matchPack)가 같은 자리를 훑으므로, 보여 준 이름과 바뀌는 이름이 어긋나지 않는다.
 *
 * 이름이 있는 자리:
 *  - 학기: 평가 열쇠(`<학기>/<항목>`, `<학기>/단위수`)의 앞 조각. 출력 양식의 자료 칸 경로, 평가를 도는 표·그래프의
 *    조건·정렬·그래프 칸 이름. `연도별/<항목>`은 학기가 아니다. 기록을 도는 표에서는 「학기」 칸의 조건값.
 *  - 학년: 「학년」 칸의 조건값·정렬 순서(평가 행의 「학년」, 기록 양식의 「학년」 칸), 기록 양식 「학년」 칸의 선택지.
 *  - 교과: 평가를 도는 표에서 교과 머리(「교과」「과목」 등 — 평가 열쇠도 정해진 열도 아닌 열)의 조건값·정렬 순서,
 *    기록 양식 「교과」「과목」 칸의 조건값·선택지.
 * 양식 이름·기록 양식 이름·칸 이름·평가 항목 이름은 바꾸지 않는다(겹침 검사와 덮어쓰지 않는 규칙이 이 이름들로 돈다).
 * DB를 읽거나 쓰지 않는다. 받은 본문은 고치지 않고 새 본문을 돌려준다.
 */
import { mapBlockPaths, parseDataPath } from "./adminForm.js";

/** 맞추는 종류. 화면 문구 사전(`common:template.pack.match.kind.<값>`)의 키다. */
export const MATCH_KINDS = Object.freeze(["term", "grade", "subject"]);

/** 평가 행에서 학기가 아닌 앞 조각(utils/docData.js의 BY_YEAR와 같은 글자). */
const BY_YEAR = "연도별";
/** 평가 행의 정해진 열(utils/docData.js groupEvaluationRows). 교과 머리가 아니다. */
const EVALUATION_FIXED = new Set(["id", "학년도", "학년"]);
/** 평가 행에서 학년이 담기는 열. */
const EVALUATION_GRADE = "학년";
/** 기록 양식에서 그 종류의 값을 담는 칸 이름(한국어·영어 화면의 용어, frontend/src/i18n/TERMS.md). */
const FIELD_KIND = new Map([
  ["학기", "term"],
  ["Season", "term"],
  ["학년", "grade"],
  ["Grade", "grade"],
  ["교과", "subject"],
  ["과목", "subject"],
  ["Subject", "subject"],
]);
/** 값을 견주는 조건(값 없이 「비었음」만 보는 조건은 이름이 없다). */
const VALUE_OPERATORS = new Set([undefined, "===", "!=="]);
const FILTER_LISTS = ["dataFilter", "dataOrFilter", "dataCellFilter", "filters"];

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value) => typeof value === "string" && value !== "";
const unique = (list) => [...new Set(list)];

/** 평가 열쇠(`1학기/성취도`)의 학기 조각을 바꾼다. 학기가 없는 열쇠(`연도별/세특`, `교과`)는 그대로다. */
const mapEvaluationKey = (key, name) => {
  if (!isText(key)) return key;
  const cut = key.indexOf("/");
  if (cut <= 0 || key.slice(0, cut) === BY_YEAR) return key;
  return `${name("term", key.slice(0, cut))}${key.slice(cut)}`;
};

/** 표·그래프가 도는 자료의 갈래에 따라, 열 이름을 어떻게 바꾸고 그 열의 값이 어떤 종류인지. */
const columnsOf = (section, name) => {
  if (section === "evaluation") {
    return {
      key: (by) => mapEvaluationKey(by, name),
      kind: (by) => (!isText(by) ? null : by === EVALUATION_GRADE ? "grade" : by.includes("/") || EVALUATION_FIXED.has(by) ? null : "subject"),
    };
  }
  return { key: (by) => by, kind: (by) => (section === "archive" ? (FIELD_KIND.get(by) ?? null) : null) };
};

/** 출력 양식의 블록 하나. */
const mapBlock = (block, name) => {
  if (!isRecord(block) || !isRecord(block.data)) return block;
  // 자료 칸의 경로: 평가 칸의 학기 조각. 반복하지 않는 표의 칸도 여기서 잡힌다.
  const withPaths = mapBlockPaths(block, (path) => {
    const parsed = parseDataPath(path);
    return parsed?.section === "evaluation" && parsed.rest ? `${parsed.school}//evaluation//${mapEvaluationKey(parsed.rest, name)}` : path;
  });
  const data = { ...withPaths.data };
  const source = parseDataPath(block.type === "chart" ? data.source : data.dataRepeat?.by);
  const columns = columnsOf(source?.section, name);

  for (const list of FILTER_LISTS) {
    if (!Array.isArray(data[list])) continue;
    data[list] = data[list].map((filter) => {
      if (!isRecord(filter)) return filter;
      const kind = VALUE_OPERATORS.has(filter.operator) && isText(filter.value) ? columns.kind(filter.by) : null;
      return {
        ...filter,
        ...("by" in filter ? { by: columns.key(filter.by) } : {}),
        ...("cell" in filter ? { cell: columns.key(filter.cell) } : {}),
        ...(kind ? { value: name(kind, filter.value) } : {}),
      };
    });
  }
  if (Array.isArray(data.dataOrder)) {
    data.dataOrder = data.dataOrder.map((order) => {
      if (!isRecord(order)) return order;
      const kind = isText(order.priority) ? columns.kind(order.by) : null;
      return {
        ...order,
        ...("by" in order ? { by: columns.key(order.by) } : {}),
        // 순서는 `/`로 이은 값 목록이다(「국어/수학/영어」).
        ...(kind ? { priority: order.priority.split("/").map((one) => (one === "" ? one : name(kind, one))).join("/") } : {}),
      };
    });
  }
  if (block.type === "chart") {
    if ("categoryField" in data) data.categoryField = columns.key(data.categoryField);
    if (Array.isArray(data.series)) data.series = data.series.map((series) => (isRecord(series) && "field" in series ? { ...series, field: columns.key(series.field) } : series));
  }
  return { ...withPaths, data };
};

/** 기록 양식 하나: 학기·학년·교과 칸의 선택지. 바꾼 뒤 같은 선택지가 둘이면 하나만 남긴다. */
const mapRecordForm = (item, name) => {
  if (!isRecord(item) || !Array.isArray(item.fields)) return item;
  return {
    ...item,
    fields: item.fields.map((field) => {
      const kind = isRecord(field) && Array.isArray(field.options) ? FIELD_KIND.get(field.label) : null;
      return kind ? { ...field, options: unique(field.options.map((option) => (isText(option) ? name(kind, option) : option))) } : field;
    }),
  };
};

/**
 * 꾸러미 본문에서 이름이 있는 자리마다 name(종류, 이름)을 부르고, 돌려준 글자로 바꾼 새 본문을 만든다.
 * @param {object} portable 꾸러미 본문(옮길 모양)
 * @param {(kind: "term"|"grade"|"subject", value: string) => string} name
 * @returns {object}
 */
const mapPackNames = (portable, name) => {
  if (!isRecord(portable)) return portable;
  return {
    ...portable,
    ...(Array.isArray(portable.formArchive) ? { formArchive: portable.formArchive.map((item) => mapRecordForm(item, name)) } : {}),
    ...(Array.isArray(portable.forms)
      ? { forms: portable.forms.map((form) => (isRecord(form) && form.type === "print" && Array.isArray(form.data) ? { ...form, data: form.data.map((block) => mapBlock(block, name)) } : form)) }
      : {}),
  };
};

/**
 * 꾸러미 본문에 쓰인, 맞출 수 있는 이름들(처음 나온 순서).
 * @param {object} portable
 * @returns {{ term: string[], grade: string[], subject: string[] }}
 */
export const packNames = (portable) => {
  const found = Object.fromEntries(MATCH_KINDS.map((kind) => [kind, new Set()]));
  mapPackNames(portable, (kind, value) => {
    found[kind].add(value);
    return value;
  });
  return Object.fromEntries(MATCH_KINDS.map((kind) => [kind, [...found[kind]]]));
};

/**
 * 고른 대로 이름을 바꿔 쓴 본문. 바꿀 것이 없으면 받은 본문을 **그대로**(같은 객체) 돌려준다 — 맞추지 않는 적용은 전과 한 글자도 다르지 않다.
 * 받은 본문은 고치지 않는다(바뀐 갈래만 새로 만든다).
 * @param {object} portable
 * @param {{ term?: Map<string, string>, grade?: Map<string, string>, subject?: Map<string, string> }} choice 종류마다 「꾸러미의 이름 → 받는 학교의 이름」
 * @returns {object}
 */
export const matchPack = (portable, choice = {}) => {
  const changes = MATCH_KINDS.some((kind) => [...(choice[kind] || [])].some(([from, to]) => isText(to) && to !== from));
  if (!changes) return portable;
  return mapPackNames(portable, (kind, value) => {
    const to = choice[kind]?.get(value);
    return isText(to) ? to : value;
  });
};
