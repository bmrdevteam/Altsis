/**
 * 턴 기록(#875, 소유자만). 에이전트 한 턴마다 남은 단계 요약과 적용된 턴 노트를 모아
 * 단계별 시간·모델 호출·실패, 노트별 빈도, 최근 턴의 흐름을 보인다. 질문 원문은 없다.
 * 보통 감사 기록과 따로 읽어 보통 기록의 최신 한도를 채우지 않는다.
 */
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

  if (loading && !view) return <p className={style.empty}>턴 기록을 불러오는 중…</p>;
  if (!view) return null;
  if (records.length === 0) return <p className={style.empty}>이 기간에 남은 턴 기록이 없습니다.</p>;

  return (
    <>
      <div className={style.metrics} aria-label="턴 결과">
        {outcomes.map((one) => (
          <div key={one.code || "none"} className={style.metric}>
            <span className={style.metricLabel}>{one.label}</span>
            <strong>{one.turns.toLocaleString()}</strong>
          </div>
        ))}
      </div>
      {view.truncated && (
        <p className={style.note} role="note">
          턴 기록이 많아 최근 {view.limit}턴만 요약했습니다. 기간을 좁혀 보세요.
        </p>
      )}

      <section className={style.panel} aria-label="단계별">
        <div className={style.panelHead}>
          <h4 className={style.subtitle}>단계별</h4>
          <span className={style.panelMeta}>{records.length.toLocaleString()}턴</span>
        </div>
        <ul className={style.skillList}>
          {stages.map((stage) => (
            <li key={stage.name} className={style.skillRow}>
              <span className={style.skillName}>{stage.name}</span>
              <span className={style.skillCalls}>
                {stage.turns.toLocaleString()}턴 · 평균 {formatMs(stage.avgMs)} · 최대 {formatMs(stage.maxMs)}
                {stage.modelCalls ? ` · 모델 ${stage.modelCalls.toLocaleString()}회` : ""}
                {stage.skipped ? ` · 건너뜀 ${stage.skipped.toLocaleString()}` : ""}
              </span>
              <span className={`${style.skillDeny} ${stage.errors > 0 ? style.deny : ""}`}>
                실패 {stage.errors.toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className={style.panel} aria-label="턴 노트">
        <div className={style.panelHead}>
          <h4 className={style.subtitle}>붙은 턴 노트</h4>
          <span className={style.panelMeta}>{notes.length}개</span>
        </div>
        {notes.length === 0 ? (
          <p className={style.empty}>붙은 턴 노트가 없습니다.</p>
        ) : (
          <ul className={style.skillList}>
            {notes.map((note) => (
              <li key={note.id} className={style.skillRow} title={note.when || undefined}>
                <code className={style.skillName}>{note.id}</code>
                <span className={style.skillCalls}>{note.turns.toLocaleString()}턴</span>
                <span className={style.skillDeny}>{note.when}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={style.panel} aria-label="최근 턴">
        <div className={style.panelHead}>
          <h4 className={style.subtitle}>최근 턴</h4>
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
            더 보기 (남은 {(records.length - visibleCount).toLocaleString()}턴)
          </button>
        )}
      </section>
    </>
  );
};

export default TurnTraceView;
