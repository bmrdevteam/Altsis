import i18n from "i18n";
/**
 * 내가 결재할 문서 신청. 열면 발급될 모양(양식 항목 모두)을 미리 보고 승인·반려한다.
 * 마지막 승인이면 서버가 바로 발급한다.
 */
import { useCallback, useEffect, useState } from "react";
import EditorParser from "editor/EditorParser";
import Loading from "components/loading/Loading";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDocIssueAPI from "hooks/useDocIssueAPI";
import { TDocRequest } from "types/docIssues";
import { gradeValue } from "utils/gradeLabel";
import { ApprovalChain, shortDate } from "./docUi";
import style from "./docIssue.module.scss";

type Props = {
  school: string;
  paperClassName?: string;
  onCount: (count: number) => void;
};

const ApprovalList = ({ school, paperClassName, onCount }: Props) => {
  const api = useDocIssueAPI();
  const [requests, setRequests] = useState<TDocRequest[] | null>(null);
  const [openId, setOpenId] = useState("");
  const [preview, setPreview] = useState<{ dbData: any; form: any; filled: Record<string, unknown> } | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  // 좁은 화면에서 목록 대신 문서를 보이는 중인가(넓은 화면에서는 늘 나란히 보인다)
  const [wide, setWide] = useState(false);

  const load = useCallback(async () => {
    const list = await api.RDocRequests({ view: "todo", school });
    setRequests(list);
    onCount(list.length);
    setOpenId((current) => (list.some((r) => r._id === current) ? current : list[0]?._id || ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school]);

  useEffect(() => {
    load().catch((err) => {
      ALERT_ERROR(err);
      setRequests([]);
    });
  }, [load]);

  useEffect(() => {
    setPreview(null);
    setRejecting(false);
    setReason("");
    if (!openId) return;
    let cancelled = false;
    api
      .RDocRequestPreview(openId)
      .then((data) => !cancelled && setPreview(data))
      .catch(ALERT_ERROR);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  const act = async (status: "approved" | "rejected") => {
    if (busy || !openId) return;
    if (status === "rejected" && !reason.trim()) return;
    setBusy(true);
    try {
      const { issued } = await api.UDocRequestApproval(openId, { status, reason: reason.trim() || undefined });
      if (issued) alert(i18n.t("pages:docs.issuedAlert"));
      setWide(false);
      await load();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  if (!requests) return <Loading height="200px" />;
  if (requests.length === 0) return <div className={style.empty}>{i18n.t("pages:docs.noApprovals")}</div>;
  const open = requests.find((r) => r._id === openId);

  return (
    <div className={`${style.split} ${wide ? style.open : ""}`}>
      <div className={style.list}>
        {requests.map((r) => (
          <button
            type="button"
            className={style.item}
            key={r._id}
            aria-pressed={r._id === openId}
            onClick={() => {
              setOpenId(r._id);
              setWide(true);
            }}
          >
            <span className={style.itemText}>
              <span className={style.itemMain}>
                {r.target.userName}
                {r.target.grade ? i18n.t("pages:docs.gradeSuffix", { grade: gradeValue(r.target.grade) }) : ""}
              </span>
              <span className={style.itemSub}>
                {r.formTitle}
                {r.purpose ? ` · ${r.purpose}` : ""} · {shortDate(r.createdAt)}
              </span>
              <ApprovalChain approval={r.approval} />
            </span>
          </button>
        ))}
      </div>

      <div className={style.detail}>
        {open && (
          <>
            <div className={style.detailHead}>
              <button type="button" className={`${style.btn} ${style.back}`} onClick={() => setWide(false)}>
                {i18n.t("pages:docs.back")}
              </button>
              <span className={style.detailTitle}>
                <b>
                  {open.target.userName} · {open.formTitle}
                </b>
                <small>
                  {open.target.grade
                    ? i18n.t("pages:docs.requestedOnGrade", { grade: gradeValue(open.target.grade), date: shortDate(open.createdAt) })
                    : i18n.t("pages:docs.requestedOn", { date: shortDate(open.createdAt) })}
                </small>
              </span>
              {!rejecting && (
                <>
                  <button className={style.btn} disabled={busy} onClick={() => setRejecting(true)}>
                    {i18n.t("pages:docs.reject")}
                  </button>
                  <button className={`${style.btn} ${style.primary}`} disabled={busy} onClick={() => act("approved")}>
                    {i18n.t("pages:docs.approve")}
                  </button>
                </>
              )}
            </div>
            {rejecting && (
              <div className={`${style.kv} ${style.reject}`}>
                <label htmlFor="doc-reject-reason">{i18n.t("pages:docs.reason")}</label>
                <input
                  id="doc-reject-reason"
                  type="text"
                  placeholder={i18n.t("pages:docs.required")}
                  maxLength={500}
                  value={reason}
                  autoFocus
                  onChange={(e) => setReason(e.target.value)}
                />
                <span />
                <div className={style.acts} style={{ justifyContent: "flex-end" }}>
                  <button className={style.btn} onClick={() => setRejecting(false)}>
                    {i18n.t("pages:docs.cancel")}
                  </button>
                  <button
                    className={`${style.btn} ${style.primary}`}
                    disabled={busy || !reason.trim()}
                    onClick={() => act("rejected")}
                  >
                    {i18n.t("pages:docs.reject")}
                  </button>
                </div>
              </div>
            )}
            <div className={style.detailBody}>
              {preview ? (
                <div className={paperClassName}>
                  <EditorParser auth="view" data={preview.form} dbData={preview.dbData} defaultValues={preview.filled} type="archive" />
                </div>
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

export default ApprovalList;
