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

  return (
    <div className={style.myApps}>
      <h1>내 앱</h1>
      <p className={style.note}>내가 들어간 보드의 앱입니다. 누르면 앱만 열립니다.</p>
      <AppInstall />
      {notice && <p>{notice}</p>}
      {!notice && apps.length === 0 && <p className={style.note}>아직 열린 앱이 없습니다.</p>}
      <ul>
        {apps.map((app) => (
          <li key={app.runnerToken}>
            <button type="button" onClick={() => navigate(`/${academyId}/apps/${app.runnerToken}`)}>
              <strong>{app.title}</strong>
              <span>{app.boardName}{app.published ? "" : " · 게시 전"}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default MyApps;
