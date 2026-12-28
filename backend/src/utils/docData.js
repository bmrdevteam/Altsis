/**
 * 문서(출력 양식)에 넣을 자료를 만드는 순수 함수.
 * 예전에는 브라우저(pages/docs/Index.tsx getDBData, functions/docs.ts)가 기록·평가를 따로 받아 합쳤다.
 * 실시간 보기와 발급본이 같은 자료를 내도록 서버 한 곳(services/docData.js)에서 이 함수들로 만든다.
 */
import _ from "lodash";
import { withoutRowIds } from "../services/archiveMerge.js";
import { subjectItemCells } from "./subjectItems.js";
import { evaluationText } from "./evaluationText.js";
import {
  isStudentEditableField,
  isStudentViewField,
} from "./evaluationForm.js";

/** 연도별로 합칠 때 쓰는 평가 열 머리. 출력 양식이 `연도별/<평가 항목>`으로 읽는다. */
export const BY_YEAR = "연도별";

/**
 * 학생 본인이 볼 수 있는 평가 항목인지. 학생 입력 칸은 볼 수 있어야 고칠 수 있으므로 포함한다.
 * @param {object} item Season.formEvaluation 항목
 * @returns {boolean}
 */
export const studentSeesEvaluationField = (item) =>
  isStudentViewField(item) || isStudentEditableField(item);

/**
 * 학기별로 학생이 볼 수 있는 평가 항목 이름.
 * @param {Array<{ _id: unknown, formEvaluation?: object[] }>} seasons
 * @returns {Map<string, Set<string>>}
 */
export const studentEvaluationLabelsBySeason = (seasons = []) => {
  const out = new Map();
  for (const season of seasons || []) {
    if (!season?._id) continue;
    out.set(
      String(season._id),
      new Set(
        (season.formEvaluation || [])
          .filter(studentSeesEvaluationField)
          .map((item) => item.label)
      )
    );
  }
  return out;
};

/**
 * 평가 값에서 허용된 항목만 남긴다. allowed가 없으면(교사·관리자·양식 기준) 그대로.
 * @param {object|undefined} evaluation
 * @param {Set<string>|null|undefined} allowed
 * @returns {object}
 */
export const pickEvaluation = (evaluation, allowed) => {
  if (!evaluation || typeof evaluation !== "object") return {};
  if (!allowed) return { ...evaluation };
  return Object.fromEntries(
    Object.entries(evaluation).filter(([label]) => allowed.has(label))
  );
};

/**
 * 학생 본인이 받는 평가: 그 학기 양식에서 학생에게 열린 항목만.
 * 학기 양식이 없으면(지워진 학기 등) 아무 항목도 내보내지 않는다.
 * @param {object} enrollment
 * @param {Map<string, Set<string>>} labelsBySeason
 */
export const studentEvaluation = (enrollment, labelsBySeason) =>
  pickEvaluation(
    enrollment?.evaluation,
    labelsBySeason.get(String(enrollment?.season)) || new Set()
  );

/**
 * 학기별 교과 이름 목록(Season.subjects.label).
 * @param {Array<{ _id: unknown, subjects?: { label?: string[] } }>} seasons
 * @returns {Map<string, string[]>}
 */
export const subjectLabelsBySeason = (seasons = []) => {
  const out = new Map();
  for (const season of seasons || []) {
    if (!season?._id) continue;
    out.set(String(season._id), season.subjects?.label || []);
  }
  return out;
};

/**
 * 수강 목록을 출력 양식이 읽는 평가 행으로 합친다(학년도·교과 묶음마다 한 행).
 * 브라우저에 있던 getDBData의 묶는 규칙을 그대로 옮겼다:
 * - 같은 학년도·같은 교과 배열이면 한 행, 학기별 단위수는 더한다.
 * - 평가는 `<학기>/<항목>`, 그 행의 첫 수강은 `연도별/<항목>`에도 넣는다.
 * enrollments는 만든 순서(createdAt 오름차순)여야 예전과 같은 결과가 나온다.
 *
 * @param {object[]} enrollments evaluation은 이미 보는 범위로 거른 것
 * @param {Map<string, string[]>} labelsBySeason
 * @param {object} [subjectItems] School.subjectItems. 교과목 항목은 `과목/영어` 칸이 된다
 * @returns {object[]}
 */
export const groupEvaluationRows = (enrollments = [], labelsBySeason = new Map(), subjectItems = undefined) => {
  const itemCells = subjectItemCells(subjectItems);
  const rows = [];
  const byId = new Map();
  for (const enrollment of enrollments) {
    const subject = Array.isArray(enrollment?.subject) ? enrollment.subject : [];
    const id = `${enrollment.year}${subject.join(",")}`;
    const labels = labelsBySeason.get(String(enrollment.season)) || [];
    const subjectCells = {};
    labels.forEach((label, idx) => {
      subjectCells[label] = subject[idx];
      Object.assign(subjectCells, itemCells(label, subject[idx]));
    });
    const evaluation = enrollment.evaluation || {};
    const termCells = {};
    for (const label of Object.keys(evaluation)) {
      termCells[`${enrollment.term}/${label}`] = evaluationText(evaluation[label]);
    }
    const pointKey = `${enrollment.term}/단위수`;
    const point = Number(enrollment.point) || 0;

    const existing = byId.get(id);
    if (!existing) {
      const yearCells = {};
      for (const label of Object.keys(evaluation)) {
        yearCells[`${BY_YEAR}/${label}`] = evaluationText(evaluation[label]);
      }
      const row = {
        id,
        학년도: enrollment.year,
        학년: enrollment.studentGrade,
        ...subjectCells,
        ...termCells,
        ...yearCells,
        [pointKey]: point,
      };
      byId.set(id, row);
      rows.push(row);
    } else {
      Object.assign(existing, {
        [pointKey]: (existing[pointKey] || 0) + point,
        ...termCells,
      });
    }
  }
  return _.sortBy(rows, ["학년도", "교과", "과목"]);
};

/**
 * 렌더러가 누계·합산을 그릴 때 읽는 기록 양식 부분만. 발급본에 함께 저장해
 * 학교 기록 양식이 나중에 바뀌어도 발급본이 같은 모습으로 열리게 한다.
 * @param {object[]} formArchive School.formArchive
 */
export const formArchiveRenderSchema = (formArchive = []) =>
  (Array.isArray(formArchive) ? formArchive : [])
    .filter((item) => item?.label)
    .map((item) => ({
      label: item.label,
      dataType: item.dataType,
      fields: (item.fields || []).map((field) => ({
        label: field.label,
        type: field.type,
        total: field.total === true,
        runningTotal: field.runningTotal === true,
      })),
    }));

/**
 * 기록 값에서 허용된 항목만.
 * @param {object|undefined} data Archive.data
 * @param {Set<string>|null} allowed null이면 모두
 */
export const pickArchive = (data, allowed) => {
  const source = data && typeof data === "object" ? data : {};
  return Object.fromEntries(
    Object.keys(source)
      .filter((label) => !allowed || allowed.has(label))
      .map((label) => [label, withoutRowIds(source[label])])
  );
};

/**
 * 기록 값 안의 파일 키(사진 칸 등). 발급본은 이 파일을 사본으로 떠 둔다.
 * @param {object} archive 거른 뒤의 기록 값
 * @param {object[]} formArchive
 * @returns {{ label: string, fieldLabel: string, key: string, originalName: string }[]}
 */
export const archiveFileRefs = (archive, formArchive = []) => {
  const refs = [];
  for (const item of formArchive || []) {
    const value = archive?.[item?.label];
    if (!value) continue;
    const fileFields = (item.fields || []).filter(
      (f) => f?.type === "file" || f?.type === "file-image"
    );
    const rows = Array.isArray(value) ? value : [value];
    for (const row of rows) {
      for (const field of fileFields) {
        const file = row?.[field.label];
        if (file && typeof file.key === "string" && file.key) {
          refs.push({
            label: item.label,
            fieldLabel: field.label,
            key: file.key,
            originalName: String(file.originalName || ""),
          });
        }
      }
    }
  }
  return refs;
};
