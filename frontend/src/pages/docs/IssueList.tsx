import { issueNoText } from "./docUi";
import i18n from "i18n";
/**
 * 학생 한 명·양식 하나의 발급본과 신청 진행.
 * 발급본은 발급 때 저장한 양식·자료로 그린다(services/docIssue.js). 지금 기록·평가가 바뀌어도 모습이 같다.
 */
import { useCallback, useEffect, useState } from "react";
import Loading from "components/loading/Loading";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDocIssueAPI from "hooks/useDocIssueAPI";
import { TDocIssue, TDocIssueRender, TDocRequest } from "types/docIssues";
import { ApprovalChain, IssueTag, RequestTag, shortDate } from "./docUi";
import DocPaper from "./DocPaper";
import style from "./docIssue.module.scss";

type Props = {
  formId: string;
  registration: string;
  /** 본인 신청만(학생) 또는 그 학생의 신청 모두(교직원) */
  staff: boolean;
  manager: boolean;
  canReissue: boolean;
  me: string;
  refreshKey: number;
  paperClassName?: string;
  /** 발급본이 화면에 펼쳐져 있는지(인쇄할 것이 있는지) */
  onShown?: (shown: boolean) => void;
  /** 신청을 취소한 뒤 */
  onCancelled?: () => void;
};

const OPEN_REQUESTS = new Set<TDocRequest["status"]>(["pending", "rejected", "failed"]);

const IssueList = ({ formId, registration, staff, manager, canReissue, me, refreshKey, paperClassName, onShown, onCancelled }: Props) => {
  const api = useDocIssueAPI();
  const [issues, setIssues] = useState<TDocIssue[] | null>(null);
  const [requests, setRequests] = useState<TDocRequest[]>([]);
  const [pickedId, setPickedId] = useState<string>("");
  const [render, setRender] = useState<TDocIssueRender | null>(null);
  const [busy, setBusy] = useState(false);
  // 좁은 화면에서 목록 대신 문서를 보이는 중인가(넓은 화면에서는 늘 나란히 보인다)
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const [nextIssues, nextRequests] = await Promise.all([
      api.RDocIssues({ registration, form: formId }),
      api.RDocRequests(staff ? { view: "registration", registration } : { view: "mine" }),
    ]);
    setIssues(nextIssues);
    setRequests(nextRequests.filter((r) => r.form === formId && OPEN_REQUESTS.has(r.status)));
    setPickedId((current) =>
      nextIssues.some((issue) => issue._id === current) ? current : nextIssues[0]?._id || ""
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registration, formId, staff]);

  useEffect(() => {
    setIssues(null);
    load().catch((err) => {
      ALERT_ERROR(err);
      setIssues([]);
    });
  }, [load, refreshKey]);

  useEffect(() => {
    setRender(null);
    if (!pickedId) return;
    let cancelled = false;
    api
      .RDocIssue(pickedId)
      .then(({ render }) => !cancelled && setRender(render))
      .catch(ALERT_ERROR);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedId]);

  const picked = issues?.find((issue) => issue._id === pickedId);
  const shown = !!picked && !!render;
  useEffect(() => {
    onShown?.(shown);
    return () => onShown?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  const run = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      await load();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const reissue = (issue: TDocIssue) =>
    window.confirm(i18n.t("pages:docs.reissueConfirm")) &&
    run(async () => setPickedId((await api.CReissue(issue._id))._id));

  const cancelRequest = (id: string) =>
    window.confirm(i18n.t("pages:docs.cancelRequestConfirm")) &&
    run(async () => {
      await api.UDocRequestCancel(id);
      onCancelled?.();
    });

  const revoke = (issue: TDocIssue) => {
    const reason = window.prompt(i18n.t("pages:docs.cancelReason"))?.trim();
    if (reason) run(() => api.URevokeIssue(issue._id, reason));
  };

  if (!issues) return <Loading height="200px" />;

  if (issues.length === 0 && requests.length === 0) {
    return <div className={style.empty}>{i18n.t("pages:docs.noIssues")}</div>;
  }

  return (
    <div className={`${style.split} ${open ? style.open : ""}`}>
      <div className={style.list}>
        {requests.length > 0 && (
          <>
            <h2 className={style.groupTitle}>{i18n.t("pages:docs.requestsN", { n: requests.length })}</h2>
            {requests.map((r) => {
              const bad = r.status === "rejected" || r.status === "failed";
              const mine = r.status === "pending" && r.requester.userId === me && !r.approval.steps.some((s) => s.actedAt);
              return (
                <div className={`${style.card} ${bad ? style.cardBad : ""}`} key={r._id}>
                  <div className={style.cardTop}>
                    <span>{r.purpose || r.formTitle}</span>
                    <RequestTag status={r.status} />
                  </div>
                  <ApprovalChain approval={r.approval} />
                  <small className={style.itemSub}>
                    {shortDate(r.createdAt)}
                    {r.status === "rejected" && r.approval.reason ? ` · ${r.approval.reason}` : ""}
                  </small>
                  {(mine || (r.status === "failed" && manager)) && (
                    <div className={style.acts}>
                      {mine && (
                        <button className={style.btn} disabled={busy} onClick={() => cancelRequest(r._id)}>
                          {i18n.t("pages:docs.cancelRequest")}
                        </button>
                      )}
                      {r.status === "failed" && manager && (
                        <button className={style.btn} disabled={busy} onClick={() => run(() => api.CDocRequestIssue(r._id))}>
                          {i18n.t("pages:docs.issueAgain")}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        {issues.length > 0 && (
          <>
            <h2 className={style.groupTitle}>{i18n.t("pages:docs.issuesN", { n: issues.length })}</h2>
            {issues.map((issue) => (
              <button
                type="button"
                className={style.item}
                key={issue._id}
                aria-pressed={issue._id === pickedId}
                onClick={() => {
                  setPickedId(issue._id);
                  setOpen(true);
                }}
              >
                <span className={style.itemText}>
                  <span className={style.itemMain}>{issueNoText(issue.no)}</span>
                  <span className={style.itemSub}>
                    {i18n.t("pages:docs.editionDate", { edition: issue.edition, date: shortDate(issue.issuedAt) })}
                  </span>
                </span>
                <IssueTag issue={issue} />
              </button>
            ))}
          </>
        )}
      </div>

      <div className={style.detail}>
        {picked && (
          <>
            <div className={style.detailHead}>
              <button type="button" className={`${style.btn} ${style.back}`} onClick={() => setOpen(false)}>
                {i18n.t("pages:docs.back")}
              </button>
              <span className={style.detailTitle}>
                <b>{issueNoText(picked.no)}</b>
                <small>
                  {i18n.t("pages:docs.editionDate", { edition: picked.edition, date: shortDate(picked.issuedAt) })}
                </small>
              </span>
              {staff && canReissue && picked.status === "issued" && (
                <button className={style.btn} disabled={busy} onClick={() => reissue(picked)}>
                  {i18n.t("pages:docs.reissue")}
                </button>
              )}
              {manager && picked.status !== "revoked" && (
                <button className={`${style.btn} ${style.danger}`} disabled={busy} onClick={() => revoke(picked)}>
                  {i18n.t("pages:docs.revoke")}
                </button>
              )}
            </div>
            <div className={style.detailBody}>
              {render ? (
                <DocPaper
                  className={`${paperClassName || ""} ${style.paper}`}
                  mark={
                    picked.status !== "issued" && (
                      <span className={style.mark}>
                        <IssueTag issue={picked} />
                      </span>
                    )
                  }
                  auth="view"
                  data={render.form}
                  dbData={render.dbData}
                  defaultValues={render.filled || {}}
                />
              ) : (
                <Loading height="200px" />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default IssueList;
