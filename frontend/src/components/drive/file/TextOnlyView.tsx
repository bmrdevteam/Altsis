/** 편집기가 열지 못하는 파일에서 글자만 뽑아 보인다. 그 글로 새 문서를 만들 수 있다. */
import { useEffect, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { DriveAPI } from "hooks/useDriveAPI";
import { reasonText } from "../driveView";
import driveStyle from "../drive.module.scss";
import { codeOf } from "./useFileSave";
import style from "./driveFile.module.scss";

type Props = { id: string; /** 뽑은 글을 알린다. 못 뽑았으면 빈 글 */ onText: (text: string) => void; /** 안내 줄 없이 글만 */ bare?: boolean };

const TextOnlyView = ({ id, onText, bare }: Props) => {
  const [state, setState] = useState<{ text: string; cut: boolean } | { reason: string } | null>(null);
  useEffect(() => {
    let live = true;
    DriveAPI.RText(id)
      .then((next) => {
        if (!live) return;
        setState(next.text.trim() ? next : { reason: i18n.t("boards:drive.textOnly.empty") });
        onText(next.text);
      })
      .catch((err) => live && setState({ reason: reasonText(codeOf(err)) }));
    return () => {
      live = false;
    };
  }, [id, onText]);

  if (!state) {
    return (
      <p className={driveStyle.note} role="status">
        {i18n.t("boards:drive.loading")}
      </p>
    );
  }
  if ("reason" in state) return <p className={style.center}>{state.reason}</p>;
  return (
    <>
      {!bare && (
        <p className={style.banner}>
          <Svg type="infoCircle" width="18px" height="18px" />
          {i18n.t("boards:drive.textOnly.notice")}
        </p>
      )}
      <article className={style.paper}>
        <pre className={style.plain}>{state.text}</pre>
        {state.cut && <p className={driveStyle.note}>{i18n.t("boards:drive.textOnly.cut")}</p>}
      </article>
    </>
  );
};

export default TextOnlyView;
