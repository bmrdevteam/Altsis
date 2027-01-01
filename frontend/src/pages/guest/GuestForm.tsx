/** 계정 없이 활동에 내는 화면. 내면 접수증으로 간다. */
import { FormEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import Button from "components/button/Button";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { GuestAPI, TGuestAnswers, TGuestForm } from "hooks/useGuestAPI";
import { formatLongDay } from "i18n/format";
import GuestField from "./GuestField";
import GuestFrame from "./GuestFrame";
import { firstMissing, shownFields } from "./guestAnswers";
import style from "./guest.module.scss";

export const dayText = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);
  return formatLongDay({ year, month, day }, "ymd");
};

const GuestForm = () => {
  const { t } = useTranslation("forms");
  const navigate = useNavigate();
  const { academyId = "", secret = "" } = useParams<{ academyId: string; secret: string }>();
  const [form, setForm] = useState<TGuestForm>();
  const [failed, setFailed] = useState(false);
  const [answers, setAnswers] = useState<TGuestAnswers>({});
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = () => GuestAPI.RGuestForm(academyId, secret).then(setForm);
  useEffect(() => {
    load().catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 주소가 바뀔 때만 읽는다
  }, [academyId, secret]);

  if (failed) {
    return (
      <p className={style.notice} role="alert">
        {t("guest.cannotOpen")}
      </p>
    );
  }
  if (!form) return null;
  const { fields = [], seats = {}, notice } = form;
  if (form.state !== "open" || !notice) {
    return (
      <GuestFrame school={form.school} title={form.title}>
        <p className={style.notice}>{t(form.state === "before" ? "guest.before" : "guest.closed")}</p>
      </GuestFrame>
    );
  }

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    const missing = firstMissing(fields, answers);
    if (missing) {
      window.alert(t("guest.missing", { label: missing.label }));
      document.getElementById(`card-${missing._id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!agree) {
      window.alert(t("guest.agreeFirst"));
      document.getElementById("guest-agree")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    try {
      const { receipt } = await GuestAPI.CGuestRow(academyId, secret, answers, agree);
      navigate(`/apply/receipt/${receipt}`, { replace: true });
    } catch (error) {
      ALERT_ERROR(error);
      setBusy(false);
      load().catch(() => undefined); // 그사이 찬 자리를 다시 본다
    }
  };

  return (
    <GuestFrame
      school={form.school}
      title={form.title}
      actions={
        <Button onClick={submit} disabled={busy}>
          {t("guest.submit")}
        </Button>
      }
    >
      <form className={style.form} onSubmit={submit}>
        {form.description && <p className={style.description}>{form.description}</p>}
        {shownFields(fields, answers).map((field) => (
          <div key={field._id} id={`card-${field._id}`}>
            <GuestField field={field} value={answers[field._id]} seats={seats[field._id]} onChange={(value) => setAnswers((prev) => ({ ...prev, [field._id]: value }))} />
          </div>
        ))}
        <section className={style.card} id="guest-agree">
          <strong>{t("guest.consent.title")}</strong>
          <dl className={style.terms}>
            <dt>{t("guest.purpose")}</dt>
            <dd>{notice.purpose}</dd>
            <dt>{t("guest.consent.items")}</dt>
            <dd>{notice.items.join(", ")}</dd>
            <dt>{t("guest.keep")}</dt>
            <dd>{t("guest.consent.until", { day: dayText(notice.eraseOn) })}</dd>
          </dl>
          <p>{t("guest.consent.refuse")}</p>
          <label className={style.choice}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>{t("guest.consent.agree")}</span>
          </label>
        </section>
      </form>
    </GuestFrame>
  );
};

export default GuestForm;
