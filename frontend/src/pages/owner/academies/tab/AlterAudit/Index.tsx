/**
 * Alter 감사 로그 화면. 소유자는 학원을 골라 모든 필드와 비용을, 학원 관리자는 자기 학원의 요약 필드를 본다.
 * 서버가 권한에 따라 필드를 걸러 주며, 열람 자체도 감사 로그에 남는다. 내려받기는 없다.
 *
 * 기록이 쌓여도 화면이 길어지지 않도록 기본 기간은 7일, 기록은 날짜별로 묶어 10건씩 보이고,
 * 스킬·도구별 표는 상위 5개만 먼저 보인다.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Svg from "assets/svg/Svg";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TAlterAuditView } from "types/alterAudits";
import { PlanHint } from "../Plans/Index";
import {
  AUDIT_PAGE_SIZE,
  DECISION_LABELS,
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

const AUDIT_HINT =
  "Alter가 도구와 스킬을 부르거나 거절한 기록입니다. 질문 원문과 모델 답, 학생 정보는 저장하지 않고, 질문은 가린 요약만 남깁니다. 기록은 다음 학년도 끝까지 보관된 뒤 지워집니다. 이 화면을 연 것도 기록에 남습니다.";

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
          감사 로그는 학원 소유자와 관리자만 볼 수 있습니다.
        </p>
      </div>
    );
  }

  return (
    <div className={style.root}>
      <div className={style.head}>
        <h3 className={style.title}>Alter 감사 로그</h3>
        <PlanHint align="left" label="감사 로그 안내" text={AUDIT_HINT} />
      </div>

      <div className={style.rangeBar}>
        <div className={style.segment} role="group" aria-label="기간">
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
              {preset.label}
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
            직접
          </button>
        </div>
        {isOwner && (
          <button
            type="button"
            className={`${style.segmentBtn} ${showTraces ? style.segmentBtnActive : ""}`}
            aria-pressed={showTraces}
            onClick={() => setShowTraces((v) => !v)}
          >
            턴 기록
          </button>
        )}
        {loading && (
          <span className={style.loading} aria-live="polite">
            불러오는 중…
          </span>
        )}
      </div>

      {showCustomRange && (
        <div className={style.customRange}>
          <input
            type="date"
            aria-label="시작"
            value={fromDay}
            max={toDay || undefined}
            onChange={(e) => setFromDay(e.target.value)}
          />
          <span aria-hidden="true">~</span>
          <input
            type="date"
            aria-label="끝"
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
            조회
          </button>
        </div>
      )}

      {isOwner && showTraces && <TurnTraceView academyId={academyId} {...loadedRange} />}
      {view && !(isOwner && showTraces) && (
        <>
          <div className={style.metrics} aria-label="요약">
            <div className={style.metric}>
              <span className={style.metricLabel}>호출</span>
              <strong>{view.metrics.calls.toLocaleString()}</strong>
            </div>
            <div className={style.metric}>
              <span className={style.metricLabel}>거절</span>
              <strong>
                {view.metrics.denies.toLocaleString()}
                <small>{percent(view.metrics.denyRate)}</small>
              </strong>
            </div>
            {isOwner && typeof view.metrics.costEstimate === "number" && (
              <div className={style.metric}>
                <span className={style.metricLabel}>추정 비용</span>
                <strong>{view.metrics.costEstimate.toLocaleString()}</strong>
              </div>
            )}
          </div>
          {view.truncated && (
            <p className={style.note} role="note">
              기록이 많아 최근 {view.limit}건만 불러왔습니다. 요약도 이 기록
              기준입니다. 기간을 좁혀 보세요.
            </p>
          )}

          {skills.length > 0 && (
            <section className={style.panel} aria-label="스킬·도구별">
              <div className={style.panelHead}>
                <h4 className={style.subtitle}>스킬·도구별</h4>
                <span className={style.panelMeta}>{skills.length}개</span>
              </div>
              <ul className={style.skillList}>
                {shownSkills.map((row) => (
                  <li key={row.id} className={style.skillRow}>
                    <span className={style.skillName}>
                      {skillLabel(row.id)}
                    </span>
                    <span className={style.skillCalls}>
                      {row.calls.toLocaleString()}회
                    </span>
                    <span
                      className={`${style.skillDeny} ${
                        row.denies > 0 ? style.deny : ""
                      }`}
                    >
                      거절 {row.denies.toLocaleString()} ·{" "}
                      {percent(row.denyRate)}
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
                    ? "접기"
                    : `${skills.length - SKILL_PREVIEW_COUNT}개 더 보기`}
                </button>
              )}
            </section>
          )}

          <section className={style.panel} aria-label="기록">
            <div className={style.panelHead}>
              <h4 className={style.subtitle}>기록</h4>
              <span className={style.panelMeta}>
                {rows.length.toLocaleString()}건
              </span>
            </div>
            <div className={style.filters}>
              <select
                aria-label="판정"
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
              >
                <option value="">전체 판정</option>
                {Object.entries(DECISION_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <select aria-label="종류" value={kind} onChange={(e) => setKind(e.target.value)}>
                {KIND_FILTERS.map((one) => (
                  <option key={one.value} value={one.value}>
                    {one.label}
                  </option>
                ))}
              </select>
              <select aria-label="묶기" value={byTask ? "task" : "day"} onChange={(e) => setByTask(e.target.value === "task")}>
                <option value="day">날짜별</option>
                <option value="task">작업별</option>
              </select>
              <div className={style.search}>
                <Svg type="search" width="14px" height="14px" />
                <input
                  type="search"
                  aria-label="찾기"
                  value={text}
                  placeholder="사람, 스킬, 사유, 질문"
                  onChange={(e) => setText(e.target.value)}
                />
              </div>
            </div>

            {byTask && rows.length > 0 && tasks.length === 0 ? (
              <p className={style.empty}>여러 단계로 나눈 작업 기록이 없습니다.</p>
            ) : byTask ? (
              tasks.slice(0, visibleCount).map((task) => (
                <div key={task.taskId} className={style.dayGroup}>
                  <div className={style.dayLabel}>
                    작업 · {formatAuditTime(task.rows[0].createdAt)} 시작 · 기록 {task.rows.length}건
                  </div>
                  <ul className={style.recordList}>
                    {task.rows.map((row, index) => (
                      <AuditRecordRow key={`${row.createdAt}-${index}`} row={row} isOwner={isOwner} showStep />
                    ))}
                  </ul>
                </div>
              ))
            ) : rows.length === 0 ? (
              <p className={style.empty}>기록이 없습니다.</p>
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
                {Math.min(remaining, AUDIT_PAGE_SIZE)}
                {byTask ? "개" : "건"} 더 보기 (남은 {remaining.toLocaleString()}
                {byTask ? "개" : "건"})
              </button>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default AlterAudit;
