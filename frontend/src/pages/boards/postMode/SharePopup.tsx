import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import usePostLinkAPI from "hooks/usePostLinkAPI";
import style from "./postMode.module.scss";

type Props = { postId: string; onClose: () => void };

/** 홈페이지를 학교 밖에 보이는 링크를 켜고, 복사하고, 끈다 */
const SharePopup = ({ postId, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const { RPostLink, CPostLink, DPostLink } = usePostLinkAPI();
  // undefined는 아직 읽는 중
  const [token, setToken] = useState<string | null>();
  const [copied, setCopied] = useState(false);
  const url = token ? `${window.location.origin}/share/${token}` : "";

  useEffect(() => {
    RPostLink(postId).then(setToken).catch(ALERT_ERROR);
  }, [postId, RPostLink]);

  const change = (work: (postId: string) => Promise<string | null>) => async () => {
    try {
      setToken(await work(postId));
      setCopied(false);
    } catch (error) {
      ALERT_ERROR(error);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch (error) {
      ALERT_ERROR(error);
    }
  };

  return (
    <Popup title={t("share.title")} setState={onClose} closeBtn style={{ maxWidth: "420px", width: "100%" }}>
      <div className={style.choices}>
        {token === null && <Button onClick={change(CPostLink)}>{t("share.open")}</Button>}
        {token && (
          <>
            <input className={style.link} aria-label={t("share.title")} readOnly value={url} onFocus={(event) => event.target.select()} />
            <div className={style.linkTools}>
              <Button type="ghost" onClick={change(DPostLink)}>
                {t("share.close")}
              </Button>
              <Button onClick={copy}>{t(copied ? "share.copied" : "share.copy")}</Button>
            </div>
          </>
        )}
      </div>
    </Popup>
  );
};

export default SharePopup;
