/** 활동을 계정 없이 받기: 링크를 켜고, 복사하고, 기한·수집 목적·보관 기간을 정하고, 끈다. */
import { useEffect, useState } from "react";
import i18n from "i18n";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import SchoolSwitch from "components/share/SchoolSwitch";
import UntilField from "components/share/UntilField";
import field from "components/share/share.module.scss";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { GuestAPI, TGuestSetup } from "hooks/useGuestAPI";
import frame from "pages/boards/postMode/postMode.module.scss";
import style from "./guestLink.module.scss";

type Props = { formId: string; onClose: () => void };

const KEEP_MONTHS = [1, 3, 6, 12, 24, 36];
const PURPOSE_MAX = 200;

const GuestLinkDialog = ({ formId, onClose }: Props) => {
  const isOff = useAuth().currentSchool?.guestSubmitEnabled !== true;
  // 아직 읽는 중이면 null
  const [setup, setSetup] = useState<TGuestSetup | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = setup?.link;
  const url = link ? `${window.location.origin}/apply/${link.path}` : "";

  useEffect(() => {
    if (isOff) return undefined;
    let live = true;
    GuestAPI.RGuestLink(formId)
      .then((next) => live && setSetup(next))
      .catch((error) => {
        if (!live) return;
        ALERT_ERROR(error);
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 여는 쪽이 그릴 때마다 새 onClose를 준다
  }, [formId, isOff]);

  const change = async (work: () => Promise<TGuestSetup>) => {
    setBusy(true);
    setCopied(false);
    try {
      setSetup(await work());
    } catch (error) {
      ALERT_ERROR(error);
    } finally {
      setBusy(false);
    }
  };
  const save = (next: Parameters<typeof GuestAPI.UGuestLink>[1]) => change(() => GuestAPI.UGuestLink(formId, next));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch (error) {
      ALERT_ERROR(error);
    }
  };

  const title = i18n.t("forms:guest.title");
  const months = (n: number) => i18n.t(n === 1 ? "forms:guest.monthsOne" : "forms:guest.monthsMany", { n });
  const kept = link && !KEEP_MONTHS.includes(link.keepMonths) ? [...KEEP_MONTHS, link.keepMonths].sort((a, b) => a - b) : KEEP_MONTHS;
  return (
    <Popup title={title} setState={onClose} closeBtn style={{ maxWidth: "460px", width: "100%" }}>
      <div className={frame.choices} role="dialog" aria-label={title} aria-busy={(!setup && !isOff) || busy}>
        {isOff && <SchoolSwitch flag="guestSubmitEnabled" />}
        {!isOff && setup && !link && (
          <Button disabled={busy} onClick={() => save({})}>
            {i18n.t("editor:share.open")}
          </Button>
        )}
        {!isOff && link && (
          <>
            <div className={frame.linkTools}>
              <Button type="ghost" disabled={busy} onClick={() => change(() => GuestAPI.DGuestLink(formId))}>
                {i18n.t("editor:share.close")}
              </Button>
              <Button onClick={copy}>{i18n.t(copied ? "editor:share.copied" : "editor:share.copy")}</Button>
            </div>
            <div className={frame.address}>
              <input readOnly aria-label={i18n.t("boards:shareOut.address")} value={url} onFocus={({ target }) => target.select()} />
            </div>
            <div className={frame.linkRow}>
              <span>{i18n.t("boards:shareOut.limit")}</span>
              <UntilField always until={link.until} onChange={(until) => until && save({ until })} />
            </div>
            <label className={frame.linkRow}>
              <span>{i18n.t("forms:guest.keep")}</span>
              <select className={field.field} value={link.keepMonths} disabled={busy} onChange={({ target }) => save({ keepMonths: Number(target.value) })}>
                {kept.map((n) => (
                  <option key={n} value={n}>
                    {months(n)}
                  </option>
                ))}
              </select>
            </label>
            <label className={style.purpose}>
              <span>{i18n.t("forms:guest.purpose")}</span>
              <input
                key={link.purpose}
                className={field.field}
                defaultValue={link.purpose}
                maxLength={PURPOSE_MAX}
                onBlur={({ target }) => {
                  const purpose = target.value.trim();
                  if (!purpose) target.value = link.purpose;
                  else if (purpose !== link.purpose) save({ purpose });
                }}
              />
            </label>
          </>
        )}
        {setup && setup.leftOut.length > 0 && !isOff && <p className={style.note}>{i18n.t("forms:guest.leftOut", { labels: setup.leftOut.join(", ") })}</p>}
      </div>
    </Popup>
  );
};

export default GuestLinkDialog;
