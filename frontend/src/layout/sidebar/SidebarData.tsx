import Svg from "../../assets/svg/Svg";
import { linkHref } from "utils/schoolLinks";
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";
import { parentNavLinks } from "./parentNav";

export interface INavLink {
  title: string;
  name: string;
  path?: string;
  icon: JSX.Element;
  subLink?: INavSubLink[];
  type?: "default" | "link";
  matchPaths?: string[];
  /** 할 일 있음 표시용 카운트 (0 이하면 숨김; UI는 점만 표시) */
  badge?: number;
}

export interface INavSubLink {
  title: string;
  name: string;
  path: string;
  icon: JSX.Element;
  type?: "default" | "link";
}

export const SidebarData = (auth: string, role?: string): any => {
  const { currentRegistration, currentSchool, currentUser } = useAuth();
  const schoolMgr = isSchoolManager(currentUser, currentSchool?._id);

  if (auth === "owner") {
    return [
      {
        title: "owner",
        name: "소유자",
        path: "/owner/academies",
        icon: <Svg type="school" />,
      },
      {
        title: "platform",
        name: "플랫폼 설정",
        path: "/owner/platform",
        icon: <Svg type="gear" />,
      },
      {
        title: "guide",
        name: "안내",
        path: "/guide",
        icon: <Svg type="article" />,
        matchPaths: ["guide"],
      },
    ];
  }

  const data = [];

  // 일정·보드는 시즌(Registration) 없이도 노출 (보드 중심 학교)
  data.push({
    title: "schedule",
    name: "일정",
    path: "/",
    icon: <Svg type="eventCalendar" />,
  });

  // 학부모: 수업(학교가 연 경우)·자녀 기록·문서
  if (currentRegistration?.role === "parent") {
    data.push(...parentNavLinks(currentSchool));
  }

  // 수업·기록·문서는 활성화된 시즌 등록이 있을 때만
  if (currentRegistration && currentRegistration.role !== "parent") {
    data.push({
      title: "courses",
      name: "수업",
      path: "/courses",
      icon: <Svg type="menuBook" />,
      subLink: [
        currentRegistration?.permissionSyllabusV2
          ? {
              title: "design",
              name: "수업 개설",
              path: "/courses/design",
              icon: <Svg type="postAdd" />,
            }
          : undefined,
        currentRegistration?.permissionEnrollmentV2
          ? {
              title: "enroll",
              name: "수강 신청",
              path: "/courses/enroll",
              icon: <Svg type="search" />,
            }
          : undefined,
        {
          title: "list",
          name: "전체 목록",
          path: "/courses/list",
          icon: <Svg type="list" />,
        },
        {
          title: "classrooms",
          name: "강의실 현황",
          path: "/courses/classrooms",
          icon: <Svg type="meetingRoom" />,
        },
      ].filter((element: any) => element !== undefined),
    });
    if (currentRegistration.role === "teacher") {
      if (currentSchool?.formArchive) {
        const isManager = schoolMgr;
        const formArchive = currentSchool.formArchive?.filter(
          (form: any) =>
            (form.authTeacher && form.authTeacher !== "undefined") ||
            (isManager && form.authManager === "viewAndEdit")
        );
        if (formArchive?.length > 0) {
          data.push({
            title: "archive",
            name: "기록",
            path: "/archive",
            icon: <Svg type="editNote" />,
            subLink: formArchive.map((val: any) => {
              return {
                title: val.label,
                name: val.label,
                path: `/archive/${val.label}`,
                icon: <Svg type="file" />,
              };
            }),
          });
        }
      }
    } else if (currentRegistration.role === "student") {
      const myFormArchive = currentSchool?.formArchive?.filter(
        (form: any) => form.authStudent && form.authStudent !== "undefined"
      );
      if (myFormArchive?.length > 0) {
        data.push({
          title: "myArchive",
          name: "기록",
          path: "/myArchive",
          icon: <Svg type="editNote" />,
          subLink: myFormArchive.map((val: any) => {
            return {
              title: val.label,
              name: val.label,
              path: `/myArchive/${val.label}`,
              icon: <Svg type="file" />,
            };
          }),
        });
      }
      // 관리자이면서 학생인 경우, 관리자 권한이 있는 기록도 표시
      if (schoolMgr && currentSchool?.formArchive) {
        const managerFormArchive = currentSchool.formArchive?.filter(
          (form: any) => form.authManager === "viewAndEdit"
        );
        if (managerFormArchive?.length > 0) {
          data.push({
            title: "archive",
            name: "기록",
            path: "/archive",
            icon: <Svg type="editNote" />,
            subLink: managerFormArchive.map((val: any) => {
              return {
                title: val.label,
                name: val.label,
                path: `/archive/${val.label}`,
                icon: <Svg type="file" />,
              };
            }),
          });
        }
      }
    }
    data.push({
      title: "docs",
      name: "문서",
      path: "/docs",
      icon: <Svg type="article" />,
    });
  }

  if (
    currentSchool?.boardEnabled !== false &&
    currentSchool?.academyFeatures?.boardEnabled !== false
  ) {
    data.push({
      title: "boards",
      name: "보드",
      path: "/boards",
      icon: <Svg type="dashboard" />,
      matchPaths: ["boards"],
    });
  }

  if (schoolMgr && auth !== "admin") {
    data.push({
      title: "admin",
      name: "관리",
      path: "/admin/schools/list",
      icon: <Svg type="adminSettings" />,
      matchPaths: ["admin", "forms"],
      subLink: [
        {
          title: "forms",
          name: "양식",
          path: "/forms",
          icon: <Svg type="description" />,
        },
      ],
    });
  } else if (auth === "admin") {
    data.push({
      title: "admin",
      name: "아카데미 관리자",
      path: "/admin/schools/list",
      icon: <Svg type="adminSettings" />,
      matchPaths: ["admin", "forms"],
      subLink: [
        {
          title: "forms",
          name: "양식",
          path: "/forms",
          icon: <Svg type="description" />,
        },
        {
          title: "users",
          name: "사용자",
          path: "/admin/users",
          icon: <Svg type="user" />,
        },
        {
          title: "plans",
          name: "플랜",
          path: "/admin/plans",
          icon: <Svg type="analyze" />,
        },
        {
          title: "backup",
          name: "백업 및 복구",
          path: "/admin/backup",
          icon: <Svg type="save" />,
        },
        ...(currentSchool?.academyFeatures?.sitePublishEnabled
          ? [
              {
                title: "site",
                name: "공개 웹사이트",
                path: "/admin/site",
                icon: <Svg type="code" />,
              },
            ]
          : []),
        ...(currentSchool?.academyFeatures?.emailNotifyEnabled
          ? [
              {
                title: "email",
                name: "이메일 알림",
                path: "/admin/email",
                icon: <Svg type="notification" />,
              },
            ]
          : []),
      ],
    });
  }

  if (currentSchool?.links && currentSchool.links.length > 0) {
    data.push({
      title: "links",
      name: "링크",
      icon: <Svg type="openInNew" />,
      subLink: currentSchool.links.map(
        (link: { title: string; url: string }) => ({
          title: `link-${link.title}`,
          name: link.title,
          path: linkHref(link.url), // 앞머리 없는 주소도 바깥 주소로(#2564)
          icon: <Svg type="openInNew" />,
          type: "link" as const,
        })
      ),
    });
  }

  return data;
};
