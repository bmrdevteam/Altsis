/**
 * @file 404 Page
 *
 * when the page is not avaible
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */
import React from "react";
import { useLocation } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useTheme } from "contexts/themeContext";
import { useAuth } from "contexts/authContext";
import { INavLink, SidebarData } from "layout/sidebar/SidebarData";
import { openCommandPalette } from "components/commandPalette/useCommandPalette";
import Svg from "assets/svg/Svg";
import style from "./notFound.module.scss";

type Props = {};

/** 새 디자인 스타일(베타): 메뉴를 가리지 않고, 검색·바로가기로 길을 찾게 돕는다 */
const NotFoundModern = () => {
  const navigate = useAppNavigate();
  const location = useLocation();
  const { currentUser, currentRegistration } = useAuth();
  // 왼쪽 메뉴와 같은 항목 (바깥 링크·하위 메뉴만 있는 항목은 뺀다)
  const shortcuts: INavLink[] = (
    SidebarData(currentUser?.auth, currentRegistration?.role) || []
  ).filter((d: INavLink) => d && d.path && d.type !== "link");
  const canGoBack = window.history.length > 1;

  return (
    <div className={style.page}>
      <div className={style.body}>
        <div className={style.code}>404</div>
        <h1 className={style.title}>페이지를 찾을 수 없어요</h1>
        <p className={style.desc}>
          주소가 바뀌었거나 지워진 페이지일 수 있어요.{" "}
          <span className={style.path}>{location.pathname}</span>
        </p>
        <div className={style.actions}>
          {canGoBack && (
            <button
              type="button"
              className={style.btn}
              onClick={() => navigate(-1)}
            >
              ← 이전 페이지
            </button>
          )}
          <button
            type="button"
            className={`${style.btn} ${style.btnPrimary}`}
            onClick={() => navigate("/", { replace: true })}
          >
            첫 화면으로
          </button>
        </div>

        {currentUser && (
          <div className={style.help}>
            <div className={style.helpTitle}>이렇게 찾아보세요</div>
            <button
              type="button"
              className={style.search}
              onClick={openCommandPalette}
            >
              <Svg type="search" width="16px" height="16px" />
              <span className={style.searchText}>
                메뉴, 수업, 사람, 글 검색
              </span>
              <span className={style.kbd}>Ctrl+K</span>
            </button>
            {shortcuts.length > 0 && (
              <div className={style.chips}>
                {shortcuts.map((d) => (
                  <button
                    key={d.title}
                    type="button"
                    className={style.chip}
                    onClick={() => navigate(d.path as string)}
                  >
                    <span className={style.chipIcon}>{d.icon}</span>
                    {d.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const Http404 = (props: Props) => {
  const navigate = useAppNavigate();
  const { designStyle } = useTheme();
  if (designStyle === "modern") return <NotFoundModern />;
  return (
    <div
      className="page_container"
      style={{
        flex: "1 1 0",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        height: "100vh",
        flexDirection: "column",
        position: "fixed",
        width: "100vw",
        left: 0,
        background: "var(--background-color)",
        fontSize: "16px",
      }}
    >
      <strong
        style={{ fontSize: "32px", marginBottom: "4px" }}
        onClick={() => {}}
      >
        404
      </strong>
      {/* <iframe
        src="https://gifer.com/embed/JwN"
        width={480}
        height={269.76}
        frameBorder="0"
        title="catgif"
      ></iframe> */}

      <div>페이지를 찾을수 없음 </div>
      <div
        style={{ cursor: "pointer" }}
        onClick={() => {
          navigate("/", { replace: true });
        }}
      >
        <strong> 홈으로 </strong>
      </div>
    </div>
  );
};

export default Http404;
