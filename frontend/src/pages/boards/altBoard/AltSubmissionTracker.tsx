import i18n from "i18n";
import { formatFullDateTime } from "i18n/format";
import { useEffect, useState } from "react";
import style from "./altBoard.module.scss";
import { TAltForm } from "types/altForm";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import Button from "components/button/Button";
import ExamProgress from "./exam/ExamProgress";
import useExamAttempts from "./exam/useExamAttempts";

type Props = {
  form: Pick<TAltForm, "_id" | "title" | "settings">;
  onClose: () => void;
};

type SubmissionStatus = {
  total: number;
  submitted: { userId: string; userName: string; submittedAt: string }[];
  unsubmitted: { userId: string; userName: string }[];
  /** 응답 대상이 아닌 사람(작성자·관리자)이 직접 낸 응답 */
  outside?: { userId: string; userName: string; submittedAt: string }[];
};

const AltSubmissionTracker = ({ form, onClose }: Props) => {
  const { AltSheetRowAPI } = useAPIv2();
  const attempts = useExamAttempts(form);

  const [status, setStatus] = useState<SubmissionStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [tab, setTab] = useState<"submitted" | "unsubmitted">("unsubmitted");

  useEffect(() => {
    AltSheetRowAPI.RAltSheetRowSubmissionStatus({
      query: { form: form._id },
    })
      .then((data: any) => {
        setStatus(data);
        setIsLoading(false);
      })
      .catch((err) => {
        ALERT_ERROR(err);
        setIsLoading(false);
      });
  }, [form._id]);

  const handleSendReminder = async () => {
    if (!status || status.unsubmitted.length === 0) return;
    if (
      !window.confirm(
        i18n.t(status.unsubmitted.length === 1 ? "forms:tracker.notifyConfirmOne" : "forms:tracker.notifyConfirmMany", { n: status.unsubmitted.length })
      )
    )
      return;

    setIsSending(true);
    try {
      await AltSheetRowAPI.CAltSheetRowSendReminder({
        data: {
          form: form._id,
          userIds: status.unsubmitted.map((u) => u.userId),
        },
      });
      alert(i18n.t("forms:tracker.notified"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSending(false);
    }
  };

  if (isLoading) return null;
  if (!status) return null;

  const outside = status.outside || [];
  const submittedPercent =
    status.total > 0
      ? Math.round((status.submitted.length / status.total) * 100)
      : 0;

  return (
    <div className={style.trackerOverlay} onClick={onClose}>
      <div
        className={style.trackerPanel}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={style.trackerHeader}>
          <span style={{ fontSize: "15px", fontWeight: 600 }}>
            {i18n.t("forms:tracker.title", { title: form.title })}
          </span>
          <button className={style.removeBtn} onClick={onClose}>
            ×
          </button>
        </div>

        {/* 요약 */}
        <div className={style.trackerSummary}>
          <div className={style.trackerProgress}>
            <div
              className={style.trackerProgressFill}
              style={{ width: `${submittedPercent}%` }}
            />
          </div>
          <div className={style.trackerStats}>
            {status.total > 0
              ? i18n.t("forms:tracker.stats", { total: status.total, done: status.submitted.length, pct: submittedPercent })
              : i18n.t("forms:tracker.noTargets")}
          </div>
          {outside.length > 0 && (
            <div className={style.trackerStats}>
              {i18n.t(outside.length === 1 ? "forms:tracker.outsideOne" : "forms:tracker.outsideMany", { n: outside.length, names: outside.map((u) => u.userName || u.userId).join(", ") })}
            </div>
          )}
        </div>

        {/* 탭 */}
        <div className={style.tabContainer} style={{ marginBottom: "12px" }}>
          <button
            className={`${style.tab} ${tab === "unsubmitted" ? style.tabActive : ""}`}
            onClick={() => setTab("unsubmitted")}
          >
            {i18n.t("forms:tracker.unsubmitted", { n: status.unsubmitted.length })}
          </button>
          <button
            className={`${style.tab} ${tab === "submitted" ? style.tabActive : ""}`}
            onClick={() => setTab("submitted")}
          >
            {i18n.t("forms:tracker.submitted", { n: status.submitted.length })}
          </button>
        </div>

        {/* 목록 */}
        <div className={style.trackerList}>
          {tab === "unsubmitted" ? (
            status.unsubmitted.length === 0 ? (
              <div className={style.trackerEmpty}>
                {status.total > 0
                  ? i18n.t("forms:tracker.allDone")
                  : i18n.t("forms:tracker.noRespondents")}
              </div>
            ) : (
              status.unsubmitted.map((u) => (
                <div key={u.userId} className={style.trackerItem}>
                  <span>
                    {u.userName}{" "}
                    <span style={{ color: "var(--text-color-2)", fontSize: "12px" }}>
                      ({u.userId})
                    </span>
                  </span>
                  {attempts.isExam && <ExamProgress userId={u.userId} attempts={attempts} />}
                </div>
              ))
            )
          ) : status.submitted.length === 0 ? (
            <div className={style.trackerEmpty}>{i18n.t("forms:tracker.noneYet")}</div>
          ) : (
            status.submitted.map((u) => (
              <div key={u.userId} className={style.trackerItem}>
                <span>
                  {u.userName}{" "}
                  <span style={{ color: "var(--text-color-2)", fontSize: "12px" }}>
                    ({u.userId})
                  </span>
                </span>
                <span style={{ fontSize: "11px", color: "var(--text-color-2)" }}>
                  {formatFullDateTime(u.submittedAt)}
                </span>
              </div>
            ))
          )}
        </div>

        {/* 알림 보내기 */}
        {tab === "unsubmitted" && status.unsubmitted.length > 0 && (
          <div style={{ padding: "12px 0 0" }}>
            <Button
              type="ghost"
              onClick={handleSendReminder}
              disabled={isSending}
              style={{ width: "100%" }}
            >
              {isSending
                ? i18n.t("forms:tracker.sending")
                : i18n.t(status.unsubmitted.length === 1 ? "forms:tracker.notifyOne" : "forms:tracker.notifyMany", { n: status.unsubmitted.length })}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AltSubmissionTracker;
