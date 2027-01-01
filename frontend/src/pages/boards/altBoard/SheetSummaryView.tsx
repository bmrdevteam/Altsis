import i18n from "i18n";
import { Ref, useCallback, useMemo, useState } from "react";
import style from "./altBoard.module.scss";
import { avgOfFinalKey, avgOfKey } from "./pointsKeys";
import { TAltForm, TAltFormField } from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import { buildSheetSummary, TSummaryBarItem } from "./sheetSummary";
import { barTones, ChartTypeToggle, defaultChartType, SummaryChart, TChartType } from "./SheetSummaryChart";

type Props = {
  form: TAltForm;
  /** 찾기·필터로 거른 응답 */
  rows: TAltSheetRow[];
  /** 거르기 전의 응답 */
  allRows: TAltSheetRow[];
  visibleFields: TAltFormField[];
  canManage: boolean;
  printRootRef?: Ref<HTMLDivElement>;
  printTitle?: string;
};

const TextList = ({
  texts,
  answerCount,
}: {
  texts: string[];
  answerCount: number;
}) => {
  const [open, setOpen] = useState(false);
  if (answerCount === 0) {
    return <div className={style.sheetSummaryEmptyHint}>{i18n.t("forms:summary.noResponses")}</div>;
  }
  return (
    <div className={style.sheetSummaryTextBlock}>
      <button
        type="button"
        className={style.sheetSummaryTextToggle}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? i18n.t("forms:summary.hide") : i18n.t(answerCount === 1 ? "forms:summary.showNOne" : "forms:summary.showNMany", { n: answerCount })}
      </button>
      {open && (
        <ul className={style.sheetSummaryTextList}>
          {texts.map((t, i) => (
            <li
              key={`${i}_${t.slice(0, 24)}`}
              className={style.sheetSummaryTextItem}
            >
              {t}
            </li>
          ))}
          {answerCount > texts.length && (
            <li className={style.sheetSummaryTextMore}>
              {i18n.t("forms:summary.moreN", { n: answerCount - texts.length })}
            </li>
          )}
        </ul>
      )}
    </div>
  );
};

const SheetSummaryView = ({
  form,
  rows,
  allRows,
  visibleFields,
  canManage,
  printRootRef,
  printTitle,
}: Props) => {
  const summary = useMemo(
    () =>
      buildSheetSummary({
        form,
        rows,
        fields: visibleFields,
        includeAssessment: canManage,
      }),
    [form, rows, visibleFields, canManage]
  );

  const filtered = allRows.length !== rows.length;
  const tones = useMemo(
    () => barTones(filtered ? buildSheetSummary({ form, rows: allRows, fields: visibleFields, includeAssessment: canManage }) : summary),
    [filtered, summary, form, allRows, visibleFields, canManage]
  );

  const [chartTypes, setChartTypes] = useState<Record<string, TChartType>>({});

  const resolveChartType = useCallback(
    (key: string, bars: TSummaryBarItem[]): TChartType =>
      chartTypes[key] ?? defaultChartType(bars),
    [chartTypes]
  );

  const setChartType = (key: string, next: TChartType) => {
    setChartTypes((prev) => ({ ...prev, [key]: next }));
  };

  if (rows.length === 0) {
    return <div className={style.sheetEmpty}>{i18n.t("forms:sheet.doc.none")}</div>;
  }

  return (
    <div ref={printRootRef} className={style.sheetSummary}>
      {printTitle ? (
        <div className={style.printTitle}>{printTitle}</div>
      ) : null}

      <div className={style.sheetSummaryMeta}>
        {filtered
          ? i18n.t("forms:summary.filtered", { n: summary.totalRows, total: allRows.length })
          : i18n.t(summary.totalRows === 1 ? "forms:summary.totalOne" : "forms:summary.totalMany", { n: summary.totalRows })}
      </div>

      {summary.quiz && (
        <section className={style.sheetSummaryCard}>
          <div className={style.sheetSummaryCardHeader}>
            <h3 className={style.sheetSummaryCardTitle}>{i18n.t("forms:summary.quiz")}</h3>
            <div className={style.sheetSummaryCardHeaderRight}>
              <span className={style.sheetSummaryCardCount}>
                {i18n.t(summary.quiz.answered === 1 ? "forms:summary.answersOne" : "forms:summary.answersMany", { n: summary.quiz.answered })}
              </span>
              <ChartTypeToggle
                value={resolveChartType("quiz", summary.quiz.bars)}
                onChange={(next) => setChartType("quiz", next)}
              />
            </div>
          </div>
          <div className={style.sheetSummaryAverage}>
            <span className={style.sheetSummaryAverageNumber}>
              {summary.quiz.average.toFixed(1)}
            </span>
            <span className={style.sheetSummaryAverageLabel}>
              {summary.quiz.max != null
                ? i18n.t(avgOfKey(summary.quiz.max), { max: summary.quiz.max })
                : i18n.t("forms:summary.avg")}
            </span>
          </div>
          <SummaryChart
            bars={summary.quiz.bars}
            total={summary.quiz.answered}
            chartType={resolveChartType("quiz", summary.quiz.bars)}
            tones={tones.quiz}
          />
        </section>
      )}

      {summary.assessment && (
        <section className={style.sheetSummaryCard}>
          <div className={style.sheetSummaryCardHeader}>
            <h3 className={style.sheetSummaryCardTitle}>{i18n.t("forms:summary.assess")}</h3>
            {summary.assessment.scoreBars.length > 0 && (
              <div className={style.sheetSummaryCardHeaderRight}>
                <ChartTypeToggle
                  value={resolveChartType(
                    "assessment",
                    summary.assessment.scoreBars
                  )}
                  onChange={(next) => setChartType("assessment", next)}
                />
              </div>
            )}
          </div>
          <div className={style.sheetSummaryStatusRow}>
            <span>{i18n.t("forms:summary.finalized", { n: summary.assessment.finalized })}</span>
            <span>{i18n.t("forms:summary.draft", { n: summary.assessment.draft })}</span>
            <span>{i18n.t("forms:summary.ungraded", { n: summary.assessment.ungraded })}</span>
          </div>
          {summary.assessment.averageScore != null && (
            <div className={style.sheetSummaryAverage}>
              <span className={style.sheetSummaryAverageNumber}>
                {summary.assessment.averageScore.toFixed(1)}
              </span>
              <span className={style.sheetSummaryAverageLabel}>
                {summary.assessment.averageMax != null
                  ? i18n.t(avgOfFinalKey(summary.assessment.averageMax.toFixed(0)), { max: summary.assessment.averageMax.toFixed(0) })
                  : i18n.t("forms:summary.avgFinal")}
              </span>
            </div>
          )}
          {summary.assessment.scoreBars.length > 0 && (
            <SummaryChart
              bars={summary.assessment.scoreBars}
              total={summary.assessment.finalized}
              chartType={resolveChartType(
                "assessment",
                summary.assessment.scoreBars
              )}
              tones={tones.assessment}
            />
          )}
        </section>
      )}

      {summary.fields.map((field) => {
        const fieldKey = `field:${field.fieldId}`;
        const fieldBars = field.bars || [];
        return (
          <section key={field.fieldId} className={style.sheetSummaryCard}>
            <div className={style.sheetSummaryCardHeader}>
              <h3 className={style.sheetSummaryCardTitle}>{field.label}</h3>
              <div className={style.sheetSummaryCardHeaderRight}>
                <span className={style.sheetSummaryCardCount}>
                  {i18n.t(field.answerCount === 1 ? "forms:summary.answersOne" : "forms:summary.answersMany", { n: field.answerCount })}
                </span>
                {field.kind === "bars" && (
                  <ChartTypeToggle
                    value={resolveChartType(fieldKey, fieldBars)}
                    onChange={(next) => setChartType(fieldKey, next)}
                  />
                )}
              </div>
            </div>

            {field.average != null && (
              <div className={style.sheetSummaryAverage}>
                <span className={style.sheetSummaryAverageNumber}>
                  {field.average.toFixed(1)}
                </span>
                <span className={style.sheetSummaryAverageLabel}>{i18n.t("forms:summary.average")}</span>
              </div>
            )}

            {field.kind === "bars" && (
              <SummaryChart
                bars={fieldBars}
                total={field.answerCount}
                chartType={resolveChartType(fieldKey, fieldBars)}
                tones={tones[fieldKey]}
              />
            )}
            {field.kind === "list" && (
              <TextList
                texts={field.texts || []}
                answerCount={field.answerCount}
              />
            )}

            {field.assessment && (
              <div className={style.sheetSummaryAssessmentBlock}>
                <div className={style.sheetSummaryAssessmentTitle}>{i18n.t("forms:summary.assessSummary")}</div>
                {field.assessment.method === "manual_score" && (
                  <>
                    {field.assessment.scoreAverage != null && (
                      <div className={style.sheetSummaryAverage}>
                        <span className={style.sheetSummaryAverageNumber}>
                          {field.assessment.scoreAverage.toFixed(1)}
                        </span>
                        <span className={style.sheetSummaryAverageLabel}>
                          {i18n.t("forms:summary.avgFinal")}
                        </span>
                      </div>
                    )}
                    <div className={style.sheetSummarySubChartHeader}>
                      <ChartTypeToggle
                        value={resolveChartType(
                          `${fieldKey}:score`,
                          field.assessment.scoreBars || []
                        )}
                        onChange={(next) =>
                          setChartType(`${fieldKey}:score`, next)
                        }
                      />
                    </div>
                    <SummaryChart
                      bars={field.assessment.scoreBars || []}
                      total={
                        (field.assessment.scoreBars || []).reduce(
                          (s, b) => s + b.count,
                          0
                        ) || 0
                      }
                      chartType={resolveChartType(
                        `${fieldKey}:score`,
                        field.assessment.scoreBars || []
                      )}
                      tones={tones[`${fieldKey}:score`]}
                    />
                  </>
                )}
                {field.assessment.method === "rubric" &&
                  (field.assessment.rubricGroups || []).map((group) => {
                    const rubricKey = `${fieldKey}:rubric:${group.rubricId}`;
                    return (
                      <div
                        key={group.rubricId}
                        className={style.sheetSummaryRubricGroup}
                      >
                        <div className={style.sheetSummarySubChartHeader}>
                          <div className={style.sheetSummaryRubricTitle}>
                            {group.rubricTitle}
                          </div>
                          <ChartTypeToggle
                            value={resolveChartType(rubricKey, group.bars)}
                            onChange={(next) => setChartType(rubricKey, next)}
                          />
                        </div>
                        <SummaryChart
                          bars={group.bars}
                          total={
                            group.bars.reduce((s, b) => s + b.count, 0) || 0
                          }
                          chartType={resolveChartType(rubricKey, group.bars)}
                          tones={tones[rubricKey]}
                        />
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};

export default SheetSummaryView;
