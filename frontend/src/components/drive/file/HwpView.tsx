/** 한글 파일을 모양 그대로 보인다. 글자를 고르거나 복사할 때는 글자 보기로 바꾼다(화면 머리의 「글자로 보기」). */
import type { THwpFile } from "components/hwp/hwpFile";
import HwpPages from "components/hwp/HwpPages";
import style from "./driveFile.module.scss";

const HwpView = ({ file, asText }: { file: THwpFile; asText?: boolean }) =>
  asText ? (
    <article className={style.paper}>
      <pre className={style.plain}>{file.text}</pre>
    </article>
  ) : (
    <div className={style.sourceView}>
      <HwpPages file={file} />
    </div>
  );

export default HwpView;
