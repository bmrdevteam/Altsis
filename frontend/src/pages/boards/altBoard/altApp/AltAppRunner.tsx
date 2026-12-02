import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import { altAppClient } from "./altAppClient";
import AltAppFrame from "./AltAppFrame";
import AppShare from "./AppShare";
import style from "./appStudio.module.scss";

type Runner = {
  title?: string;
  html?: string;
  published?: boolean;
  isStaff?: boolean;
  boardId?: string;
  boardName?: string;
  schoolId?: string;
  runnerToken?: string;
  shortCode?: string;
  formId?: string;
  hasDraft?: boolean;
  unpublishedEdits?: number;
};

const messageOf = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const AltAppRunner = () => {
  const { academyId = "", appToken = "" } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [app, setApp] = useState<Runner | null>(null);
  const [notice, setNotice] = useState("");
  const [share, setShare] = useState(false);

  useEffect(() => {
    let alive = true;
    altAppClient.run(appToken).then((data) => {
      if (alive) setApp(data);
    }).catch((error) => {
      if (alive) setNotice(messageOf(error, "앱을 열 수 없습니다."));
    });
    return () => { alive = false; };
  }, [appToken]);

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = `/${academyId}/apps/${appToken}/manifest.webmanifest`;
    document.head.appendChild(link);
    const theme = document.createElement("meta");
    theme.name = "theme-color";
    theme.content = "#1f6feb";
    document.head.appendChild(theme);
    const previous = document.title;
    return () => {
      link.remove();
      theme.remove();
      document.title = previous;
    };
  }, [academyId, appToken]);

  useEffect(() => {
    if (app?.title) document.title = app.title;
  }, [app?.title]);

  const back = () => {
    const schoolId = app?.schoolId || "";
    const boardId = app?.boardId || "";
    if (academyId && schoolId && boardId) {
      navigate(`/${academyId}/${schoolId}/boards/${boardId}#활동`);
      return;
    }
    navigate(-1);
  };

  const roleLabel = app?.isStaff ? "선생님" : "학생";

  return (
    <div className={style.runner}>
      <header className={style.runnerBar}>
        <button type="button" className={style.back} onClick={back}>보드</button>
        <h1>{app?.title || "앱"}</h1>
        {app?.isStaff && (
          <div className={style.actions}>
            <button type="button" className={style.choice} onClick={() => setShare(true)}>나누기</button>
            <button
              type="button"
              className={style.publish}
              onClick={() => navigate(`/${academyId}/apps/${appToken}/edit`)}
            >
              편집
            </button>
          </div>
        )}
      </header>
      {app?.isStaff && app.hasDraft && (
        <p className={style.draftNotice}>
          아직 게시되지 않은 수정 {Math.max(1, Number(app.unpublishedEdits || 1))}개가 있습니다.
          <button type="button" onClick={() => navigate(`/${academyId}/apps/${appToken}/edit`)}>편집</button>
        </p>
      )}
      {notice && <p className={style.empty}>{notice}</p>}
      {!notice && app && !app.html && (
        <p className={style.empty}>아직 게시되지 않은 앱입니다.{app.isStaff ? " 편집에서 게시한 뒤 다시 여세요." : ""}</p>
      )}
      {app?.html && (
        <div className={style.runnerFrame}>
          <AltAppFrame
            html={app.html}
            formId={app.formId}
            user={currentUser}
            fill
            appMeta={{ title: app.title, boardName: app.boardName, roleLabel }}
          />
        </div>
      )}
      {share && app?.runnerToken && (
        <AppShare
          academyId={academyId}
          token={app.runnerToken}
          shortCode={app.shortCode || ""}
          onClose={() => setShare(false)}
        />
      )}
    </div>
  );
};

export default AltAppRunner;
