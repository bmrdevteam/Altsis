import React, { useEffect, useState } from "react";

import { useAuth } from "../../contexts/authContext";
import style from "./sidebar.module.scss";
import Nav, {
  NavLogo,
  NavLink,
  NavLinks,
  Search,
  NavProfile,
  SubLink,
  SubLinks,
} from "./sidebar.components";
import { INavLink, SidebarData } from "./SidebarData";
import useAPIv2 from "hooks/useAPIv2";

import { useLocation } from "react-router-dom";
import {
  getSchoolTodosCached,
  schoolTodosCacheKey,
  useTodosVersion,
} from "pages/boards/schoolTodosCache";
import {
  courseTodosCacheKey,
  getCourseTodosCached,
} from "pages/courses/courseTodosCache";
import GoalsSidebarWidget from "./GoalsSidebarWidget";

type Props = {};

const Sidebar = (props: Props) => {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const { currentUser, currentRegistration, currentSchool, currentSeason } =
    useAuth();
  const { AltSheetRowAPI, SyllabusAPI } = useAPIv2();
  const [boardsTodoCount, setBoardsTodoCount] = useState(0);
  const [coursesTodoCount, setCoursesTodoCount] = useState(0);

  useEffect(() => {
    setSidebarOpen(window.localStorage.getItem("AppSidebarStatus") === "open");
  }, []);

  useEffect(() => {
    if (sidebarOpen) {
      window.localStorage.setItem("AppSidebarStatus", "open");
    } else {
      window.localStorage.setItem("AppSidebarStatus", "close");
    }
  }, [sidebarOpen]);

  const currentSeasonId =
    currentRegistration?.season || currentSeason?._id || undefined;
  const todosVersion = useTodosVersion();

  // 보드 할 일 뱃지 (사이드바) — school/season 변경 시에만 (pathname마다 재호출하지 않음)
  useEffect(() => {
    if (
      !currentSchool?._id ||
      currentSchool.boardEnabled === false ||
      currentSchool.academyFeatures?.boardEnabled === false
    ) {
      setBoardsTodoCount(0);
      return;
    }
    let cancelled = false;
    const key = schoolTodosCacheKey(currentSchool._id, currentSeasonId);
    getSchoolTodosCached(key, () =>
      AltSheetRowAPI.RAltSheetRowSchoolTodos({
        query: {
          school: currentSchool._id,
          ...(currentSeasonId ? { season: currentSeasonId } : {}),
        },
      })
    )
      .then(({ count }) => {
        if (!cancelled) setBoardsTodoCount(count || 0);
      })
      .catch(() => {
        if (!cancelled) setBoardsTodoCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [currentSchool?._id, currentSeasonId, todosVersion]); // 승인·채점 뒤 다시(#2663)

  // 수업 할 일 뱃지 (사이드바)
  useEffect(() => {
    if (!currentSchool?._id || !currentSeasonId) {
      setCoursesTodoCount(0);
      return;
    }
    let cancelled = false;
    const key = courseTodosCacheKey(currentSchool._id, currentSeasonId);
    getCourseTodosCached(key, () =>
      SyllabusAPI.RSyllabusCourseTodos({
        query: {
          school: currentSchool._id,
          season: currentSeasonId,
        },
      })
    )
      .then(({ count }) => {
        if (!cancelled) setCoursesTodoCount(count || 0);
      })
      .catch(() => {
        if (!cancelled) setCoursesTodoCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [currentSchool?._id, currentSeasonId]);

  const onGuide = location.pathname === "/guide" || location.pathname.startsWith("/guide/") || location.pathname.split("/")[3] === "guide";
  return (
    <Nav open={sidebarOpen}>
      <NavLogo
        open={sidebarOpen}
        onClick={() => {
          setSidebarOpen((prev: boolean) => {
            return !prev;
          });
        }}
      />

      <div className={style.nav_links}>
        {/* <Search /> */}
        <div
          onClick={() => {
            if (window.innerWidth < 800) {
              setSidebarOpen(false);
            }
          }}
        >
          {SidebarData(currentUser?.auth, currentRegistration?.role).map(
            (data: INavLink, index: number) => {
              return (
                data && (
                  <NavLink
                    key={index}
                    path={data.path}
                    icon={data.icon}
                    badge={
                      data.title === "boards"
                        ? boardsTodoCount
                        : data.title === "courses"
                          ? coursesTodoCount
                          : data.badge
                    }
                    active={
                      data.path === "/guide"
                        ? onGuide
                        : onGuide // 안내를 열면 「일정」(학교 첫 화면)이 켜져 보였다(#2634)
                        ? false
                        : location.pathname.split("/")[3]
                        ? data.title.includes(location.pathname.split("/")[3]) ||
                          (data.matchPaths?.includes(
                            location.pathname.split("/")[3]
                          ) ?? false)
                        : data.path === "/"
                    }
                    subLink={
                      data.subLink && (
                        <SubLinks>
                          {data.subLink.map((sbData, index) => {
                            return (
                              <SubLink
                                key={index}
                                icon={sbData.icon}
                                path={sbData.path}
                                type={sbData.type}
                                active={
                                  !!location.pathname.split("/")[3] &&
                                  decodeURI(
                                    location.pathname.replace(
                                      /^\/[^/]+\/[^/]+/,
                                      ""
                                    )
                                  ).includes(sbData.path)
                                }
                              >
                                {sbData.name}
                              </SubLink>
                            );
                          })}
                        </SubLinks>
                      )
                    }
                    type={data.type ?? "default"}
                  >
                    {data.name}
                  </NavLink>
                )
              );
            }
          )}
        </div>
      </div>
      <GoalsSidebarWidget
        open={sidebarOpen}
        onNavigate={() => {
          if (window.innerWidth < 800) {
            setSidebarOpen(false);
          }
        }}
      />
      <NavProfile
        onNavigate={() => {
          if (window.innerWidth < 800) {
            setSidebarOpen(false);
          }
        }}
      />
    </Nav>
  );
};

export default Sidebar;
