import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import Button from "components/button/Button";
import { altAppClient } from "./altAppClient";
import AppInstall from "./AppInstall";
import pageStyle from "style/pages/enrollment.module.scss";
import { formatDotDate } from "../activityFace";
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
    <div className={pageStyle.section}>
      <div className={style.myAppsHead}>
        <div>
          <h1>내 앱</h1>
          <p className={style.note}>내가 들어간 보드의 앱입니다.</p>
        </div>
        <AppInstall />
      </div>
      {notice && <p className={style.empty}>{notice}</p>}
      {!notice && apps.length === 0 && <p className={style.empty}>아직 열린 앱이 없습니다.</p>}
      <ul className={style.appList}>
        {apps.map((app) => {
          const day = formatDotDate(app.updatedAt);
          return (
            <li key={app.runnerToken} className={style.appCard}>
              <button type="button" className={style.appMain} onClick={() => open(app.runnerToken)}>
                <img src={`/${academyId}/apps/${app.runnerToken}/icon.png`} alt="" />
                <span>
                  <strong>{app.title}</strong>
                  <em>
                    {app.boardName}
                    {day && <span className={style.appMeta}> · {day}</span>}
                  </em>
                </span>
              </button>
              <span><span className={style.badge}>{app.published ? "게시됨" : "초안"}</span></span>
              <time dateTime={app.updatedAt}>{day}</time>
              <div className={style.appActions}>
                <Button type="ghost" className={style.ghostBtn} onClick={() => open(app.runnerToken)}>열기</Button>
                {app.canEdit && (
                  <Button type="ghost" className={style.ghostBtn} onClick={() => navigate(`/${academyId}/apps/${app.runnerToken}/edit`)}>편집</Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default MyApps;
