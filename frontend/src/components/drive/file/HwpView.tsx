/** 한글 파일을 모양 그대로 보인다. 글자를 고르거나 복사할 때는 글자 보기로 바꾼다. */
import { useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import type { THwpFile } from "components/hwp/hwpFile";
import HwpPages from "components/hwp/HwpPages";
import driveStyle from "../drive.module.scss";
import style from "./driveFile.module.scss";

const HwpView = ({ file }: { file: THwpFile }) => {
  const [asText, setAsText] = useState(false);
  return (
    <>
      <div className={style.banner}>
        <Svg type="infoCircle" width="18px" height="18px" />
        <span>{i18n.t("boards:drive.hwp.notice")}</span>
        <button type="button" className={driveStyle.button} aria-pressed={asText} onClick={() => setAsText(!asText)}>
          {i18n.t("boards:drive.hwp.asText")}
        </button>
      </div>
      {asText ? (
        <article className={style.paper}>
          <pre className={style.plain}>{file.text}</pre>
        </article>
      ) : (
        <div className={style.sourceView}>
          <HwpPages file={file} />
        </div>
      )}
    </>
  );
};

export default HwpView;
