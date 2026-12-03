import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import Button from "components/button/Button";
import Callout from "components/callout/Callout";
import { altAppClient } from "./altAppClient";
import { parseAppPolicy } from "./appPolicy";
import AltAppFrame from "./AltAppFrame";
import AppInstall from "./AppInstall";
import AppShare from "./AppShare";
import { ActivityGlyph } from "../activityGlyph";
import { useDismiss } from "./useDismiss";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useDismiss(menuOpen, menuRef, () => setMenuOpen(false));

  useEffect(() => {
    let alive = true;
    altAppClient.run(appToken).then((data) => {
      if (!alive) return;
      setApp(data);
      if (data?.html && "caches" in window) {
        caches.open("altsis-app-html-v1").then((cache) => {
          cache.put(
            `/${academyId}/apps/${appToken}/published.html`,
            new Response(data.html, { headers: { "Content-Type": "text/html; charset=utf-8" } })
          );
        }).catch(() => undefined);
      }
    }).catch(async (error) => {
      if ("caches" in window) {
        try {
          const cache = await caches.open("altsis-app-html-v1");
          const hit = await cache.match(`/${academyId}/apps/${appToken}/published.html`);
          if (hit && alive) {
            const html = await hit.text();
            setApp({ title: "앱", html, published: true });
            setNotice("연결 없이 저장해 둔 화면입니다.");
            return;
          }
        } catch {
          /* 저장된 화면이 없으면 아래 안내를 보여 준다. */
        }
      }
      if (alive) setNotice(messageOf(error, "앱을 열 수 없습니다."));
    });
    return () => { alive = false; };
  }, [academyId, appToken]);

  useEffect(() => {
    document.querySelectorAll('link[rel="manifest"]').forEach((node) => node.remove());
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = `/${academyId}/apps/${appToken}/manifest.webmanifest`;
    document.head.appendChild(link);
    const theme = document.createElement("meta");
    theme.name = "theme-color";
    theme.content = "#313773";
    document.head.appendChild(theme);
    const previous = document.title;
    return () => {
      link.remove();
      theme.remove();
      document.title = previous;
      if (!document.querySelector('link[rel="manifest"]')) {
        const siteManifest = document.createElement("link");
        siteManifest.rel = "manifest";
        siteManifest.href = "/manifest.json";
        document.head.appendChild(siteManifest);
      }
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
  const permissions = parseAppPolicy(app?.html || "").permissions;
  const permit = [
    permissions.includes("geolocation") ? "이 앱은 위치를 사용해요." : "",
    permissions.includes("camera") ? "이 앱은 카메라를 사용해요." : "",
  ].filter(Boolean);

  return (
    <div className={style.runner}>
      <header className={style.runnerBar}>
        <button type="button" className={style.back} onClick={back}>
          <ActivityGlyph name="back" size={16} />
          보드
        </button>
        <img className={style.runnerIcon} src={`/${academyId}/apps/${appToken}/icon.png`} alt="" />
        <h1>{app?.title || "앱"}</h1>
        <div className={style.runnerActions}>
          <div className={style.menuWrap} ref={menuRef}>
            <button
              type="button"
              className={style.iconBtn}
              aria-label="앱 메뉴"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <ActivityGlyph name="more" size={18} />
            </button>
            {menuOpen && (
              <div className={style.runnerMenu}>
                <p>기기에 설치하면 수업 활동과 따로 열립니다.</p>
                <AppInstall />
              </div>
            )}
          </div>
          {app?.isStaff && (
            <>
              <Button type="ghost" className={style.ghostBtn} onClick={() => setShare(true)}>나누기</Button>
              <Button type="solid" className={style.primaryBtn} onClick={() => navigate(`/${academyId}/apps/${appToken}/edit`)}>편집</Button>
            </>
          )}
        </div>
      </header>
      {permit.length > 0 && (
        <div className={style.runnerPermit}>
          <Callout type="info" showIcon title={permit.join(" ")} />
        </div>
      )}
      {app?.isStaff && app.hasDraft && (
        <p className={style.draftNotice}>
          아직 게시되지 않은 수정 {Math.max(1, Number(app.unpublishedEdits || 1))}개가 있습니다.
          <button type="button" className={style.textBtn} onClick={() => navigate(`/${academyId}/apps/${appToken}/edit`)}>편집</button>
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
            runnerToken={app.runnerToken || appToken}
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
