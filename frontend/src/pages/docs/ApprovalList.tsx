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
  const [preview, setPreview] = useState<{ dbData: any; form: any } | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const list = await api.RDocRequests({ view: "todo", school });
    setRequests(list);
    onCount(list.length);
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
      if (issued) alert("발급했습니다.");
      setOpenId("");
      await load();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  if (!requests) return <Loading height="200px" />;
  if (requests.length === 0) return <div className={style.empty}>결재할 신청이 없습니다.</div>;
  const open = requests.find((r) => r._id === openId);

  return (
    <>
      <div className={style.rows}>
        {requests.map((r) => (
          <div className={`${style.row} ${r._id === openId ? style.picked : ""}`} key={r._id}>
            <span>
              {r.target.userName}
              {r.target.grade ? ` · ${r.target.grade}학년` : ""}
              <br />
              <small>
                {r.formTitle}
                {r.purpose ? ` · ${r.purpose}` : ""} · {shortDate(r.createdAt)}
              </small>
            </span>
            <span className={style.middle}>
              <ApprovalChain approval={r.approval} />
            </span>
            <span className={style.acts}>
              <button className={style.btn} onClick={() => setOpenId(r._id === openId ? "" : r._id)} aria-pressed={r._id === openId}>
                열기
              </button>
            </span>
          </div>
        ))}
      </div>

      {open && (
        <div className={style.sheet}>
          <div className={style.tools} style={{ marginTop: 0 }}>
            <b>
              {open.target.userName} · {open.formTitle}
            </b>
            <span className={style.spacer} />
            {!rejecting && (
              <>
                <button className={style.btn} disabled={busy} onClick={() => setRejecting(true)}>
                  반려
                </button>
                <button className={`${style.btn} ${style.primary}`} disabled={busy} onClick={() => act("approved")}>
                  승인
                </button>
              </>
            )}
          </div>
          {rejecting && (
            <div className={style.kv} style={{ marginBottom: 12 }}>
              <label htmlFor="doc-reject-reason">사유</label>
              <input
                id="doc-reject-reason"
                type="text"
                placeholder="필수"
                maxLength={500}
                value={reason}
                autoFocus
                onChange={(e) => setReason(e.target.value)}
              />
              <span />
              <div className={style.acts} style={{ justifyContent: "flex-end" }}>
                <button className={style.btn} onClick={() => setRejecting(false)}>
                  취소
                </button>
                <button
                  className={`${style.btn} ${style.primary}`}
                  disabled={busy || !reason.trim()}
                  onClick={() => act("rejected")}
                >
                  반려
                </button>
              </div>
            </div>
          )}
          {preview ? (
            <div className={paperClassName}>
              <EditorParser auth="view" data={preview.form} dbData={preview.dbData} type="archive" />
            </div>
          ) : (
            <Loading height="200px" />
          )}
        </div>
      )}
    </>
  );
};

export default ApprovalList;
