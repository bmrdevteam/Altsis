import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import { altAppClient } from "./altAppClient";
import AppInstall from "./AppInstall";
import style from "./appStudio.module.scss";

type AppRow = {
  title: string;
  description?: string;
  boardName?: string;
  runnerToken: string;
  published?: boolean;
  canEdit?: boolean;
  updatedAt?: string;
};

const when = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ko-KR");
};

const MyApps = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [apps, setApps] = useState<AppRow[]>([]);
  const [notice, setNotice] = useState("");
  const academyId = currentUser?.academyId || "";

  useEffect(() => {
    altAppClient.mine().then((data) => setApps(data.apps || [])).catch(() => {
      setNotice("앱 목록을 불러오지 못했습니다.");
    });
  }, []);

  const open = (token: string) => navigate(`/${academyId}/apps/${token}`);

  return (
    <div className={style.myApps}>
      <div className={style.myAppsHead}>
        <div>
          <h1>내 앱</h1>
          <p className={style.note}>내가 들어간 보드의 앱입니다.</p>
        </div>
        <AppInstall />
      </div>
      {notice && <p>{notice}</p>}
      {!notice && apps.length === 0 && <p className={style.note}>아직 열린 앱이 없습니다.</p>}
      <ul>
        {apps.map((app) => (
          <li key={app.runnerToken} className={style.appCard}>
            <button type="button" className={style.appMain} onClick={() => open(app.runnerToken)}>
              <img src={`/${academyId}/apps/${app.runnerToken}/icon.png`} alt="" />
              <span>
                <strong>{app.title}</strong>
                <em>{app.boardName}</em>
              </span>
            </button>
            <span className={app.published ? style.badgeOn : style.badge}>{app.published ? "게시됨" : "초안"}</span>
            <time>{when(app.updatedAt)}</time>
            <div className={style.appActions}>
              <button type="button" className={style.choice} onClick={() => open(app.runnerToken)}>열기</button>
              {app.canEdit && (
                <button type="button" className={style.publish} onClick={() => navigate(`/${academyId}/apps/${app.runnerToken}/edit`)}>편집</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default MyApps;
