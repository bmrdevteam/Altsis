import { useEffect, useRef } from "react";
import { useAlter } from "contexts/alterContext";
import { TFormEvaluation } from "types/seasons";
import {
  applyEvaluationCsvToEnrollments,
  buildEvaluationCsv,
} from "utils/evaluationCsv";
import {
  clipText,
  finalizeChatSnapshot,
} from "utils/alterChatSnapshot";
import {
  isStudentViewField,
  isTeacherEditableField,
} from "utils/evaluationForm";

type Params = {
  enabled: boolean;
  label: string;
  classTitle: string;
  syllabusId: string;
  formEvaluation: TFormEvaluation;
  getEnrollments: () => any[];
  setEnrollments: (next: any[]) => void;
  saveRows?: (enrollmentIds: string[]) => Promise<{ saved: number; failed: number }>;
};

/**
 * 수업 평가 탭에서 Navbar Alter에 평가 초안 문맥을 등록한다.
 */
const useRegisterAlterEvaluation = (params: Params) => {
  const { registerPageContext } = useAlter();
  const getEnrollmentsRef = useRef(params.getEnrollments);
  const setEnrollmentsRef = useRef(params.setEnrollments);
  const saveRowsRef = useRef(params.saveRows);
  getEnrollmentsRef.current = params.getEnrollments;
  setEnrollmentsRef.current = params.setEnrollments;
  saveRowsRef.current = params.saveRows;

  const formKey = (params.formEvaluation || [])
    .map(
      (f) =>
        `${f.label}:${f.type}:${isTeacherEditableField(f) ? 1 : 0}:${
          isStudentViewField(f) ? 1 : 0
        }`
    )
    .join("|");

  useEffect(() => {
    if (!params.enabled || !params.syllabusId) return;

    const formEvaluation = params.formEvaluation || [];
    const downloadLabels = formEvaluation
      .filter(
        (item) => isTeacherEditableField(item) || isStudentViewField(item)
      )
      .map((item) => item.label);
    const editableLabels = formEvaluation
      .filter((item) => isTeacherEditableField(item))
      .map((item) => item.label);

    return registerPageContext({
      pageType: "evaluation",
      label: params.label,
      classTitle: params.classTitle,
      syllabusId: params.syllabusId,
      formEvaluation: params.formEvaluation,
      getChatSnapshot: (opts) => {
        const rows = getEnrollmentsRef.current() || [];
        const rowCap = opts?.dataExpand ? 150 : 40;
        const labels = downloadLabels.slice(0, opts?.dataExpand ? 16 : 8);
        const items = rows.slice(0, rowCap).map((e) => {
          const fields: Record<string, string> = {};
          if (e.studentGrade) fields["학년"] = String(e.studentGrade);
          if (e.studentId) fields["학번"] = String(e.studentId);
          const evaluation = e.evaluation || {};
          for (const label of labels) {
            const clipped = clipText(evaluation[label], 200);
            if (clipped) fields[label] = clipped;
          }
          return {
            title: String(e.studentName || e.studentId || "학생"),
            fields,
          };
        });
        return finalizeChatSnapshot(
          {
            summary: `수업 평가 — ${params.classTitle || params.label} · 학생 ${rows.length}명`,
            items,
            totalCount: rows.length,
            isPartial: rows.length > rowCap,
          },
          { dataExpand: opts?.dataExpand }
        );
      },
      getEvaluationCsv: () =>
        buildEvaluationCsv(getEnrollmentsRef.current() || [], downloadLabels),
      getEvaluationRows: () =>
        (getEnrollmentsRef.current() || []).map((e) => ({
          studentId: String(e.studentId ?? "").trim(),
          studentName: e.studentName,
          studentGrade: e.studentGrade,
          evaluation: e.evaluation || {},
        })),
      applyEvaluationCsv: (csv, opts) => {
        const before = getEnrollmentsRef.current() || [];
        const result = applyEvaluationCsvToEnrollments(
          before,
          csv,
          {
            fillEmptyOnly: opts.fillEmptyOnly,
            editableLabels,
          }
        );
        setEnrollmentsRef.current(result.enrollments);
        // 채운 행은 새 객체로 바뀐다. 그 행만 저장 대상으로 돌려준다.
        const changedIds = result.enrollments
          .filter((row: any, i: number) => row !== before[i] && row?._id)
          .map((row: any) => String(row._id));
        return {
          applied: result.applied,
          skipped: result.skipped,
          unknownIds: result.unknownIds,
          changedIds,
        };
      },
      saveEvaluationRows: (enrollmentIds: string[]) =>
        saveRowsRef.current
          ? saveRowsRef.current(enrollmentIds)
          : Promise.resolve({ saved: 0, failed: enrollmentIds.length }),
      suggestedSkills: ["evaluation-draft", "chat"],
    });
  }, [
    params.enabled,
    params.label,
    params.classTitle,
    params.syllabusId,
    formKey,
    params.formEvaluation,
    registerPageContext,
  ]);
};

export default useRegisterAlterEvaluation;
