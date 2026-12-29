import { FormEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { ALERT_ERROR } from "hooks/useAPIv2";
import usePostLinkAPI, { linkAddress, TLinkChange, TPublicLink } from "hooks/usePostLinkAPI";
import style from "./postMode.module.scss";

type Props = { postId: string; onClose: () => void };

/** 홈페이지를 학교 밖에 보이는 링크: 켜고, 짧은 주소를 정하고, 복사하고, 끈다 */
const SharePopup = ({ postId, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const { RPostLink, CPostLink, UPostLink, DPostLink } = usePostLinkAPI();
  // undefined는 아직 읽는 중
  const [link, setLink] = useState<TPublicLink>();
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let left = false;
    RPostLink(postId)
      .then((read) => {
        if (left) return;
        setLink(read);
        setName(read.name);
      })
      .catch(ALERT_ERROR);
    return () => {
      left = true;
    };
  }, [postId, RPostLink]);

  const run = async (work: Promise<TPublicLink>) => {
    setBusy(true);
    try {
      const next = await work;
      setLink(next);
      setCopied(false);
      return next;
    } catch (error) {
      ALERT_ERROR(error);
      return null;
    } finally {
      setBusy(false);
    }
  };
  const change = (next: TLinkChange) => run(UPostLink(postId, next));
  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    const saved = await change({ name });
    if (saved) setName(saved.name);
  };
  const setMain = (main: boolean) => {
    if (main && link?.mainTitle && !window.confirm(t("share.mainReplace", { title: link.mainTitle }))) return;
    change({ main });
  };
  const close = async () => {
    const next = await run(DPostLink(postId));
    if (next) setName("");
  };
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(linkAddress(link));
      setCopied(true);
    } catch (error) {
      ALERT_ERROR(error);
    }
  };

  const base = `/sites/${link?.academyId}`;
  return (
    <Popup title={t("share.title")} setState={onClose} closeBtn style={{ maxWidth: "440px", width: "100%" }}>
      <div className={style.choices}>
        {link && !link.token && (
          <Button disabled={busy} onClick={() => run(CPostLink(postId))}>
            {t("share.open")}
          </Button>
        )}
        {link?.token && (
          <>
            <div className={style.linkTools}>
              <Button type="ghost" disabled={busy} onClick={close}>
                {t("share.close")}
              </Button>
              <Button onClick={copy}>{t(copied ? "share.copied" : "share.copy")}</Button>
            </div>
            <form className={style.address} onSubmit={saveName}>
              <span>{link.main ? base : `${base}/`}</span>
              {!link.main && (
                <input
                  aria-label={t("share.name")}
                  placeholder={t("share.name")}
                  value={name}
                  maxLength={40}
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setName(event.target.value.toLowerCase())}
                />
              )}
              {!link.main && name !== link.name && (
                <button type="submit" disabled={busy}>
                  {t("c.save")}
                </button>
              )}
            </form>
            {link.may.searchable && (
              <div className={style.linkRow}>
                <span>{t("share.searchable")}</span>
                <ToggleSwitch large checked={link.searchable} disabled={busy} ariaLabel={t("share.searchable")} onChange={(searchable) => change({ searchable })} />
              </div>
            )}
            {link.may.main && (
              <div className={style.linkRow}>
                <span>{t("share.main")}</span>
                <ToggleSwitch large checked={link.main} disabled={busy} ariaLabel={t("share.main")} onChange={setMain} />
              </div>
            )}
          </>
        )}
      </div>
    </Popup>
  );
};

export default SharePopup;
