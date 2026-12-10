/**
 * Alter 감사 로그 화면. 소유자는 학원을 골라 모든 필드와 비용을, 학원 관리자는 자기 학원의 요약 필드를 본다.
 * 서버가 권한에 따라 필드를 걸러 주며, 열람 자체도 감사 로그에 남는다. 내려받기는 없다.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TAlterAuditView } from "types/alterAudits";
import {
  DECISION_LABELS,
  auditQuery,
  dayInput,
  decisionLabel,
  filterAudits,
  formatAuditTime,
  percent,
  skillLabel,
  skillRows,
} from "./alterAuditModel";
import style from "./Index.module.scss";

type Props = {
  academyId: string;
  /** 소유자 화면이면 비용과 전체 필드 칸을 보인다(서버도 소유자에게만 준다). */
  isOwner?: boolean;
};

const AlterAudit = ({ academyId, isOwner = false }: Props) => {
  const { AlterAuditAPI } = useAPIv2();
  const [fromDay, setFromDay] = useState(() => dayInput(29));
  const [toDay, setToDay] = useState(() => dayInput(0));
  const [view, setView] = useState<TAlterAuditView | null>(null);
  const [loading, setLoading] = useState(false);
  const [denied, setDenied] = useState(false);
  const [decision, setDecision] = useState("");
  const [text, setText] = useState("");

  const load = useCallback(async () => {
    if (!academyId) return;
    setLoading(true);
    try {
      const result = await AlterAuditAPI.RAlterAudits({ query: auditQuery({ academyId, fromDay, toDay }) });
      setView(result);
      setDenied(false);
    } catch (err: any) {
      if (err?.response?.status === 403) setDenied(true);
      else ALERT_ERROR(err);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academyId, fromDay, toDay]);

  useEffect(() => {
    setView(null);
    setDecision("");
    setText("");
    // 학원이 바뀌면 처음 범위로 다시 읽는다. 날짜를 바꿀 때는 「조회」를 눌러 읽는다.
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academyId]);

  const rows = useMemo(() => (view ? filterAudits(view.records, { decision, text }) : []), [view, decision, text]);
  const skills = useMemo(() => (view ? skillRows(view.metrics.bySkill) : []), [view]);

  if (denied) {
    return (
      <div className={style.root}>
        <p className={style.desc}>감사 로그는 학원 소유자와 관리자만 볼 수 있습니다.</p>
      </div>
    );
  }

  return (
    <div className={style.root}>
      <section>
        <h3 className={style.title}>Alter 감사 로그</h3>
        <p className={style.desc}>
          Alter가 도구와 스킬을 부르거나 거절한 기록입니다. 질문 원문과 모델 답, 학생 정보는 저장하지 않고, 질문은
          가린 요약만 남깁니다. 기록은 다음 학년도 끝까지 보관된 뒤 지워집니다. 이 화면을 연 것도 기록에 남습니다.
        </p>
        <div className={style.toolbar}>
          <label className={style.field}>
            <span>시작</span>
            <input type="date" value={fromDay} max={toDay || undefined} onChange={(e) => setFromDay(e.target.value)} />
          </label>
          <label className={style.field}>
            <span>끝</span>
            <input type="date" value={toDay} min={fromDay || undefined} onChange={(e) => setToDay(e.target.value)} />
          </label>
          <Button type="ghost" onClick={load} disabled={loading} loading={loading}>
            조회
          </Button>
        </div>
      </section>

      {view && (
        <>
          <section className={style.metrics} aria-label="요약">
            <div className={style.metric}>
              <span className={style.metricLabel}>호출</span>
              <strong>{view.metrics.calls.toLocaleString()}</strong>
            </div>
            <div className={style.metric}>
              <span className={style.metricLabel}>거절</span>
              <strong>
                {view.metrics.denies.toLocaleString()} ({percent(view.metrics.denyRate)})
              </strong>
            </div>
            {isOwner && typeof view.metrics.costEstimate === "number" && (
              <div className={style.metric}>
                <span className={style.metricLabel}>추정 비용</span>
                <strong>{view.metrics.costEstimate.toLocaleString()}</strong>
              </div>
            )}
          </section>
          {view.truncated && (
            <p className={style.note} role="note">
              기간 안의 기록이 많아 최근 {view.limit}건만 불러왔습니다. 요약도 이 기록 기준입니다. 기간을 좁혀 보세요.
            </p>
          )}

          {skills.length > 0 && (
            <section>
              <h4 className={style.subtitle}>스킬·도구별</h4>
              <div className={style.tableWrap}>
                <table className={style.table}>
                  <thead>
                    <tr>
                      <th>스킬·도구</th>
                      <th>호출</th>
                      <th>거절</th>
                      <th>거절률</th>
                    </tr>
                  </thead>
                  <tbody>
                    {skills.map((row) => (
                      <tr key={row.id}>
                        <td>{skillLabel(row.id)}</td>
                        <td>{row.calls}</td>
                        <td>{row.denies}</td>
                        <td>{percent(row.denyRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section>
            <h4 className={style.subtitle}>기록</h4>
            <div className={style.toolbar}>
              <label className={style.field}>
                <span>판정</span>
                <select value={decision} onChange={(e) => setDecision(e.target.value)}>
                  <option value="">전체(열람 제외)</option>
                  {Object.entries(DECISION_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={style.field}>
                <span>찾기</span>
                <input
                  type="search"
                  value={text}
                  placeholder="사람, 스킬, 사유, 질문"
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
            </div>
            {rows.length === 0 ? (
              <p className={style.desc}>기록이 없습니다.</p>
            ) : (
              <div className={style.tableWrap}>
                <table className={style.table}>
                  <thead>
                    <tr>
                      <th>시각</th>
                      <th>사람</th>
                      <th>스킬·도구</th>
                      <th>판정</th>
                      <th>사유</th>
                      <th>질문(가림)</th>
                      {isOwner && <th>비용</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => (
                      <tr key={`${row.createdAt}-${index}`}>
                        <td className={style.nowrap}>{formatAuditTime(row.createdAt)}</td>
                        <td>{row.userName || row.userId || "-"}</td>
                        <td>{skillLabel(row.skillId)}</td>
                        <td>
                          <span className={row.decision === "deny" ? style.deny : undefined}>
                            {decisionLabel(row.decision)}
                          </span>
                        </td>
                        <td>{row.reasonCode || "-"}</td>
                        <td className={style.query}>{row.maskedQuery || "-"}</td>
                        {isOwner && <td>{typeof row.costEstimate === "number" ? row.costEstimate : "-"}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default AlterAudit;
