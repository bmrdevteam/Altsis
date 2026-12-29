/**
 * Alter 감사 로그 화면. 소유자는 학원을 골라 모든 필드와 비용을, 학원 관리자는 자기 학원의 요약 필드를 본다.
 * 서버가 권한에 따라 필드를 걸러 주며, 열람 자체도 감사 로그에 남는다. 내려받기는 없다.
 *
 * 기록이 쌓여도 화면이 길어지지 않도록 기본 기간은 7일, 기록은 날짜별로 묶어 10건씩 보이고,
 * 스킬·도구별 표는 상위 5개만 먼저 보인다.
 */
import i18n from "i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import Svg from "assets/svg/Svg";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TAlterAuditView } from "types/alterAudits";
import { PlanHint } from "../Plans/Index";
import {
  AUDIT_PAGE_SIZE,
  DECISIONS,
  decisionLabel,
  kindLabel,
  presetLabel,
  RANGE_PRESETS,
  SKILL_PREVIEW_COUNT,
  auditQuery,
  dayInput,
  KIND_FILTERS,
  filterAudits,
  formatAuditDay,
  formatAuditTime,
  groupAuditsByDay,
  groupAuditsByTask,
  matchesPreset,
  percent,
  skillLabel,
  skillRows,
} from "./alterAuditModel";
import AuditRecordRow from "./AuditRecordRow";
import TurnTraceView from "./TurnTraceView";
import style from "./Index.module.scss";

type Props = {
  academyId: string;
  /** 소유자 화면이면 비용과 전체 필드 칸을 보인다(서버도 소유자에게만 준다). */
  isOwner?: boolean;
};

const DEFAULT_DAYS = 7;

const AlterAudit = ({ academyId, isOwner = false }: Props) => {
  const { AlterAuditAPI } = useAPIv2();
  const [fromDay, setFromDay] = useState(() => dayInput(DEFAULT_DAYS - 1));
  const [toDay, setToDay] = useState(() => dayInput(0));
  const [view, setView] = useState<TAlterAuditView | null>(null);
  const [loading, setLoading] = useState(false);
  const [denied, setDenied] = useState(false);
  const [decision, setDecision] = useState("");
  const [kind, setKind] = useState("");
  // 날짜별 또는 단계 계획이 있는 작업별로 묶어 보기(#879 Q3).
  const [byTask, setByTask] = useState(false);
  const [text, setText] = useState("");
  const [visibleCount, setVisibleCount] = useState(AUDIT_PAGE_SIZE);
  const [showAllSkills, setShowAllSkills] = useState(false);
  const [showCustomRange, setShowCustomRange] = useState(false);
  // 턴 기록(#875, 소유자만): 읽은 기간으로 단계·노트 요약을 따로 읽는다.
  const [showTraces, setShowTraces] = useState(false);
  const [loadedRange, setLoadedRange] = useState({ fromDay, toDay });

  const load = useCallback(
    async (range: { fromDay: string; toDay: string }) => {
      if (!academyId) return;
      setLoadedRange(range);
      setLoading(true);
      try {
        const result = await AlterAuditAPI.RAlterAudits({
          query: auditQuery({ academyId, ...range }),
        });
        setView(result);
        setDenied(false);
        setVisibleCount(AUDIT_PAGE_SIZE);
      } catch (err: any) {
        if (err?.response?.status === 403) setDenied(true);
        else ALERT_ERROR(err);
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [academyId],
  );

  useEffect(() => {
    setView(null);
    setDecision("");
    setKind("");
    setText("");
    setShowAllSkills(false);
    // 학원이 바뀌면 처음 범위로 다시 읽는다. 직접 고른 날짜는 「조회」를 눌러 읽는다.
    const range = { fromDay: dayInput(DEFAULT_DAYS - 1), toDay: dayInput(0) };
    setFromDay(range.fromDay);
    setToDay(range.toDay);
    load(range);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academyId]);

  // 거르는 조건이 바뀌면 처음 한 쪽부터 다시 보인다.
  useEffect(() => {
    setVisibleCount(AUDIT_PAGE_SIZE);
  }, [decision, kind, text, byTask]);

  const rows = useMemo(
    () => (view ? filterAudits(view.records, { decision, kind, text }) : []),
    [view, decision, kind, text],
  );
  const groups = useMemo(
    () => groupAuditsByDay(rows.slice(0, visibleCount)),
    [rows, visibleCount],
  );
  const tasks = useMemo(() => groupAuditsByTask(rows), [rows]);
  const skills = useMemo(
    () => (view ? skillRows(view.metrics.bySkill) : []),
    [view],
  );
  const shownSkills = showAllSkills
    ? skills
    : skills.slice(0, SKILL_PREVIEW_COUNT);
  const remaining = byTask ? tasks.length - visibleCount : rows.length - visibleCount;

  const applyPreset = (days: number) => {
    const range = { fromDay: dayInput(days - 1), toDay: dayInput(0) };
    setFromDay(range.fromDay);
    setToDay(range.toDay);
    setShowCustomRange(false);
    load(range);
  };

  const activePreset = RANGE_PRESETS.find((preset) =>
    matchesPreset(fromDay, toDay, preset.days),
  );

  if (denied) {
    return (
      <div className={style.root}>
        <p className={style.desc}>
          {i18n.t("owner:audit.denied")}
        </p>
      </div>
    );
  }

  return (
    <div className={style.root}>
      <div className={style.head}>
        <h3 className={style.title}>{i18n.t("owner:audit.title")}</h3>
        <PlanHint align="left" label={i18n.t("owner:audit.hintLabel")} text={i18n.t("owner:audit.hint")} />
      </div>

      <div className={style.rangeBar}>
        <div className={style.segment} role="group" aria-label={i18n.t("owner:audit.period")}>
          {RANGE_PRESETS.map((preset) => (
            <button
              key={preset.days}
              type="button"
              className={`${style.segmentBtn} ${
                !showCustomRange && activePreset?.days === preset.days
                  ? style.segmentBtnActive
                  : ""
              }`}
              aria-pressed={
                !showCustomRange && activePreset?.days === preset.days
              }
              disabled={loading}
              onClick={() => applyPreset(preset.days)}
            >
              {presetLabel(preset.key)}
            </button>
          ))}
          <button
            type="button"
            className={`${style.segmentBtn} ${
              showCustomRange || !activePreset ? style.segmentBtnActive : ""
            }`}
            aria-pressed={showCustomRange || !activePreset}
            aria-expanded={showCustomRange}
            onClick={() => setShowCustomRange((v) => !v)}
          >
            <Svg type="calender" width="14px" height="14px" />
            {i18n.t("owner:audit.custom")}
          </button>
        </div>
        {isOwner && (
          <button
            type="button"
            className={`${style.segmentBtn} ${showTraces ? style.segmentBtnActive : ""}`}
            aria-pressed={showTraces}
            onClick={() => setShowTraces((v) => !v)}
          >
            {i18n.t("owner:audit.traces")}
          </button>
        )}
        {loading && (
          <span className={style.loading} aria-live="polite">
            {i18n.t("owner:audit.loading")}
          </span>
        )}
      </div>

      {showCustomRange && (
        <div className={style.customRange}>
          <input
            type="date"
            aria-label={i18n.t("owner:col.start")}
            value={fromDay}
            max={toDay || undefined}
            onChange={(e) => setFromDay(e.target.value)}
          />
          <span aria-hidden="true">~</span>
          <input
            type="date"
            aria-label={i18n.t("owner:col.end")}
            value={toDay}
            min={fromDay || undefined}
            onChange={(e) => setToDay(e.target.value)}
          />
          <button
            type="button"
            className={style.primaryBtn}
            disabled={loading}
            onClick={() => load({ fromDay, toDay })}
          >
            {i18n.t("owner:audit.query")}
          </button>
        </div>
      )}

      {isOwner && showTraces && <TurnTraceView academyId={academyId} {...loadedRange} />}
      {view && !(isOwner && showTraces) && (
        <>
          <div className={style.metrics} aria-label={i18n.t("owner:audit.summary")}>
            <div className={style.metric}>
              <span className={style.metricLabel}>{i18n.t("owner:audit.callsLabel")}</span>
              <strong>{view.metrics.calls.toLocaleString()}</strong>
            </div>
            <div className={style.metric}>
              <span className={style.metricLabel}>{i18n.t("owner:audit.denies")}</span>
              <strong>
                {view.metrics.denies.toLocaleString()}
                <small>{percent(view.metrics.denyRate)}</small>
              </strong>
            </div>
            {isOwner && typeof view.metrics.costEstimate === "number" && (
              <div className={style.metric}>
                <span className={style.metricLabel}>{i18n.t("owner:audit.cost")}</span>
                <strong>{view.metrics.costEstimate.toLocaleString()}</strong>
              </div>
            )}
          </div>
          {view.truncated && (
            <p className={style.note} role="note">
              {i18n.t("owner:audit.truncated", { n: view.limit })}
            </p>
          )}

          {skills.length > 0 && (
            <section className={style.panel} aria-label={i18n.t("owner:audit.bySkill")}>
              <div className={style.panelHead}>
                <h4 className={style.subtitle}>{i18n.t("owner:audit.bySkill")}</h4>
                <span className={style.panelMeta}>{i18n.t("owner:audit.count", { n: skills.length })}</span>
              </div>
              <ul className={style.skillList}>
                {shownSkills.map((row) => (
                  <li key={row.id} className={style.skillRow}>
                    <span className={style.skillName}>
                      {skillLabel(row.id)}
                    </span>
                    <span className={style.skillCalls}>
                      {i18n.t(row.calls === 1 ? "owner:audit.callsOne" : "owner:audit.callsMany", { n: row.calls.toLocaleString() })}
                    </span>
                    <span
                      className={`${style.skillDeny} ${
                        row.denies > 0 ? style.deny : ""
                      }`}
                    >
                      {i18n.t("owner:audit.denyStat", { n: row.denies.toLocaleString(), rate: percent(row.denyRate) })}
                    </span>
                  </li>
                ))}
              </ul>
              {skills.length > SKILL_PREVIEW_COUNT && (
                <button
                  type="button"
                  className={style.moreBtn}
                  aria-expanded={showAllSkills}
                  onClick={() => setShowAllSkills((v) => !v)}
                >
                  {showAllSkills
                    ? i18n.t("owner:audit.fold")
                    : i18n.t("owner:audit.moreSkills", { n: skills.length - SKILL_PREVIEW_COUNT })}
                </button>
              )}
            </section>
          )}

          <section className={style.panel} aria-label={i18n.t("owner:audit.recordsTitle")}>
            <div className={style.panelHead}>
              <h4 className={style.subtitle}>{i18n.t("owner:audit.recordsTitle")}</h4>
              <span className={style.panelMeta}>
                {i18n.t(rows.length === 1 ? "owner:audit.recordsOne" : "owner:audit.recordsMany", { n: rows.length.toLocaleString() })}
              </span>
            </div>
            <div className={style.filters}>
              <select
                aria-label={i18n.t("owner:audit.decisionAria")}
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
              >
                <option value="">{i18n.t("owner:audit.allDecisions")}</option>
                {DECISIONS.map((value) => (
                  <option key={value} value={value}>
                    {decisionLabel(value)}
                  </option>
                ))}
              </select>
              <select aria-label={i18n.t("owner:audit.kindAria")} value={kind} onChange={(e) => setKind(e.target.value)}>
                {KIND_FILTERS.map((one) => (
                  <option key={one.value} value={one.value}>
                    {kindLabel(one.key)}
                  </option>
                ))}
              </select>
              <select aria-label={i18n.t("owner:audit.groupAria")} value={byTask ? "task" : "day"} onChange={(e) => setByTask(e.target.value === "task")}>
                <option value="day">{i18n.t("owner:audit.byDay")}</option>
                <option value="task">{i18n.t("owner:audit.byTask")}</option>
              </select>
              <div className={style.search}>
                <Svg type="search" width="14px" height="14px" />
                <input
                  type="search"
                  aria-label={i18n.t("owner:audit.find")}
                  value={text}
                  placeholder={i18n.t("owner:audit.findPlaceholder")}
                  onChange={(e) => setText(e.target.value)}
                />
              </div>
            </div>

            {byTask && rows.length > 0 && tasks.length === 0 ? (
              <p className={style.empty}>{i18n.t("owner:audit.noTasks")}</p>
            ) : byTask ? (
              tasks.slice(0, visibleCount).map((task) => (
                <div key={task.taskId} className={style.dayGroup}>
                  <div className={style.dayLabel}>
                    {i18n.t(task.rows.length === 1 ? "owner:audit.taskHeadOne" : "owner:audit.taskHeadMany", { time: formatAuditTime(task.rows[0].createdAt), n: task.rows.length })}
                  </div>
                  <ul className={style.recordList}>
                    {task.rows.map((row, index) => (
                      <AuditRecordRow key={`${row.createdAt}-${index}`} row={row} isOwner={isOwner} showStep />
                    ))}
                  </ul>
                </div>
              ))
            ) : rows.length === 0 ? (
              <p className={style.empty}>{i18n.t("owner:audit.empty")}</p>
            ) : (
              <>
                {groups.map((group) => (
                  <div key={group.day} className={style.dayGroup}>
                    <div className={style.dayLabel}>
                      {formatAuditDay(group.day)}
                    </div>
                    <ul className={style.recordList}>
                      {group.rows.map((row, index) => (
                        <AuditRecordRow key={`${row.createdAt}-${index}`} row={row} isOwner={isOwner} />
                      ))}
                    </ul>
                  </div>
                ))}
              </>
            )}
            {remaining > 0 && (
              <button type="button" className={style.moreBtn} onClick={() => setVisibleCount((count) => count + AUDIT_PAGE_SIZE)}>
                {i18n.t(byTask ? "owner:audit.moreTasks" : "owner:audit.moreRecords", { n: Math.min(remaining, AUDIT_PAGE_SIZE), left: remaining.toLocaleString() })}
              </button>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default AlterAudit;
