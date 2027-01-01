import i18n from "i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "contexts/authContext";
import { useAppNavigate } from "hooks/useAppNavigate";
import useAPIv2 from "hooks/useAPIv2";
import { SidebarData, INavLink } from "layout/sidebar/SidebarData";
import { TSyllabus } from "types/syllabuses";
import { TPost } from "types/post";
import { TBoard } from "types/board";
import { isAlterStudent } from "pages/boards/altBoard/formAiPermission";
import { goalsSidebarMode } from "pages/goals/goalSidebarVisibility";
import { roleName } from "utils/roleName";
import { myInfoPath } from "utils/myInfoPath";
import { personalPages } from "./personalPages";
import { CommandItem, CommandGroup, RecentItem } from "./types";

const MAX_RESULTS_PER_CATEGORY = 5;

/** 영어 이름은 대소문자를 가리지 않고 찾는다. */
const matches = (text: string | undefined, query: string): boolean =>
  !!text && text.toLowerCase().includes(query.toLowerCase());

/** 주소로 여는 항목. 「최근 검색」이 나중에 그 주소로 다시 간다. */
const linkTo = (navigate: (path: string) => void, path: string) => ({ path, action: () => navigate(path) });

/** 어느 검색어의 결과인지 함께 둔다. 글자를 더 치는 동안 앞 검색어의 결과가 보이거나 눌리지 않는다. */
type Found<T> = { query: string; list: T[] };

const useCommandPaletteSearch = (rawQuery: string) => {
  const query = rawQuery.trim();
  const { currentUser, currentRegistration, currentSchool, currentSeason } = useAuth();
  const { SyllabusAPI, PostAPI, BoardAPI } = useAPIv2();
  const navigate = useAppNavigate();

  const [courses, setCourses] = useState<Found<TSyllabus>>({ query: "", list: [] });
  const [posts, setPosts] = useState<Found<TPost & { boardName: string }>>({ query: "", list: [] });
  const searching = query.length >= 2;
  // 내가 볼 수 있는 보드(보드 화면과 같은 목록). 처음 찾을 때 한 번 읽는다
  const [boards, setBoards] = useState<TBoard[] | null>(null);
  const boardSchool = currentSchool?.boardEnabled === false || currentSchool?.academyFeatures?.boardEnabled === false ? undefined : currentSchool?._id;
  const isLoading = searching && (courses.query !== query || posts.query !== query || (!!boardSchool && !boards));
  const syllabusCache = useRef<TSyllabus[] | null>(null);

  // Page items from SidebarData (flattened)
  const pageItems = useMemo((): CommandItem[] => {
    if (!currentUser) return [];

    const sidebarItems: INavLink[] = SidebarData(
      currentUser.auth,
      currentRegistration?.role
    );

    return sidebarItems.flatMap((item) => {
      const items: CommandItem[] = [];

      if (item.path) {
        items.push({
          id: `page-${item.title}`,
          category: "page",
          label: item.name,
          icon: "search",
          action:
            item.type === "link"
              ? () => window.open(item.path!, "_blank")
              : () => navigate(item.path!),
        });
      }

      if (item.subLink) {
        for (const sub of item.subLink) {
          items.push({
            id: `page-${item.title}-${sub.title}`,
            category: "page",
            label: `${item.name} > ${sub.name}`,
            icon: "search",
            action:
              sub.type === "link"
                ? () => window.open(sub.path, "_blank")
                : () => navigate(sub.path),
          });
        }
      }

      return items;
    });
  }, [currentUser, currentRegistration, navigate]);

  // 내 정보·목표·설정
  const personalItems = useMemo(() => {
    if (!currentUser) return [];
    return personalPages({
      myInfo: myInfoPath(currentUser._id, currentRegistration),
      goals: goalsSidebarMode({ schoolId: currentSchool?._id, goalsEnabled: currentSchool?.goalsEnabled, user: currentUser }) === "active",
      isParent: currentUser.isParent === true,
      isStudent: isAlterStudent({ role: currentRegistration?.role, user: currentUser, schoolId: currentSchool?._id }),
      noSchool: !currentSchool,
    }).map((page) => ({
      searchOnly: page.searchOnly,
      item: {
        id: `page-${page.key}`,
        category: "page" as const,
        label: page.label,
        icon: "search",
        action: () => navigate(page.path),
      },
    }));
  }, [currentUser, currentSchool, currentRegistration, navigate]);

  // User items from registrations
  const userItems = useMemo((): CommandItem[] => {
    if (!currentSeason?.registrations) return [];

    return currentSeason.registrations.map((reg) => {
      const role = reg.role ? roleName(reg.role) : "";
      const parts = [role, reg.grade, reg.group].filter(Boolean);

      return {
        id: `user-${reg.user}`,
        category: "user" as const,
        label: reg.userName,
        description: `${reg.userId}${parts.length > 0 ? ` · ${parts.join(" ")}` : ""}`,
        icon: "user",
        action: () => navigate(`/search/${reg.user}`),
      };
    });
  }, [currentSeason, navigate]);

  // Course search (debounced API call + cache)
  useEffect(() => {
    if (!searching) return;
    let stale = false;

    const debounce = setTimeout(async () => {
      if (!syllabusCache.current && currentRegistration?.season) {
        try {
          const { syllabuses } = await SyllabusAPI.RSyllabuses({
            query: { season: currentRegistration.season },
          });
          syllabusCache.current = syllabuses;
        } catch {
          syllabusCache.current = [];
        }
      }
      if (stale) return;
      setCourses({
        query,
        list: (syllabusCache.current ?? []).filter(
          (s) =>
            matches(s.classTitle, query) ||
            matches(s.userName, query) ||
            s.teachers?.some((t) => matches(t.userName, query))
        ),
      });
    }, 300);

    return () => {
      stale = true;
      clearTimeout(debounce);
    };
  }, [query, searching, currentRegistration]);

  useEffect(() => {
    if (!searching || !boardSchool || boards) return;
    let stale = false;
    BoardAPI.RBoards({ query: { school: boardSchool, season: currentRegistration?.season } })
      .then((found) => found.boards)
      .catch(() => []) // 보드를 읽지 못해도 나머지 결과는 보인다
      .then((list) => !stale && setBoards(list));
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- BoardAPI는 그릴 때마다 새로 만들어진다
  }, [searching, boardSchool, boards, currentRegistration?.season]);

  // Post search (debounced API call)
  useEffect(() => {
    if (!searching) return;
    let stale = false;

    const debounce = setTimeout(async () => {
      let list: (TPost & { boardName: string })[] = [];
      if (currentRegistration?.school) {
        try {
          const found = await PostAPI.SearchPosts({
            query: { school: currentRegistration.school, q: query },
          });
          list = found.posts;
        } catch {
          // 게시물을 찾지 못해도 나머지 결과는 보인다
        }
      }
      if (!stale) setPosts({ query, list });
    }, 300);

    return () => {
      stale = true;
      clearTimeout(debounce);
    };
  }, [query, searching, currentRegistration]);

  // Build course CommandItems
  const courseItems = useMemo((): CommandItem[] => {
    if (courses.query !== query) return [];
    return courses.list.map((s) => {
      const teacherNames = s.teachers
        ?.filter((t) => t.confirmed)
        .map((t) => t.userName)
        .join(", ");
      const timeDesc = s.time
        ?.map((t) => `${t.day} ${t.start}~${t.end}`)
        .join(", ");
      const parts = [teacherNames, s.classroom, timeDesc].filter(Boolean);

      return {
        id: `course-${s._id}`,
        category: "course" as const,
        label: s.classTitle,
        description: parts.join(" · "),
        icon: "menuBook",
        ...linkTo(navigate, `/courses/mentoring/${s._id}`),
      };
    });
  }, [courses, query, navigate]);

  const boardItems = useMemo((): CommandItem[] => {
    if (!searching) return [];
    return (boards ?? [])
      .filter((board) => matches(board.name, query))
      .map((board) => ({
        id: `board-${board._id}`,
        category: "board" as const,
        label: board.name,
        icon: "dashboard",
        ...linkTo(navigate, `/boards/${board._id}`),
      }));
  }, [boards, searching, query, navigate]);

  // Build post CommandItems
  const postItems = useMemo((): CommandItem[] => {
    if (posts.query !== query) return [];
    return posts.list.map((post) => {
      const parts = [post.boardName, post.authorName].filter(Boolean);

      return {
        id: `post-${post._id}`,
        category: "post" as const,
        label: post.title,
        description: parts.join(" · "),
        icon: "article",
        ...linkTo(navigate, `/boards/${post.board}/post/${post._id}`),
      };
    });
  }, [posts, query, navigate]);

  // Filter and group results
  const results = useMemo((): CommandGroup[] => {
    const groups: CommandGroup[] = [];

    if (!query) {
      // Empty query: show quick navigation (all pages)
      const quickItems = [
        ...pageItems,
        ...personalItems.filter(({ searchOnly }) => !searchOnly).map(({ item }) => item),
      ];
      if (quickItems.length > 0) {
        groups.push({
          category: "page",
          label: i18n.t("common:ui.palette.quick"),
          items: quickItems,
        });
      }
      return groups;
    }

    // Filter pages
    const filteredPages = [...pageItems, ...personalItems.map(({ item }) => item)]
      .filter((item) => matches(item.label, query))
      .slice(0, MAX_RESULTS_PER_CATEGORY);

    if (filteredPages.length > 0) {
      groups.push({
        category: "page",
        label: i18n.t("common:ui.palette.page"),
        items: filteredPages,
      });
    }

    // Filter users
    const filteredUsers = userItems
      .filter(
        (item) =>
          matches(item.label, query) || matches(item.description, query)
      )
      .slice(0, MAX_RESULTS_PER_CATEGORY);

    if (filteredUsers.length > 0) {
      groups.push({
        category: "user",
        label: i18n.t("common:ui.palette.user"),
        items: filteredUsers,
      });
    }

    // Courses (already filtered via API/cache)
    const limitedCourses = courseItems.slice(0, MAX_RESULTS_PER_CATEGORY);
    if (limitedCourses.length > 0) {
      groups.push({
        category: "course",
        label: i18n.t("common:ui.palette.course"),
        items: limitedCourses,
      });
    }

    if (boardItems.length > 0) {
      groups.push({
        category: "board",
        label: i18n.t("common:ui.palette.board"),
        items: boardItems.slice(0, MAX_RESULTS_PER_CATEGORY),
      });
    }

    // Posts (already filtered via API)
    const limitedPosts = postItems.slice(0, MAX_RESULTS_PER_CATEGORY);
    if (limitedPosts.length > 0) {
      groups.push({
        category: "post",
        label: i18n.t("common:ui.palette.post"),
        items: limitedPosts,
      });
    }

    return groups;
  }, [query, pageItems, personalItems, userItems, courseItems, boardItems, postItems]);

  const flatResults = useMemo(
    () => results.flatMap((group) => group.items),
    [results]
  );

  /**
   * 「최근 검색」의 한 줄을 지금 열 수 있는 것으로. 열 수 없으면 null이다.
   * 화면과 사람은 지금 볼 수 있는 목록에서 찾고, 나머지는 저장한 학교에서만 그 주소로 간다.
   */
  const itemOfRecent = (recent: RecentItem): CommandItem | null => {
    const known = [...pageItems, ...personalItems.map(({ item }) => item), ...userItems].find(({ id }) => id === recent.id);
    if (known) return known;
    const { path, school, ...item } = recent;
    return path && school === currentSchool?._id ? { ...item, ...linkTo(navigate, path) } : null;
  };

  return { results, flatResults, isLoading, itemOfRecent };
};

export default useCommandPaletteSearch;
