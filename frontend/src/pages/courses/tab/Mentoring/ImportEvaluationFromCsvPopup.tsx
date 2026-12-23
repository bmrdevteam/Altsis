import i18n from "i18n";
import { useMemo, useRef, useState } from "react";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { Trans } from "react-i18next";
import Popup from "components/popup/Popup";
import Button from "components/button/Button";
import { TFormEvaluation } from "types/seasons";
import {
  isTeacherEditableField,
  resolveFormEvaluation,
} from "utils/evaluationForm";
import {
  isEmptyEval,
  parseEvaluationCsv,
  TEvaluationCsvRow,
} from "utils/evaluationCsv";

type PreviewStats = {
  matchedRows: number;
  willFill: number;
  keepExisting: number;
  unknownIds: string[];
  ignoredHeaders: string[];
  noValue: number;
};

type Props = {
  syllabusId: string;
  enrollments: {
    studentId?: string;
    evaluation?: Record<string, unknown>;
  }[];
  setState: (open: boolean) => void;
  onImported: () => void;
};

// 하위 호환 re-export
export { parseCsvLine, parseEvaluationCsv } from "utils/evaluationCsv";

const ImportEvaluationFromCsvPopup = ({
  syllabusId,
  enrollments,
  setState,
  onImported,
}: Props) => {
  const { currentSeason, currentRegistration } = useAuth();
  const { SyllabusAPI } = useAPIv2();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const formEvaluation: TFormEvaluation = resolveFormEvaluation(
    currentRegistration?.formEvaluation as TFormEvaluation,
    currentSeason?.formEvaluation
  );

  const editableEvalLabels = useMemo(
    () =>
      formEvaluation
        .filter((item) => isTeacherEditableField(item))
        .map((item) => item.label),
    [formEvaluation]
  );

  const editableLabelSet = useMemo(
    () => new Set(editableEvalLabels),
    [editableEvalLabels]
  );

  const enrollmentByStudentId = useMemo(() => {
    const map = new Map<string, { evaluation?: Record<string, unknown> }>();
    for (const e of enrollments) {
      const sid = String(e.studentId ?? "").trim();
      if (sid) map.set(sid, e);
    }
    return map;
  }, [enrollments]);

  const [fileName, setFileName] = useState("");
  const [parsedRows, setParsedRows] = useState<TEvaluationCsvRow[]>([]);
  const [preview, setPreview] = useState<PreviewStats | null>(null);
  const [parseError, setParseError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const buildPreview = (rows: TEvaluationCsvRow[], ignoredHeaders: string[]) => {
    let matchedRows = 0;
    let willFill = 0;
    let keepExisting = 0;
    let noValue = 0;
    const unknownIds: string[] = [];

    for (const row of rows) {
      const enr = enrollmentByStudentId.get(row.studentId);
      if (!enr) {
        unknownIds.push(row.studentId);
        continue;
      }
      matchedRows += 1;
      for (const label of editableEvalLabels) {
        const csvVal = row.evaluation[label];
        if (csvVal == null || String(csvVal).trim() === "") {
          noValue += 1;
          continue;
        }
        if (!isEmptyEval(enr.evaluation?.[label])) {
          keepExisting += 1;
          continue;
        }
        willFill += 1;
      }
    }

    setPreview({
      matchedRows,
      willFill,
      keepExisting,
      unknownIds,
      ignoredHeaders,
      noValue,
    });
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setFileName(file.name);
    setParseError("");
    setParsedRows([]);
    setPreview(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      if (!text) {
        setParseError(i18n.t("courses:imp.cantRead"));
        return;
      }

      const { rows, ignoredHeaders } = parseEvaluationCsv(
        text,
        editableLabelSet
      );
      if (rows.length === 0) {
        setParseError(
          i18n.t("courses:imp.noRows")
        );
        return;
      }
      setParsedRows(rows);
      buildPreview(rows, ignoredHeaders);
    };
    reader.readAsText(file, "utf-8");
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) {
      alert(i18n.t("courses:imp.pickCsv"));
      return;
    }
    if (!preview || preview.willFill === 0) {
      alert(i18n.t("courses:imp.nothingToFill"));
      return;
    }

    setSubmitting(true);
    try {
      const result = await SyllabusAPI.ImportEvaluationFromCsv({
        params: { _id: syllabusId },
        data: {
          rows: parsedRows.map((r) => ({
            studentId: r.studentId,
            evaluation: r.evaluation,
          })),
        },
      });
      alert(
        [
          i18n.t("courses:imp.done"),
          i18n.t("courses:imp.filled", { n: result.filled }),
          i18n.t("courses:imp.kept", { n: result.skippedExisting }),
          i18n.t("courses:imp.noValue", { n: result.skippedNoValue }),
          i18n.t("courses:imp.unknownId", { n: result.skippedUnknownStudent }),
          i18n.t("courses:imp.unknownColumn", { n: result.skippedUnknownLabel }),
        ].join("\n")
      );
      setState(false);
      onImported();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Popup
      title={i18n.t("courses:imp.csvTitle")}
      setState={setState}
      closeBtn
      style={{ maxWidth: 560, width: "100%" }}
      contentScroll
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Button type="ghost" onClick={() => setState(false)} disabled={submitting}>
            {i18n.t("courses:c.cancel")}
          </Button>
          <Button
            type="ghost"
            onClick={handleImport}
            disabled={submitting || !preview || preview.willFill === 0}
          >
            {submitting ? i18n.t("courses:imp.importing") : i18n.t("courses:imp.fillEmpty")}
          </Button>
        </div>
      }
    >
      <div style={{ padding: "4px 0 8px", lineHeight: 1.5 }}>
        <p
          style={{
            fontSize: 13,
            color: "var(--text-color-2)",
            marginBottom: 16,
          }}
        >
          <Trans i18n={i18n} ns="courses" i18nKey="imp.csvDesc" components={{ b: <strong /> }} />
        </p>

        {editableEvalLabels.length === 0 ? (
          <div style={{ color: "var(--text-color-2)", fontSize: 13 }}>
            {i18n.t("courses:imp.noEditable")}
          </div>
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              style={{ display: "none" }}
              onChange={handleFile}
            />
            <Button
              type="ghost"
              onClick={() => fileInputRef.current?.click()}
              style={{ marginBottom: 12 }}
            >
              {i18n.t("courses:imp.chooseCsv")}
            </Button>
            {fileName && (
              <div
                style={{
                  fontSize: 13,
                  marginBottom: 12,
                  color: "var(--text-color)",
                }}
              >
                {i18n.t("courses:imp.chosen", { name: fileName })}
              </div>
            )}
            {parseError && (
              <div style={{ color: "var(--color-red)", fontSize: 13 }}>
                {parseError}
              </div>
            )}
            {preview && (
              <div
                style={{
                  fontSize: 13,
                  color: "var(--text-color-2)",
                  background: "var(--background-color-2)",
                  borderRadius: 6,
                  padding: "12px 14px",
                }}
              >
                <div>{i18n.t("courses:imp.matched", { n: preview.matchedRows })}</div>
                <div>{i18n.t("courses:imp.willFill", { n: preview.willFill })}</div>
                <div>{i18n.t("courses:imp.willKeep", { n: preview.keepExisting })}</div>
                <div>{i18n.t("courses:imp.csvNoValue", { n: preview.noValue })}</div>
                {preview.unknownIds.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    {i18n.t("courses:imp.unknownIds", { n: preview.unknownIds.length })}{" "}
                    {preview.unknownIds.slice(0, 8).join(", ")}
                    {preview.unknownIds.length > 8 ? "…" : ""}
                  </div>
                )}
                {preview.ignoredHeaders.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    {i18n.t("courses:imp.ignored", { columns: preview.ignoredHeaders.join(", ") })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Popup>
  );
};

export default ImportEvaluationFromCsvPopup;
