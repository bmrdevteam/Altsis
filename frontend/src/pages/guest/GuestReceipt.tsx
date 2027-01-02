/** 접수증: 계정 없이 낸 응답을 문서로 보고, 인쇄하고, 고치고, 거둔다. 이 주소가 낸 사람의 열쇠다. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import Button from "components/button/Button";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { GuestAPI, TGuestAnswers, TGuestClosedReceipt, TGuestReceipt } from "hooks/useGuestAPI";
import ActivityOutputView from "pages/boards/altBoard/output/ActivityOutputView";
import { receiptOutput } from "utils/activityOutput/autoOutput";
import { printArea } from "utils/printArea";
import GuestField from "./GuestField";
import { dayText } from "./GuestForm";
import GuestFrame from "./GuestFrame";
import { firstMissing, isBlank, shownFields } from "./guestAnswers";
import style from "./guest.module.scss";

const NO_FIELDS: TGuestReceipt["fields"] = [];

const GuestReceipt = () => {
  const { t } = useTranslation("forms");
  const { academyId = "", secret = "" } = useParams<{ academyId: string; secret: string }>();
  const [receipt, setReceipt] = useState<TGuestReceipt>();
  const [closed, setClosed] = useState<TGuestClosedReceipt>();
  const [gone, setGone] = useState<"missing" | "cancelled">();
  const [draft, setDraft] = useState<TGuestAnswers | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const paper = useRef<HTMLDivElement>(null);

  const load = useCallback(() => GuestAPI.RGuestReceipt(academyId, secret).then((found) => (found.closed ? setClosed(found) : setReceipt(found))), [academyId, secret]);
  useEffect(() => {
    load().catch(() => setGone("missing"));
  }, [load]);
  const answered = receipt?.fields ?? NO_FIELDS;
  // 교사가 적는 칸은 적힌 뒤에 접수증에 나온다
  const output = useMemo(
    () => receipt && (receipt.output ?? { content: receiptOutput(receipt.title, receipt.fields.filter(({ _id }) => !isBlank(receipt.data[_id])), receipt.no) }),
    [receipt],
  );

  if (gone) {
    return (
      <p className={style.notice} role="status">
        {t(gone === "cancelled" ? "guest.cancelled" : "guest.cannotOpen")}
      </p>
    );
  }

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      ALERT_ERROR(error);
    } finally {
      setBusy(false);
    }
  };
  const copy = () =>
    run(async () => {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    });
  const cancel = () =>
    window.confirm(t("guest.cancelConfirm")) &&
    run(async () => {
      await GuestAPI.DGuestReceipt(academyId, secret);
      setGone("cancelled");
    });
  const cancelButton = (
    <Button type="ghost" disabled={busy} style={{ color: "var(--status-error-text)" }} onClick={cancel}>
      {t("guest.cancel")}
    </Button>
  );

  if (closed) {
    return (
      <div className={style.notice}>
        <p role="status">{t("guest.receiptClosed", { n: closed.no, day: dayText(closed.eraseOn) })}</p>
        {cancelButton}
      </div>
    );
  }
  if (!receipt || !output) return null;

  const save = () => {
    const missing = firstMissing(receipt.edit?.fields ?? [], draft ?? {});
    if (missing) return window.alert(t("guest.missing", { label: missing.label }));
    return run(async () => {
      await GuestAPI.UGuestReceipt(academyId, secret, draft ?? {});
      await load();
      setDraft(null);
    });
  };

  if (draft && receipt.edit) {
    const { fields, seats } = receipt.edit;
    return (
      <GuestFrame
        school={receipt.school}
        title={receipt.title}
        actions={
          <>
            <Button type="ghost" disabled={busy} onClick={() => setDraft(null)}>
              {t("renderer.action.cancel")}
            </Button>
            <Button disabled={busy} onClick={save}>
              {t("builder.action.save")}
            </Button>
          </>
        }
      >
        <div className={style.form}>
          {shownFields(fields, draft).map((field) => (
            <GuestField
              key={field._id}
              field={field}
              value={draft[field._id]}
              seats={seats[field._id]}
              mine={receipt.data[field._id]}
              onChange={(value) => setDraft((prev) => ({ ...prev, [field._id]: value }))}
            />
          ))}
        </div>
      </GuestFrame>
    );
  }

  return (
    <GuestFrame school={receipt.school} title={receipt.title}>
      <div className={style.tools}>
        <Button onClick={copy}>{t(copied ? "guest.copied" : "guest.copy")}</Button>
        <Button type="ghost" onClick={() => printArea(paper.current?.querySelector<HTMLElement>("[data-output-paper]"), { title: receipt.title })}>
          {t("output.print")}
        </Button>
        {receipt.edit && (
          <Button type="ghost" disabled={busy} onClick={() => setDraft({ ...receipt.data })}>
            {t("guest.edit")}
          </Button>
        )}
        {cancelButton}
      </div>
      <p className={style.keepNote}>{t("guest.receiptNote", { n: receipt.no, day: dayText(receipt.eraseOn) })}</p>
      <div ref={paper}>
        <ActivityOutputView output={output} fields={answered} data={receipt.data} submitter={`#${receipt.no}`} submittedAt={receipt.submittedAt} school={receipt.school.name} />
      </div>
    </GuestFrame>
  );
};

export default GuestReceipt;
