/**
 * 턴 기록(#875, 소유자만). 에이전트 한 턴마다 남은 단계 요약과 적용된 턴 노트를 모아
 * 단계별 시간·모델 호출·실패, 노트별 빈도, 최근 턴의 흐름을 보인다. 질문 원문은 없다.
 * 보통 감사 기록과 따로 읽어 보통 기록의 최신 한도를 채우지 않는다.
 */
import i18n from "i18n";
import { useEffect, useMemo, useState } from "react";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TAlterAuditView } from "types/alterAudits";
import { AUDIT_PAGE_SIZE, auditQuery, formatAuditTime } from "./alterAuditModel";
import { formatMs, stageLine, summarizeNotes, summarizeOutcomes, summarizeStages } from "./turnTraceModel";
import style from "./Index.module.scss";

type Props = { academyId: string; fromDay: string; toDay: string };

const TurnTraceView = ({ academyId, fromDay, toDay }: Props) => {
  const { AlterAuditAPI } = useAPIv2();
  const [view, setView] = useState<TAlterAuditView | null>(null);
  const [loading, setLoading] = useState(false);
  const [visibleCount, setVisibleCount] = useState(AUDIT_PAGE_SIZE);

  useEffect(() => {
    if (!academyId) return;
    let alive = true;
    setLoading(true);
    AlterAuditAPI.RAlterAudits({ query: { ...auditQuery({ academyId, fromDay, toDay }), traces: "1" } })
      .then((result) => {
        if (!alive) return;
        setView(result);
        setVisibleCount(AUDIT_PAGE_SIZE);
      })
      .catch((err) => alive && ALERT_ERROR(err))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academyId, fromDay, toDay]);

  const records = useMemo(() => view?.records || [], [view]);
  const stages = useMemo(() => summarizeStages(records), [records]);
  const notes = useMemo(() => summarizeNotes(records, view?.noteWhen), [records, view]);
  const outcomes = useMemo(() => summarizeOutcomes(records), [records]);

  if (loading && !view) return <p className={style.empty}>{i18n.t("owner:trace.loading")}</p>;
  if (!view) return null;
  if (records.length === 0) return <p className={style.empty}>{i18n.t("owner:trace.empty")}</p>;

  return (
    <>
      <div className={style.metrics} aria-label={i18n.t("owner:trace.outcomes")}>
        {outcomes.map((one) => (
          <div key={one.code || "none"} className={style.metric}>
            <span className={style.metricLabel}>{one.label}</span>
            <strong>{one.turns.toLocaleString()}</strong>
          </div>
        ))}
      </div>
      {view.truncated && (
        <p className={style.note} role="note">
          {i18n.t("owner:trace.truncated", { n: view.limit })}
        </p>
      )}

      <section className={style.panel} aria-label={i18n.t("owner:trace.byStage")}>
        <div className={style.panelHead}>
          <h4 className={style.subtitle}>{i18n.t("owner:trace.byStage")}</h4>
          <span className={style.panelMeta}>{i18n.t(records.length === 1 ? "owner:trace.turnsOne" : "owner:trace.turnsMany", { n: records.length.toLocaleString() })}</span>
        </div>
        <ul className={style.skillList}>
          {stages.map((stage) => (
            <li key={stage.name} className={style.skillRow}>
              <span className={style.skillName}>{stage.name}</span>
              <span className={style.skillCalls}>
                {i18n.t("owner:trace.stageStat", { turns: stage.turns.toLocaleString(), avg: formatMs(stage.avgMs), max: formatMs(stage.maxMs) })}
                {stage.modelCalls ? i18n.t("owner:trace.modelCalls", { n: stage.modelCalls.toLocaleString() }) : ""}
                {stage.skipped ? i18n.t("owner:trace.skipped", { n: stage.skipped.toLocaleString() }) : ""}
              </span>
              <span className={`${style.skillDeny} ${stage.errors > 0 ? style.deny : ""}`}>
                {i18n.t("owner:trace.errors", { n: stage.errors.toLocaleString() })}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className={style.panel} aria-label={i18n.t("owner:trace.notesAria")}>
        <div className={style.panelHead}>
          <h4 className={style.subtitle}>{i18n.t("owner:trace.notes")}</h4>
          <span className={style.panelMeta}>{i18n.t("owner:audit.count", { n: notes.length })}</span>
        </div>
        {notes.length === 0 ? (
          <p className={style.empty}>{i18n.t("owner:trace.noNotes")}</p>
        ) : (
          <ul className={style.skillList}>
            {notes.map((note) => (
              <li key={note.id} className={style.skillRow} title={note.when || undefined}>
                <code className={style.skillName}>{note.id}</code>
                <span className={style.skillCalls}>{i18n.t(note.turns === 1 ? "owner:trace.turnsOne" : "owner:trace.turnsMany", { n: note.turns.toLocaleString() })}</span>
                <span className={style.skillDeny}>{note.when}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={style.panel} aria-label={i18n.t("owner:trace.recent")}>
        <div className={style.panelHead}>
          <h4 className={style.subtitle}>{i18n.t("owner:trace.recent")}</h4>
        </div>
        <ul className={style.recordList}>
          {records.slice(0, visibleCount).map((row, index) => (
            <li key={`${row.createdAt}-${index}`} className={style.record}>
              <span className={style.recordTime}>{formatAuditTime(row.createdAt)}</span>
              <div className={style.recordBody}>
                <div className={style.recordLine}>
                  <span className={style.recordWho}>{row.userName || row.userId || "-"}</span>
                  <span className={style.recordSkill}>{row.kind || "-"}</span>
                  <span className={`${style.decision} ${row.reasonCode === "TURN_OK" ? "" : style.decisionDeny}`}>
                    {outcomes.find((one) => one.code === row.reasonCode)?.label || row.reasonCode || "-"}
                  </span>
                </div>
                <div className={style.recordSub}>
                  <span className={style.query}>{stageLine(row.stages)}</span>
                  {row.noteIds?.length ? <code className={style.reason}>{row.noteIds.join(", ")}</code> : null}
                </div>
              </div>
              {typeof row.costEstimate === "number" && (
                <span className={style.recordCost}>{row.costEstimate.toLocaleString()}</span>
              )}
            </li>
          ))}
        </ul>
        {records.length > visibleCount && (
          <button type="button" className={style.moreBtn} onClick={() => setVisibleCount((count) => count + AUDIT_PAGE_SIZE)}>
            {i18n.t((records.length - visibleCount) === 1 ? "owner:trace.moreOne" : "owner:trace.moreMany", { n: (records.length - visibleCount).toLocaleString() })}
          </button>
        )}
      </section>
    </>
  );
};

export default TurnTraceView;
