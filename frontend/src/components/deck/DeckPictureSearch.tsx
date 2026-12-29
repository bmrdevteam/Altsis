import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import usePictureAPI, { TFoundPicture } from "hooks/usePictureAPI";
import { messageFromResponse } from "hooks/_message";
import { pictureFile } from "./picture";
import style from "./deck.module.scss";

type Props = {
  onPick: (picture: File) => Promise<void>;
  onClose: () => void;
};

/** 웹에서 그림을 찾아 넣는 창. 찾은 결과에는 찾은 곳(Pixabay)을 보인다. */
const DeckPictureSearch = ({ onPick, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const { RPictures, RPicture } = usePictureAPI();
  const [words, setWords] = useState("");
  const [found, setFound] = useState<TFoundPicture[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setFailed("");
    try {
      await work();
    } catch (error) {
      setFailed(messageFromResponse(error, t("slides.findFailed")));
    } finally {
      setBusy(false);
    }
  };
  const search = (event: FormEvent) => {
    event.preventDefault();
    const q = words.trim();
    if (q && !busy) void run(async () => setFound(await RPictures(q)));
  };
  const pick = ({ id }: TFoundPicture) =>
    run(async () => {
      await onPick(pictureFile(id, await RPicture(id)));
      onClose();
    });

  return (
    <Popup title={t("slides.findImage")} setState={onClose} closeBtn contentScroll style={{ borderRadius: "8px", maxWidth: "720px", width: "100%" }}>
      <form className={style.find} onSubmit={search}>
        <input autoFocus value={words} maxLength={60} aria-label={t("slides.findWords")} placeholder={t("slides.findWords")} onChange={(event) => setWords(event.target.value)} />
        <Button type="ghost" disabled={busy || !words.trim()} onClick={search}>
          {t("slides.find")}
        </Button>
      </form>
      <div className={style.found} aria-busy={busy}>
        {failed && <p role="alert">{failed}</p>}
        {found && !found.length && !failed && <p>{t("slides.findNone")}</p>}
        {found?.map((picture) => (
          <button key={picture.id} type="button" disabled={busy} onClick={() => pick(picture)} title={picture.by} aria-label={picture.tags || picture.by}>
            <img src={picture.preview} alt="" loading="lazy" />
          </button>
        ))}
      </div>
      <p className={style.findFrom}>
        <a href="https://pixabay.com/" target="_blank" rel="noreferrer">
          Pixabay
        </a>
      </p>
    </Popup>
  );
};

export default DeckPictureSearch;
