import i18n from "i18n";
import React, { ReactElement, useEffect, useState } from "react";
import Svg from "assets/svg/Svg";
import SchoolPicker from "./SchoolPicker";
import style from "./sidebar.module.scss";
import { profileSrc } from "utils/avatarFallback";
import { useAuth } from "contexts/authContext";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useMenuNavigate } from "hooks/useMenuNavigate";
import Popup from "components/popup/Popup";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { clearAuthClientCookies } from "utils/authCookies";
import { loginPathForAcademy } from "utils/sessionAuth";
import { myInfoPath } from "utils/myInfoPath";
import { useCookies } from "react-cookie";
import type { TUser } from "types/users";

const Nav = ({
  children,
  open,
}: {
  children?: JSX.Element[] | JSX.Element;
  open: boolean;
}) => {
  return (
    <nav
      id="Sidebar"
      className={`${style.nav_container} ${open ? style.open : style.close}`}
    >
      {children}
    </nav>
  );
};

const NavLogo = ({ open, onClick }: { open: boolean; onClick: () => void }) => (
  <div className={style.nav_logo}>
    <button
      type="button"
      className={style.icon}
      onClick={onClick}
      title={i18n.t("common:shell.menu")}
      aria-label={i18n.t("common:shell.menu")}
      aria-expanded={open}
    >
      <Svg type="menu" width="24px" height="24px" />
    </button>
    <SchoolPicker folded={!open} />
  </div>
);

const Search = ({ setSearchRef }: { setSearchRef?: ReactElement }) => {
  return (
    <div className={style.search_container}>
      <div className={style.search}>
        <span className={style.icon}>{<Svg type="search" />}</span>

        <input
          // onKeyDown={(e) => {
          //   e.key === "Enter" && console.log("검색");
          // }}
          className={style.search_input}
          placeholder={i18n.t("common:shell.search")}
        />
      </div>
    </div>
  );
};

const NavLinks = ({ children }: { children?: JSX.Element[] | JSX.Element }) => {
  return <div className={style.nav_links}>{children}</div>;
};

const NavLink = ({
  children,
  icon,
  active,
  subLink,
  path,
  type,
  badge,
}: {
  children?: string;
  icon?: JSX.Element;
  active?: boolean;
  subLink?: JSX.Element[] | JSX.Element;
  path?: string;
  type?: "default" | "link";
  badge?: number;
}) => {
  const navigate = useMenuNavigate();
  const { currentUser } = useAuth();
  const [expanded, setExpanded] = useState<boolean | null>(null);

  // expanded가 null이면 active 상태를 따름, 아니면 수동 토글 값 사용
  const isExpanded = expanded !== null ? expanded : !!active;

  useEffect(() => {
    // active 상태 변경 시 수동 토글 초기화
    setExpanded(null);
  }, [active]);

  const hasTodo = badge != null && badge > 0;
  const todoLabel = hasTodo ? i18n.t(badge === 1 ? "common:shell.todoOne" : "common:shell.todoMany", { n: badge }) : undefined;
  const todoDot = hasTodo ? (
    <span
      className={style.nav_badge_dot}
      title={todoLabel}
      aria-label={todoLabel}
      role="status"
    />
  ) : null;

  return type === "default" ? (
    <div
      className={`${style.nav_link_container} ${active && style.active} ${
        subLink && isExpanded ? style.expanded : ""
      }`}
    >
      <div
        className={style.nav_link}
        onClick={() => {
          if (subLink) {
            setExpanded((prev) => (prev !== null ? !prev : !active));
          }
          currentUser && path && navigate(path);
        }}
      >
        <span className={style.icon}>
          {icon}
          {todoDot}
        </span>
        <span className={style.name}>{children}</span>
        {subLink && (
          <span
            className={`${style.chevron} ${isExpanded ? style.chevron_open : ""}`}
          >
            <Svg type="chevronDown" width="14px" height="14px" />
          </span>
        )}
      </div>
      {subLink}
    </div>
  ) : (
    <div className={`${style.nav_link_container} ${active && style.active}`}>
      <div
        className={style.nav_link}
        onClick={() => {
          window.open(path, "_blank", "noopener, noreferrer");
        }}
        title={path}
      >
        <span className={style.icon}>
          {icon}
          {todoDot}
        </span>
        <span className={style.name}>{children}</span>
      </div>
    </div>
  );
};
const SubLinks = ({ children }: { children: JSX.Element[] | JSX.Element }) => {
  return <div className={`${style.sub_links}`}>{children}</div>;
};

const SubLink = ({
  children,
  icon,
  handleClick,
  path,
  active,
  type,
}: {
  children?: string;
  icon?: JSX.Element;
  handleClick?: any;
  path?: string;
  active?: boolean;
  type?: "default" | "link";
}) => {
  const navigate = useMenuNavigate();
  const { currentUser } = useAuth();

  return (
    <div className={style.sub_link_container}>
      <div
        className={`${style.sub_link} ${active && style.active}`}
        onClick={() => {
          handleClick && handleClick();
          if (type === "link") {
            window.open(path, "_blank", "noopener, noreferrer");
          } else {
            currentUser && path && navigate(path);
          }
        }}
        title={type === "link" ? path : undefined}
      >
        <div className={style.icon}>{icon}</div>
        <div className={style.name}>{children}</div>
      </div>
    </div>
  );
};

const NavProfile = ({ onNavigate }: { onNavigate?: () => void }) => {
  const navigate = useAppNavigate();
  const { currentUser, currentRegistration } = useAuth();
  const [logoutPopupActive, setLogoutPopupActive] = useState(false);
  const { UserAPI } = useAPIv2();
  const [, , removeCookie] = useCookies();

  // 보던 화면을 다시 읽으면 그 주소가 다음에 로그인하는 사람에게 넘어간다
  const signedOutPath = currentUser?.auth === "owner" ? "/login" : loginPathForAcademy(currentUser?.academyId);

  const goToMyInfo = () => {
    if (currentUser?._id) {
      navigate(myInfoPath(currentUser._id, currentRegistration));
    } else {
      navigate("/login");
    }
    onNavigate?.();
  };

  const goToSettings = () => {
    if (currentUser?._id) {
      navigate("/settings");
    } else {
      navigate("/login");
    }
    onNavigate?.();
  };

  return (
    <>
      <div className={style.nav_profile_container}>
        <div className={style.nav_profile}>
          <button
            type="button"
            className={style.profile_img}
            onClick={goToMyInfo}
            title={i18n.t("common:shell.myInfo")}
            aria-label={i18n.t("common:shell.myInfo")}
          >
            <img
              src={profileSrc(currentUser?.profile, currentUser?.userName, currentUser?._id)}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src =
                  currentUser?.profile?.replace("/thumb/", "/original/") ?? "";
              }}
              alt=""
            />
          </button>
          <div className={style.profile_info}>
            <div
              className={style.username}
              onClick={goToMyInfo}
              title={i18n.t("common:shell.myInfo")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  goToMyInfo();
                }
              }}
            >
              {currentUser?.userName ?? i18n.t("common:shell.signIn")}
            </div>
            <div className={style.role}>{currentUser?.auth && i18n.t(`settings:user.auth.${currentUser.auth as TUser["auth"]}`)}</div>
          </div>
          <button
            type="button"
            className={style.settings}
            onClick={goToSettings}
            title={i18n.t("common:shell.settings")}
            aria-label={i18n.t("common:shell.settings")}
          >
            <Svg type="gear" width="18px" height="18px" />
          </button>
          <button
            type="button"
            className={style.logout}
            onClick={() => {
              setLogoutPopupActive(true);
            }}
            title={i18n.t("common:shell.signOut")}
            aria-label={i18n.t("common:shell.signOut")}
          >
            <Svg type="logout" width="18px" height="18px" />
          </button>
        </div>
      </div>
      {logoutPopupActive && (
        <Popup setState={setLogoutPopupActive} title={i18n.t("common:shell.signOut")} closeBtn>
          <div style={{ margin: "24px 0" }}>
            <Button
              type="ghost"
              disableOnclick
              onClick={() => {
                UserAPI.Logout()
                  .then(() => {
                    clearAuthClientCookies(removeCookie);
                    window.location.replace(signedOutPath);
                    setLogoutPopupActive(false);
                  })
                  .catch((err: any) => {
                    ALERT_ERROR(err);
                    clearAuthClientCookies(removeCookie);
                    window.location.replace(signedOutPath);
                  });
              }}
            >
              {i18n.t("common:shell.signOut")}
            </Button>
          </div>
        </Popup>
      )}
    </>
  );
};

export default Nav;
export { NavLogo, NavLinks, NavLink, Search, NavProfile, SubLink, SubLinks };
