import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import dialog from "components/editorRibbon/dialog.module.scss";
import { embedHtml, embedUrl, TEmbedKind } from "./siteEmbed";
import style from "./sitePage.module.scss";

type Props = { kind: TEmbedKind; onPick: (html: string) => void; onClose: () => void };

/** 홈페이지에 영상이나 지도를 끼우는 창. 넣기 전에 그대로 보인다. */
const EmbedDialog = ({ kind, onPick, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const [typed, setTyped] = useState("");
  // 치는 동안마다 지도를 다시 부르지 않게 「미리보기」를 누를 때 보인다. 칸을 떠날 때 보이면 그 누름이 곧바로 「삽입」이 된다.
  const [shown, setShown] = useState<string | null>(null);
  const url = embedUrl(kind, typed);
  const name = t(`site.embed.${kind}`);
  const hint = t(`site.embed.${kind}Hint`);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!url) return;
    if (shown !== url) return setShown(url);
    onPick(embedHtml(url, kind === "map" && !/[<:]/.test(typed) ? typed.trim() : name));
    onClose();
  };
  return (
    <Popup title={name} setState={onClose} closeBtn style={{ maxWidth: "460px", width: "100%" }}>
      <form className={dialog.form} onSubmit={submit}>
        <div className={style.embedLine}>
          <input aria-label={hint} placeholder={hint} value={typed} autoFocus onChange={(event) => setTyped(event.target.value)} />
          <div className={dialog.actions}>
            <button type="submit" data-main disabled={!url}>
              {t(shown && shown === url ? "c.insert" : "c.preview")}
            </button>
          </div>
        </div>
        <>
          {typed.trim() && !url && (
            <p className={style.embedNote} role="alert">
              {t(`site.embed.${kind}Invalid`)}
            </p>
          )}
        </>
        <>{shown && shown === url && <iframe className={style.embedShown} title={name} src={shown} referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />}</>
      </form>
    </Popup>
  );
};

export default EmbedDialog;
