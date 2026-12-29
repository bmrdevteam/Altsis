import i18n from "i18n";
/** 문서 발급 신청 창: 용도, 고르기 단계의 결재자, 고르기 회람. */
import { useEffect, useState } from "react";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDocIssueAPI from "hooks/useDocIssueAPI";
import { TIssueSettings } from "types/docIssues";
import { TApprovalApprover } from "utils/approvalLine";
import { shownStepLabel } from "utils/approvalStepLabel";
import { PeoplePick, PersonPick } from "./docUi";
import style from "./docIssue.module.scss";

type Props = {
  form: { _id: string; title: string };
  settings: TIssueSettings;
  registration: string;
  /** 문서의 입력 칸에 적은 값(교직원). 결재자가 미리 보고, 발급본에 그대로 담긴다. */
  filled?: Record<string, unknown>;
  school: string;
  targetLabel?: string;
  onClose: () => void;
  onSent: () => void;
};

const RequestSheet = ({ form, settings, registration, filled, school, targetLabel, onClose, onSent }: Props) => {
  const api = useDocIssueAPI();
  const steps = settings.approvalLine.steps;
  const pickCirculation = settings.approvalLine.circulation.mode === "pick";
  const [purpose, setPurpose] = useState("");
  const [picked, setPicked] = useState<(TApprovalApprover | undefined)[]>(() => steps.map(() => undefined));
  const [circulation, setCirculation] = useState<TApprovalApprover[]>([]);
  const [candidates, setCandidates] = useState<TApprovalApprover[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!steps.some((s) => s.mode === "pick") && !pickCirculation) return;
    api.RDocRequestCandidates(school).then(setCandidates).catch(ALERT_ERROR);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school]);

  const ready = steps.some((s, i) => s.mode === "fixed" || picked[i]?.userId);

  const send = async () => {
    if (busy || !ready) return;
    setBusy(true);
    try {
      await api.CDocRequest({
        form: form._id,
        registration,
        filled,
        purpose: purpose.trim(),
        approval: {
          steps: steps.map((s, i) => (s.mode === "fixed" ? { mode: "fixed" } : { mode: "pick", approver: picked[i] })),
          circulation,
        },
      });
      onSent();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popup
      setState={onClose}
      title={i18n.t("pages:docs.request")}
      closeBtn
      contentScroll
      style={{ maxWidth: "520px", width: "100%" }}
      footer={
        <div className={style.tools} style={{ margin: 0, justifyContent: "flex-end", width: "100%" }}>
          <button className={style.btn} onClick={onClose}>
            {i18n.t("pages:docs.cancel")}
          </button>
          <button className={`${style.btn} ${style.primary}`} disabled={!ready || busy} onClick={send}>
            {i18n.t("pages:docs.send")}
          </button>
        </div>
      }
    >
      <div className={style.kv} style={{ padding: "8px 0" }}>
        <span>{i18n.t("pages:docs.doc")}</span>
        <div>
          {form.title}
          {targetLabel ? ` · ${targetLabel}` : ""}
        </div>
        <label htmlFor="doc-request-purpose">{i18n.t("pages:docs.purpose")}</label>
        <input
          id="doc-request-purpose"
          type="text"
          placeholder={i18n.t("pages:docs.select")}
          maxLength={200}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
        />
        {steps.map((s, i) => (
          <PersonRow key={i} label={shownStepLabel(s.label)}>
            {s.mode === "fixed" ? (
              <div>{s.approver?.userName || ""}</div>
            ) : (
              <PersonPick
                label={shownStepLabel(s.label)}
                value={picked[i]}
                candidates={candidates}
                onChange={(u) => setPicked((prev) => prev.map((p, j) => (j === i ? u : p)))}
              />
            )}
          </PersonRow>
        ))}
        {pickCirculation && (
          <PersonRow label={i18n.t("pages:docs.circulation")}>
            <PeoplePick label={i18n.t("pages:docs.circulation")} value={circulation} candidates={candidates} onChange={setCirculation} />
          </PersonRow>
        )}
      </div>
    </Popup>
  );
};

const PersonRow = ({ label, children }: { label: string; children: JSX.Element }) => (
  <>
    <span>{label}</span>
    {children}
  </>
);

export default RequestSheet;
