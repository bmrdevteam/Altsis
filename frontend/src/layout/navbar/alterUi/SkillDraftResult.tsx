import i18n from "i18n";
import { activityFormTypeName, adminFormTypeName, reviewLevelLabel } from "./draftLabels";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TAlterEvaluationRow, TAlterPageContext } from "contexts/alterContext";
import EditorParser from "editor/EditorParser";
import { isEmptyEval } from "utils/evaluationCsv";
import {
  applyFormDraftToBlocks,
  TFormDraftApplyInput,
} from "utils/formDraftApply";
import { NO_PRINT_CLASS, printArea } from "utils/printArea";
import {
  formatActivityAccessGroups,
  normalizeActivityDraftAccess,
} from "utils/activityDraft";
import ApplyDraftButton from "./ApplyDraftButton";
import DraftDataTable from "./DraftDataTable";
import DraftPreviewShell from "./DraftPreviewShell";
import DraftRichBody from "./DraftRichBody";
import DeckDraftCard from "./DeckDraftCard";
import SheetDraftCard from "./SheetDraftCard";
import SiteDraftCard from "./SiteDraftCard";
import DocumentDraftCard from "./DocumentDraftCard";
import { formResponseCard } from "./formResponseCard";
import { draftMetaVariantClass } from "./DraftResultCard";
import {
  buildCsv,
  buildSearchCsv,
  downloadCsv,
  fieldTypeLabel,
  formParserType,
  looksLikeRichDraftText,
  looksLikeUuid,
} from "./draftPreview";
import {
  reviewLevelToVariant,
  searchCodeToggleLabel,
  searchHasCode,
} from "./draftUi";
import {
  isActivityDraft,
  isArchiveDraft,
  isAssessmentGradeDraft,
  isDeckDraft,
  isSheetDraft,
  isSiteDraft,
  isDocumentDraft,
  isEvalDraft,
  isEvalDraftPage,
  isFormDraft,
  isFormResponseDraft,
  isSearchDraft,
  isSyllabusDraft,
  TAlterDraftResult,
  TAlterDocumentReviewResult,
  TAlterSearchDraftResult,
} from "./types";
import { CANVAS_IFRAME_SANDBOX, LOCKED_DOC_CSP } from "components/markdown/canvas/sandboxCsp";
import {
  buildSearchVizSnapshotTailScript,
  createSearchVizSnapshotToken,
  readSearchVizSnapshotMessage,
  serializeSearchVizRows,
  waitForSearchVizSnapshot,
} from "./searchVizSnapshot";
import style from "../Alter.module.scss";

const csvLabel = () => i18n.t("alter:result.csv");

type Props = {
  msgId: string;
  draft?: TAlterDraftResult | null;
  review?: TAlterDocumentReviewResult | null;
  applied: boolean;
  pageContext: TAlterPageContext | null;
  onApply: (msgId: string, draft: TAlterDraftResult) => void;
};

const FieldBlocks = ({
  entries,
}: {
  entries: Array<{ key: string; label: string; value: string }>;
}) => (
  <div className={style.draftPreviewList}>
    {entries.map((e) => (
      <div key={e.key} className={style.draftFieldBlock}>
        <p className={style.draftFieldLabel}>{e.label}</p>
        {looksLikeRichDraftText(e.value) ? (
          <DraftRichBody content={e.value} />
        ) : (
          <p className={style.draftFieldValue}>{e.value}</p>
        )}
      </div>
    ))}
  </div>
);

const countStudentDraftCells = (
  rows: Array<{ studentId: string; values: Record<string, string> }>,
  targetLabels: string[],
  resolveCurrent: (studentId: string, label: string) => unknown,
  fillEmptyOnly: boolean
) => {
  let fill = 0;
  let skip = 0;
  for (const row of rows) {
    const labels =
      targetLabels.length > 0 ? targetLabels : Object.keys(row.values || {});
    for (const label of labels) {
      const next = row.values?.[label];
      if (next == null || String(next).trim() === "") continue;
      const cur = resolveCurrent(row.studentId, label);
      const empty = isEmptyEval(cur);
      if (fillEmptyOnly && !empty) skip += 1;
      else fill += 1;
    }
  }
  return { fill, skip };
};

const studentTableRows = (
  rows: Array<{
    studentId: string;
    studentName?: string;
    studentGrade?: string;
    values: Record<string, string>;
  }>,
  resolveMeta: (studentId: string) => { name?: string; grade?: string }
) =>
  rows.map((row) => {
    const fromCtx = resolveMeta(row.studentId);
    return {
      _grade: row.studentGrade || fromCtx.grade || "",
      _name: row.studentName || fromCtx.name || row.studentId,
      _id: row.studentId,
      ...(row.values || {}),
    };
  });

const studentTableColumns = (targetLabels?: string[]) => [
  { key: "_grade", label: i18n.t("alter:result.grade") },
  { key: "_name", label: i18n.t("alter:result.name") },
  ...(targetLabels || []).map((label) => ({ key: label, label })),
];

const SearchVizFrame = ({
  rows,
  vizCode,
  token,
  onSnapshot,
  onSnapshotFailed,
}: {
  rows: TAlterSearchDraftResult["rows"];
  vizCode: string;
  token: string;
  onSnapshot: (dataUrl: string) => void;
  onSnapshotFailed: () => void;
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [failed, setFailed] = useState(false);
  const safeCode = String(vizCode || "").replace(/<\/script/gi, "<\\/script");
  const srcDoc = `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<meta http-equiv="Content-Security-Policy" content="${LOCKED_DOC_CSP}">
<style>html,body{margin:0;padding:8px;font-family:sans-serif;font-size:13px;color:#222;background:transparent}</style>
</head><body><div id="root"></div>
<script>
const rows = ${serializeSearchVizRows(rows)};
try {
${safeCode}
if (typeof render === "function") render(rows);
} catch (e) {
  document.body.textContent = "시각화를 표시하지 못했습니다.";
}
${buildSearchVizSnapshotTailScript(token)}
</script></body></html>`;

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const parsed = readSearchVizSnapshotMessage(event.data, token);
      if (!parsed) return;
      if ("failed" in parsed) {
        onSnapshotFailed();
        return;
      }
      onSnapshot(parsed.dataUrl);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [token, onSnapshot, onSnapshotFailed]);

  if (failed) {
    return (
      <p className={style.draftFieldValue}>{i18n.t("alter:result.vizFailed")}</p>
    );
  }
  return (
    <iframe
      ref={iframeRef}
      className={style.searchVizFrame}
      title={i18n.t("alter:result.searchViz")}
      sandbox={CANVAS_IFRAME_SANDBOX}
      srcDoc={srcDoc}
      onError={() => setFailed(true)}
    />
  );
};

const SearchResultCard = ({ draft }: { draft: TAlterSearchDraftResult }) => {
  const [snapshotUrl, setSnapshotUrl] = useState("");
  const snapshotUrlRef = useRef("");
  const snapshotFailedRef = useRef(false);
  const snapshotToken = useMemo(
    () => createSearchVizSnapshotToken(),
    [draft.vizCode, draft.rowCount]
  );
  const columns =
    draft.columns?.length > 0
      ? draft.columns
      : Object.keys(draft.rows?.[0] || {}).map((key) => ({ key, label: key }));
  const count = draft.rowCount ?? draft.rows?.length ?? 0;
  const hasCode = searchHasCode(draft);

  useEffect(() => {
    snapshotUrlRef.current = "";
    snapshotFailedRef.current = false;
    setSnapshotUrl("");
  }, [snapshotToken]);

  const handleVizSnapshot = useCallback((dataUrl: string) => {
    snapshotUrlRef.current = dataUrl;
    setSnapshotUrl(dataUrl);
  }, []);

  const handleVizSnapshotFailed = useCallback(() => {
    snapshotFailedRef.current = true;
  }, []);

  return (
    <DraftPreviewShell
      title={i18n.t("alter:result.searchResult")}
      meta={{
        label: draft.truncated ? i18n.t(count === 1 ? "alter:result.countPartialOne" : "alter:result.countPartialMany", { n: count }) : i18n.t(count === 1 ? "alter:result.countOne" : "alter:result.countMany", { n: count }),
        variant: "neutral",
      }}
      summary={
        draft.truncated
          ? i18n.t("alter:result.truncatedNote")
          : null
      }
      sourceOpenLabel={searchCodeToggleLabel(false)}
      sourceCloseLabel={searchCodeToggleLabel(true)}
      source={
        hasCode ? (
          <>
            {draft.sql ? <pre className={style.searchSql}>{draft.sql}</pre> : null}
            {draft.vizCode ? (
              <pre className={style.searchSql}>{draft.vizCode}</pre>
            ) : null}
          </>
        ) : undefined
      }
      menu={
        columns.length > 0
          ? [{ key: "csv", label: csvLabel(), onSelect: () => downloadCsv(buildSearchCsv(draft), "alter-search.csv") }]
          : undefined
      }
      onPrint={async (root) => {
        if (draft.vizCode && !snapshotUrlRef.current && !snapshotFailedRef.current) {
          await waitForSearchVizSnapshot(() =>
            Boolean(snapshotUrlRef.current || snapshotFailedRef.current)
          );
        }
        printArea(root, { title: i18n.t("alter:result.searchResult") });
      }}
      fullscreenAriaLabel={i18n.t("alter:result.searchFullscreen")}
    >
      {({ fullscreen }) => (
        <>
          {snapshotUrl ? (
            <img
              className={style.searchVizPrintImg}
              src={snapshotUrl}
              alt={i18n.t("alter:result.searchViz")}
            />
          ) : null}
          {draft.vizCode ? (
            <div className={snapshotUrl ? NO_PRINT_CLASS : undefined}>
              <SearchVizFrame
                rows={draft.rows || []}
                vizCode={draft.vizCode}
                token={snapshotToken}
                onSnapshot={handleVizSnapshot}
                onSnapshotFailed={handleVizSnapshotFailed}
              />
            </div>
          ) : null}
          <DraftDataTable
            columns={columns}
            rows={(draft.rows || []) as Array<Record<string, unknown>>}
            compact={!fullscreen}
          />
        </>
      )}
    </DraftPreviewShell>
  );
};

const SkillDraftResult = ({
  msgId,
  draft,
  review,
  applied,
  pageContext,
  onApply,
}: Props) => {
  if (draft && isSearchDraft(draft)) {
    return <SearchResultCard draft={draft} />;
  }

  if (draft && isSyllabusDraft(draft)) {
    const filled = (draft.items || []).filter((it) => it.value);
    const current = pageContext?.getCurrentInfo?.() || {};
    let skip = 0;
    let fill = 0;
    for (const item of filled) {
      const cur = current[item.field];
      if (cur != null && String(cur).trim() !== "") skip += 1;
      else fill += 1;
    }
    return (
      <DraftPreviewShell
        title={i18n.t("alter:result.syllabusPreview")}
        meta={{
          label: i18n.t("alter:result.itemsOf", { n: filled.length, total: (draft.items || []).length }),
          variant: "neutral",
        }}
        summary={
          <>
            {fill > 0 ? i18n.t("alter:result.toFill", { n: fill }) : null}
            {fill > 0 && skip > 0 ? " · " : null}
            {skip > 0 ? i18n.t("alter:result.alreadyFilled", { n: skip }) : null}
            {fill === 0 && skip === 0 ? i18n.t("alter:result.checkThenApply") : null}
          </>
        }
        source={
          <pre>
            {[...Object.entries(draft.basics || {}).map(([k, v]) => `${i18n.t("alter:result.openField", { name: k })}\n${v}`), ...filled.map((it) => `${it.field}\n${it.value}`)].join("\n\n")}
          </pre>
        }
        actions={
          <ApplyDraftButton
            draft={draft}
            applied={applied}
            visible={!!pageContext?.applyInfoDraft}
            onClick={() => onApply(msgId, draft)}
          />
        }
      >
        <FieldBlocks
          entries={filled.map((item) => ({
            key: `${msgId}-${item.field}`,
            label: item.field,
            value: item.value,
          }))}
        />
      </DraftPreviewShell>
    );
  }

  if (draft && isEvalDraft(draft)) {
    const fillEmptyOnly = draft.fillEmptyOnly !== false;
    // 지금 연 평가 화면이 이 초안의 수업이면 그 표에 바로 넣고, 아니면 그 수업 평가 화면으로 가져가 넣는다.
    const onItsPage = isEvalDraftPage(draft, pageContext);
    const pageRows: TAlterEvaluationRow[] = onItsPage
      ? pageContext?.getEvaluationRows?.() || []
      : [];
    const { fill, skip } = countStudentDraftCells(
      draft.rows || [],
      draft.targetLabels || [],
      (studentId, label) => {
        const row = pageRows.find((r) => r.studentId === studentId);
        return row?.evaluation?.[label];
      },
      fillEmptyOnly
    );
    const columns = studentTableColumns(draft.targetLabels);
    const tableRows = studentTableRows(draft.rows || [], (studentId) => {
      const fromCtx = pageRows.find((r) => r.studentId === studentId);
      const fromDraft = (draft.rows || []).find((r) => r.studentId === studentId);
      return {
        name: fromCtx?.studentName || fromDraft?.studentName,
        grade: fromCtx?.studentGrade || fromDraft?.studentGrade,
      };
    });
    return (
      <DraftPreviewShell
        title={i18n.t("alter:result.evalPreview")}
        meta={{
          label: i18n.t((draft.rows?.length || 0) === 1 ? "alter:result.peopleOne" : "alter:result.peopleMany", { n: draft.rows?.length || 0 }),
          variant: "neutral",
        }}
        summary={
          <>
            {i18n.t("alter:result.items", { names: (draft.targetLabels || []).join(", ") || "-" })}
            {fillEmptyOnly ? i18n.t("alter:result.emptyOnlyApply") : i18n.t("alter:result.overwritable")}
            {fill > 0 || skip > 0
              ? skip > 0 ? i18n.t("alter:result.plannedSkip", { fill, skip }) : i18n.t("alter:result.planned", { fill })
              : ""}
          </>
        }
        menu={draft.csv ? [{ key: "csv", label: csvLabel(), onSelect: () => downloadCsv(draft.csv, "evaluation-draft.csv") }] : undefined}
        actions={
          <ApplyDraftButton
            draft={draft}
            applied={applied}
            visible={onItsPage || !!draft.syllabusId}
            label={
              onItsPage || applied
                ? undefined
                : draft.classTitle ? i18n.t("alter:result.toEvalTableNamed", { title: draft.classTitle }) : i18n.t("alter:result.toEvalTable")
            }
            onClick={() => onApply(msgId, draft)}
          />
        }
      >
        {({ fullscreen }) => (
          <DraftDataTable
            columns={
              (draft.targetLabels || []).length
                ? columns
                : [
                    ...columns.slice(0, 2),
                    ...Object.keys(draft.rows?.[0]?.values || {}).map((k) => ({
                      key: k,
                      label: k,
                    })),
                  ]
            }
            rows={tableRows}
            compact={!fullscreen}
            rowKey={(row) => String(row._id || "")}
          />
        )}
      </DraftPreviewShell>
    );
  }

  if (draft && isArchiveDraft(draft)) {
    const fillEmptyOnly = draft.fillEmptyOnly !== false;
    const { fill, skip } = countStudentDraftCells(
      draft.rows || [],
      draft.targetLabels || [],
      (studentId, label) => {
        const row = (pageContext?.getArchiveRows?.() || []).find(
          (r) => r.studentId === studentId
        );
        return row?.values?.[label];
      },
      fillEmptyOnly
    );
    const columns = studentTableColumns(draft.targetLabels);
    const tableRows = studentTableRows(draft.rows || [], (studentId) => {
      const fromCtx = (pageContext?.getArchiveRows?.() || []).find(
        (r) => r.studentId === studentId
      );
      return { name: fromCtx?.studentName, grade: fromCtx?.studentGrade };
    });
    return (
      <DraftPreviewShell
        title={i18n.t("alter:result.archivePreview")}
        meta={{
          label: i18n.t((draft.rows?.length || 0) === 1 ? "alter:result.peopleOne" : "alter:result.peopleMany", { n: draft.rows?.length || 0 }),
          variant: "neutral",
        }}
        summary={
          <>
            {i18n.t("alter:result.items", { names: (draft.targetLabels || []).join(", ") || "-" })}
            {draft.writeMode === "sameText" ? i18n.t("alter:result.sameText") : i18n.t("alter:result.perStudent")}
            {fillEmptyOnly ? i18n.t("alter:result.emptyOnlyApply") : i18n.t("alter:result.overwritable")}
            {fill > 0 || skip > 0
              ? skip > 0 ? i18n.t("alter:result.plannedSkip", { fill, skip }) : i18n.t("alter:result.planned", { fill })
              : ""}
          </>
        }
        menu={[{ key: "csv", label: csvLabel(), onSelect: () => downloadCsv(buildCsv(columns, tableRows), "archive-draft.csv") }]}
        actions={
          <ApplyDraftButton
            draft={draft}
            applied={applied}
            visible={!!pageContext?.applyArchiveDraft}
            onClick={() => onApply(msgId, draft)}
          />
        }
      >
        {({ fullscreen }) => (
          <DraftDataTable
            columns={
              (draft.targetLabels || []).length
                ? columns
                : [
                    ...columns.slice(0, 2),
                    ...Object.keys(draft.rows?.[0]?.values || {}).map((k) => ({
                      key: k,
                      label: k,
                    })),
                  ]
            }
            rows={tableRows}
            compact={!fullscreen}
            rowKey={(row) => String(row._id || "")}
          />
        )}
      </DraftPreviewShell>
    );
  }

  if (draft && isDocumentDraft(draft)) {
    return <DocumentDraftCard draft={draft} applied={applied} canApply={!!pageContext?.applyDocumentDraft} onApply={() => onApply(msgId, draft)} />;
  }

  if (draft && isDeckDraft(draft)) {
    return <DeckDraftCard draft={draft} applied={applied} canApply={!!pageContext?.applyDeckDraft} onApply={() => onApply(msgId, draft)} />;
  }

  if (draft && isSheetDraft(draft)) {
    return <SheetDraftCard draft={draft} applied={applied} canApply={!!pageContext?.applySheetDraft} onApply={() => onApply(msgId, draft)} />;
  }

  if (draft && isSiteDraft(draft)) {
    return <SiteDraftCard draft={draft} applied={applied} canApply={!!pageContext?.applySiteDraft} onApply={() => onApply(msgId, draft)} />;
  }

  if (review && Array.isArray(review.items)) {
    return (
      <DraftPreviewShell
        title={i18n.t("alter:result.reviewReport")}
        meta={{
          label:
            reviewLevelLabel(review.overallLevel) ||
            review.overallLevel ||
            i18n.t("alter:draft.kind.check"),
          variant: reviewLevelToVariant(review.overallLevel),
        }}
        summary={review.summary || undefined}
        source={
          <pre>
            {(review.items || [])
              .map(
                (item) =>
                  `${item.field || i18n.t("alter:result.item")} · ${item.level}\n${item.comment || ""}\n${item.quote || ""}`
              )
              .join("\n\n")}
          </pre>
        }
      >
        {review.items.map((item, idx) => (
          <div
            key={`${item.field || "item"}-${idx}`}
            className={style.reviewItem}
          >
            <div className={style.reviewHeader}>
              <span>{item.field || i18n.t("alter:result.item")}</span>
              <span
                className={`${style.levelChip} ${draftMetaVariantClass(
                  reviewLevelToVariant(item.level)
                )}`}
              >
                {reviewLevelLabel(item.level) || item.level || ""}
              </span>
            </div>
            {item.comment ? (
              <p className={style.reviewComment}>{item.comment}</p>
            ) : null}
            {item.quote ? (
              <div className={style.reviewQuote}>
                <span className={style.reviewMetaLabel}>{i18n.t("alter:result.quote")}</span>
                {looksLikeRichDraftText(item.quote) ? (
                  <DraftRichBody content={item.quote} />
                ) : (
                  item.quote
                )}
              </div>
            ) : null}
            {item.exampleBefore || item.exampleAfter ? (
              <div className={style.reviewExampleBox}>
                {item.exampleBefore ? (
                  <div className={style.reviewExampleRow}>
                    <span className={style.reviewMetaLabel}>{i18n.t("alter:result.before")}</span>
                    {looksLikeRichDraftText(item.exampleBefore) ? (
                      <DraftRichBody content={item.exampleBefore} />
                    ) : (
                      item.exampleBefore
                    )}
                  </div>
                ) : null}
                {item.exampleAfter ? (
                  <div className={style.reviewExampleRow}>
                    <span className={style.reviewMetaLabel}>{i18n.t("alter:result.after")}</span>
                    {looksLikeRichDraftText(item.exampleAfter) ? (
                      <DraftRichBody content={item.exampleAfter} />
                    ) : (
                      item.exampleAfter
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
            {item.suggestion ? (
              <p className={style.suggestion}>{i18n.t("alter:result.suggestion", { text: item.suggestion })}</p>
            ) : null}
          </div>
        ))}
      </DraftPreviewShell>
    );
  }

  if (draft && isFormResponseDraft(draft)) {
    const card = formResponseCard(draft, pageContext?.getFormResponse?.(), applied);
    return (
      <DraftPreviewShell
        title={card.title}
        kindLabel={i18n.t("alter:aiTask.kind.response")}
        meta={{ label: card.meta, variant: "neutral" }}
        summary={card.summary}
        checkNote={card.checkNote}
        source={<pre>{card.sourceText}</pre>}
        actions={
          <ApplyDraftButton
            draft={draft}
            applied={applied}
            visible={!!pageContext?.applyFormResponseDraft}
            onClick={() => onApply(msgId, draft)}
          />
        }
      >
        <div className={style.draftPreviewList}>
          {card.entries.map((entry) => (
            <div key={entry.fieldId} className={style.draftFieldBlock}>
              <p className={style.draftFieldLabel}>{entry.label}</p>
              {entry.rich ? (
                <DraftRichBody content={entry.text} />
              ) : (
                <p className={style.draftFieldValue}>{entry.text}</p>
              )}
            </div>
          ))}
        </div>
      </DraftPreviewShell>
    );
  }

  if (draft && isActivityDraft(draft)) {
    const formTypeLabel = activityFormTypeName(draft.formType);
    const settings = draft.settings || {};
    const modeBits = [
      settings.quizMode ? i18n.t("alter:result.quiz") : null,
      settings.assessmentMode ? i18n.t("alter:skill.evaluation-draft") : null,
      settings.requiredMode ? i18n.t("alter:result.required") : null,
      settings.allowMultipleResponses ? i18n.t("alter:result.multiple") : null,
      settings.allowResubmit ? i18n.t("alter:result.resubmit") : null,
    ].filter(Boolean);
    const access = normalizeActivityDraftAccess(draft.access);
    const memberAccess = formatActivityAccessGroups(access?.members);
    const writerAccess = formatActivityAccessGroups(access?.writers);
    const fields = draft.fields || [];
    return (
      <DraftPreviewShell
        title={draft.title || i18n.t("alter:result.activityDraft")}
        kindLabel={i18n.t("alter:aiTask.kind.activity")}
        meta={{
          label: draft.writeMode === "refine" ? i18n.t("alter:draft.refine") : i18n.t("alter:draft.writeNew"),
          variant: "neutral",
        }}
        summary={[
          formTypeLabel || i18n.t("alter:aiTask.kind.activity"),
          i18n.t(fields.length === 1 ? "alter:result.questionsOne" : "alter:result.questionsMany", { n: fields.length }),
          (draft.rubrics || []).length > 0 ? i18n.t(((draft.rubrics || []).length) === 1 ? "alter:result.rubricsOne" : "alter:result.rubricsMany", { n: (draft.rubrics || []).length }) : "",
          modeBits.join(", "),
        ]
          .filter(Boolean)
          .join(" · ")}
        source={
          <pre>
            {fields
              .map(
                (f) =>
                  `${f.label || i18n.t("alter:result.untitled")} · ${f.type || ""}\n${
                    Array.isArray(f.options) ? f.options.join(", ") : ""
                  }\n${f.content || ""}`
              )
              .join("\n\n")}
          </pre>
        }
        actions={
          <ApplyDraftButton
            draft={draft}
            applied={applied}
            visible={!!pageContext?.applyActivityDraft}
            onClick={() => onApply(msgId, draft)}
          />
        }
      >
        {draft.description ? (
          looksLikeRichDraftText(draft.description) ? (
            <DraftRichBody content={draft.description} />
          ) : (
            <p className={style.reviewComment}>{draft.description}</p>
          )
        ) : null}
        {modeBits.length > 0 || memberAccess || writerAccess ? (
          <div className={style.draftModeChips}>
            {modeBits.map((bit) => (
              <span key={String(bit)} className={style.skillTag}>
                {bit}
              </span>
            ))}
            {memberAccess ? (
              <span className={style.skillTag}>{i18n.t("alter:result.members", { who: memberAccess })}</span>
            ) : null}
            {writerAccess ? (
              <span className={style.skillTag}>{i18n.t("alter:result.writers", { who: writerAccess })}</span>
            ) : null}
          </div>
        ) : null}
        <div className={style.draftPreviewList}>
          {fields.map((f, i) => (
            <div key={`${msgId}-f-${i}`} className={style.draftFieldBlock}>
              <p className={style.draftFieldLabel}>
                {String(f.label || i18n.t("alter:result.untitled"))}
              </p>
              <p className={style.draftFieldValue}>
                {[
                  fieldTypeLabel(f.type) || f.type,
                  f.required ? i18n.t("alter:result.requiredField") : null,
                  f.gradingMethod ? i18n.t("alter:result.grading", { method: f.gradingMethod }) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {Array.isArray(f.options) && f.options.length ? (
                <div className={style.draftOptionList}>
                  {f.options.map((opt) => (
                    <span key={String(opt)} className={style.skillTag}>
                      {opt}
                    </span>
                  ))}
                </div>
              ) : null}
              {f.content ? <DraftRichBody content={String(f.content)} /> : null}
            </div>
          ))}
        </div>
        {(draft.rubrics || []).length > 0 ? (
          <div className={style.draftPreviewList}>
            {(draft.rubrics || []).map((r, i) => (
              <div key={`${msgId}-r-${i}`} className={style.draftFieldBlock}>
                <p className={style.draftFieldLabel}>
                  {r.title || i18n.t("alter:result.rubricN", { n: i + 1 })}
                </p>
                <div className={style.draftOptionList}>
                  {(r.levels || []).map((lv, li) => (
                    <span key={`${i}-${li}`} className={style.skillTag}>
                      {lv.label || i18n.t("alter:result.level")}
                      {lv.points != null ? ` ${lv.points}` : ""}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </DraftPreviewShell>
    );
  }

  if (draft && isFormDraft(draft)) {
    const typeLabel = adminFormTypeName(draft.formType);
    const isRefine = draft.writeMode === "refine";
    const current = pageContext?.getForm?.();
    const preview = applyFormDraftToBlocks(
      {
        title: current?.title || draft.title || "",
        blocks: current?.blocks || [],
      },
      {
        writeMode: draft.writeMode,
        title: draft.title,
        formType: draft.formType,
        blocks: draft.blocks,
        ops: draft.ops,
      } as TFormDraftApplyInput
    );
    const blocks = preview.blocks || [];
    return (
      <DraftPreviewShell
        title={i18n.t("alter:result.formPreview")}
        meta={{
          label: isRefine ? i18n.t("alter:result.partial") : i18n.t("alter:draft.writeNew"),
          variant: "neutral",
        }}
        summary={
          <>
            {i18n.t("alter:result.title", { title: draft.title || preview.title || "-" })}
            {typeLabel ? ` · ${typeLabel}` : ""}
            {isRefine
              ? i18n.t(((draft.ops || []).length) === 1 ? "alter:result.placesOne" : "alter:result.placesMany", { n: (draft.ops || []).length })
              : i18n.t(blocks.length === 1 ? "alter:result.blocksOne" : "alter:result.blocksMany", { n: blocks.length })}
          </>
        }
        source={
          <pre>
            {isRefine
              ? (draft.ops || [])
                  .map((op, i) => `${i + 1}. ${String(op.op || i18n.t("alter:result.edit"))}`)
                  .join("\n")
              : (draft.blocks || [])
                  .map((b, i) => `${i + 1}. ${String(b.type || "block")}`)
                  .join("\n")}
          </pre>
        }
        actions={
          <ApplyDraftButton
            draft={draft}
            applied={applied}
            visible
            label={
              !pageContext?.applyFormDraft
                ? i18n.t("alter:result.saveAsForm")
                : !isRefine && current?.formId && (current?.blocks || []).length > 0
                  ? i18n.t("alter:result.saveAsNewForm")
                  : undefined
            }
            onClick={() => onApply(msgId, draft)}
          />
        }
      >
        {blocks.length ? (
          <div className={style.draftFormPreview}>
            <EditorParser
              auth="view"
              type={formParserType(draft.formType || current?.formType)}
              data={{ data: blocks }}
            />
          </div>
        ) : (
          <p className={style.draftFieldValue}>{i18n.t("alter:result.noBlocks")}</p>
        )}
      </DraftPreviewShell>
    );
  }

  if (draft && isAssessmentGradeDraft(draft)) {
    const gradeFields =
      pageContext?.getAssessmentGradeContext?.()?.fields || [];
    const batchRows =
      Array.isArray(draft.rows) && draft.rows.length > 1 ? draft.rows : null;
    const single = batchRows
      ? null
      : {
          byField:
            draft.rows?.[0]?.byField || draft.byField || {},
          final: draft.rows?.[0]?.final || draft.final,
        };
    const fieldEntries = Object.entries(single?.byField || {});
    const current = pageContext?.getAssessmentGradeContext?.()?.currentDraft;
    let fill = 0;
    let skip = 0;
    for (const [fid, g] of fieldEntries) {
      const hasDraft =
        g.score != null ||
        !!String(g.comment || "").trim() ||
        Object.keys(g.byRubric || {}).length > 0;
      if (!hasDraft) continue;
      const cur = current?.byField?.[fid];
      const occupied =
        cur?.score != null ||
        !!String(cur?.comment || "").trim() ||
        Object.keys(cur?.byRubric || {}).length > 0;
      if (draft.fillEmptyOnly && occupied) skip += 1;
      else fill += 1;
    }
    return (
      <DraftPreviewShell
        title={i18n.t("alter:result.gradePreview")}
        meta={{
          label: draft.fillEmptyOnly ? i18n.t("alter:result.emptyOnly") : i18n.t("alter:result.overwrite"),
          variant: "neutral",
        }}
        summary={
          batchRows ? (
            <>
              {i18n.t(batchRows.length === 1 ? "alter:result.peopleOne" : "alter:result.peopleMany", { n: batchRows.length })}
            </>
          ) : (
            <>
              {i18n.t(fieldEntries.length === 1 ? "alter:result.itemCountOne" : "alter:result.itemCountMany", { n: fieldEntries.length })}
              {fill > 0 || skip > 0
                ? skip > 0 ? i18n.t("alter:result.plannedSkip", { fill, skip }) : i18n.t("alter:result.planned", { fill })
                : ""}
            </>
          )
        }
        source={
          <pre>
            {batchRows
              ? batchRows
                  .map((row) => {
                    const name = [
                      row.respondentName,
                      row.respondentId ? `(${row.respondentId})` : "",
                    ]
                      .filter(Boolean)
                      .join(" ");
                    return `${name || row.rowId}\n${row.final?.comment || ""}`;
                  })
                  .join("\n\n")
              : `${
                  single?.final?.comment
                    ? `${i18n.t("alter:result.overall")}\n${single.final.comment}\n\n`
                    : ""
                }${fieldEntries
                  .map(([fid, g]) => `${fid}\n${g.comment || ""}`)
                  .join("\n\n")}`}
          </pre>
        }
        actions={
          <ApplyDraftButton
            draft={draft}
            applied={applied}
            visible={!!pageContext?.applyGradeDraft}
            onClick={() => onApply(msgId, draft)}
          />
        }
      >
        {batchRows ? (
          <div className={style.draftPreviewList}>
            {batchRows.map((row) => {
              const name = [
                row.respondentName,
                row.respondentId ? `(${row.respondentId})` : "",
              ]
                .filter(Boolean)
                .join(" ");
              const comment = String(row.final?.comment || "").trim();
              const scores = Object.values(row.byField || {}).filter(
                (g) => g.score != null
              );
              return (
                <div key={row.rowId} className={style.draftFieldBlock}>
                  <p className={style.draftFieldLabel}>{name || i18n.t("alter:aiTask.kind.response")}</p>
                  <div className={style.draftOptionList}>
                    {scores.map((g, idx) => (
                      <span key={`${row.rowId}-${idx}`} className={style.skillTag}>
                        {i18n.t("alter:result.score", { n: g.score })}
                      </span>
                    ))}
                  </div>
                  {comment ? (
                    looksLikeRichDraftText(comment) ? (
                      <DraftRichBody content={comment} />
                    ) : (
                      <p className={style.draftFieldValue}>{comment}</p>
                    )
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {single?.final?.comment ? (
              <div className={style.draftFieldBlock}>
                <p className={style.draftFieldLabel}>{i18n.t("alter:result.overall")}</p>
                {looksLikeRichDraftText(single.final.comment) ? (
                  <DraftRichBody content={single.final.comment} />
                ) : (
                  <p className={style.draftFieldValue}>{single.final.comment}</p>
                )}
              </div>
            ) : null}
            <div className={style.draftPreviewList}>
              {fieldEntries.map(([fid, g], idx) => {
                const fieldMeta = gradeFields.find((f) => f.fieldId === fid);
                const rawLabel = fieldMeta?.label || "";
                const label =
                  rawLabel && !looksLikeUuid(rawLabel)
                    ? rawLabel
                    : rawLabel || i18n.t("alter:result.questionN", { n: idx + 1 });
                const comment = String(g.comment || "").trim();
                return (
                  <div key={fid} className={style.draftFieldBlock}>
                    <p className={style.draftFieldLabel}>{label}</p>
                    <div className={style.draftOptionList}>
                      {g.score != null ? (
                        <span className={style.skillTag}>{i18n.t("alter:result.score", { n: g.score })}</span>
                      ) : null}
                      {Object.entries(g.byRubric || {}).map(([rid, rg]) => {
                        const rubric = fieldMeta?.rubrics?.find(
                          (r) => r.id === rid
                        );
                        const lv = rubric?.levels?.find(
                          (l) => l.id === rg.levelId
                        );
                        return (
                          <span key={rid} className={style.skillTag}>
                            {lv?.label || rg.levelId || i18n.t("alter:result.level")}
                          </span>
                        );
                      })}
                    </div>
                    {comment ? (
                      looksLikeRichDraftText(comment) ? (
                        <DraftRichBody content={comment} />
                      ) : (
                        <p className={style.draftFieldValue}>{comment}</p>
                      )
                    ) : null}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </DraftPreviewShell>
    );
  }

  return null;
};

export { buildSearchCsv };
export default SkillDraftResult;
