import { useEffect, useState } from "react";
import { altAppClient } from "./altAppClient";
import AltAppFrame from "./AltAppFrame";
import AltAppStudio from "./AltAppStudio";
import style from "./appStudio.module.scss";

type Props = {
  formId: string;
  canManage: boolean;
  user?: { _id?: string; userId?: string; userName?: string } | null;
  onBack: () => void;
};

const messageOf = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const AltAppPlay = ({ formId, user, onBack }: Omit<Props, "canManage">) => {
  const [html, setHtml] = useState("");
  const [title, setTitle] = useState("");
  const [boardName, setBoardName] = useState("");
  const [roleLabel, setRoleLabel] = useState("학생");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    altAppClient.detail(formId).then((data) => {
      setHtml(data.app?.html || "");
      setTitle(data.form?.title || "앱");
      setBoardName(data.boardName || data.access?.boardName || "");
      setRoleLabel(data.access?.role === "admin" || data.access?.role === "writer" ? "선생님" : "학생");
    }).catch((error) => setNotice(messageOf(error, "앱을 불러오지 못했습니다.")));
  }, [formId]);

  return (
    <div className={style.play}>
      <div className={style.playBar}>
        <button type="button" className={style.back} onClick={onBack}>목록</button>
      </div>
      {notice && <p className={style.empty}>{notice}</p>}
      {!notice && !html && <p className={style.empty}>아직 열리지 않은 앱입니다.</p>}
      {html && (
        <div className={style.playFrame}>
          <AltAppFrame
            html={html}
            formId={formId}
            user={user}
            bare
            appMeta={{ title, boardName, roleLabel }}
          />
        </div>
      )}
    </div>
  );
};

const AltAppView = ({ formId, canManage, user, onBack }: Props) => {
  if (!canManage) return <AltAppPlay formId={formId} user={user} onBack={onBack} />;
  return <AltAppStudio formId={formId} user={user} onBack={onBack} />;
};

export default AltAppView;
