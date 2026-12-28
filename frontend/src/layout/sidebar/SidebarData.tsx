import i18n from "i18n";
import Svg from "../../assets/svg/Svg";
import { ACADEMY_PAGES, OWNER_PAGES } from "components/sideMenu/menuPages";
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

/** 메뉴 이름을 찾는 함수. 보통은 화면 언어를 따르고, Alter에 보내는 화면 이름은 한국어로 고정해 넘긴다. */
export type TNavTranslate = (key: string) => string;
export const navT: TNavTranslate = (key) => i18n.t(key as "common:nav.guide");
export const navTKo: TNavTranslate = (key) => i18n.getFixedT("ko")(key as "common:nav.guide");

export const SidebarData = (auth: string, role?: string, tr: TNavTranslate = navT): any => {
  const { currentRegistration, currentSchool, currentUser } = useAuth();
  const schoolMgr = isSchoolManager(currentUser, currentSchool?._id);

  if (auth === "owner") {
    return [
      {
        title: "owner",
        name: tr("common:nav.owner"),
        path: OWNER_PAGES.academies.to,
        icon: <Svg type={OWNER_PAGES.academies.icon} />,
      },
      {
        title: "platform",
        name: tr("common:nav.platform"),
        path: OWNER_PAGES.platform.to,
        icon: <Svg type={OWNER_PAGES.platform.icon} />,
      },
      {
        title: "guide",
        name: tr("common:nav.guide"),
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
    name: tr("common:nav.schedule"),
    path: "/",
    icon: <Svg type="eventCalendar" />,
  });

  // 학부모: 수업(학교가 연 경우)·자녀 기록·문서
  if (currentRegistration?.role === "parent") {
    data.push(...parentNavLinks(currentSchool, tr));
  }

  // 수업·기록·문서는 활성화된 시즌 등록이 있을 때만
  if (currentRegistration && currentRegistration.role !== "parent") {
    data.push({
      title: "courses",
      name: tr("common:nav.courses"),
      path: "/courses",
      icon: <Svg type="menuBook" />,
      subLink: [
        currentRegistration?.permissionSyllabusV2
          ? {
              title: "design",
              name: tr("common:nav.courseDesign"),
              path: "/courses/design",
              icon: <Svg type="postAdd" />,
            }
          : undefined,
        currentRegistration?.permissionEnrollmentV2
          ? {
              title: "enroll",
              name: tr("common:nav.enroll"),
              path: "/courses/enroll",
              icon: <Svg type="search" />,
            }
          : undefined,
        {
          title: "list",
          name: tr("common:nav.courseList"),
          path: "/courses/list",
          icon: <Svg type="list" />,
        },
        {
          title: "classrooms",
          name: tr("common:nav.classrooms"),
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
            name: tr("common:nav.records"),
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
          name: tr("common:nav.records"),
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
            name: tr("common:nav.records"),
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
      name: tr("common:nav.docs"),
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
      name: tr("common:nav.boards"),
      path: "/boards",
      icon: <Svg type="dashboard" />,
      matchPaths: ["boards"],
    });
  }

  if (schoolMgr && auth !== "admin") {
    data.push({
      title: "admin",
      name: tr("common:nav.manage"),
      path: ACADEMY_PAGES.schools.to,
      icon: <Svg type="adminSettings" />,
      matchPaths: ["admin", "forms"],
      subLink: [
        {
          title: "forms",
          name: tr("common:nav.forms"),
          path: ACADEMY_PAGES.forms.to,
          icon: <Svg type={ACADEMY_PAGES.forms.icon} />,
        },
      ],
    });
  } else if (auth === "admin") {
    data.push({
      title: "admin",
      name: tr("common:nav.academyAdmin"),
      path: ACADEMY_PAGES.schools.to,
      icon: <Svg type="adminSettings" />,
      matchPaths: ["admin", "forms"],
      subLink: [
        {
          title: "forms",
          name: tr("common:nav.forms"),
          path: ACADEMY_PAGES.forms.to,
          icon: <Svg type={ACADEMY_PAGES.forms.icon} />,
        },
        {
          title: "users",
          name: tr("common:nav.users"),
          path: ACADEMY_PAGES.users.to,
          icon: <Svg type={ACADEMY_PAGES.users.icon} />,
        },
        {
          title: "plans",
          name: tr("common:nav.plan"),
          path: ACADEMY_PAGES.plans.to,
          icon: <Svg type={ACADEMY_PAGES.plans.icon} />,
        },
        {
          title: "backup",
          name: tr("common:nav.backup"),
          path: ACADEMY_PAGES.backup.to,
          icon: <Svg type={ACADEMY_PAGES.backup.icon} />,
        },
        ...(currentSchool?.academyFeatures?.sitePublishEnabled
          ? [
              {
                title: "site",
                name: tr("common:nav.website"),
                path: ACADEMY_PAGES.site.to,
                icon: <Svg type={ACADEMY_PAGES.site.icon} />,
              },
            ]
          : []),
        ...(currentSchool?.academyFeatures?.emailNotifyEnabled
          ? [
              {
                title: "email",
                name: tr("common:nav.email"),
                path: ACADEMY_PAGES.email.to,
                icon: <Svg type={ACADEMY_PAGES.email.icon} />,
              },
            ]
          : []),
      ],
    });
  }

  if (currentSchool?.links && currentSchool.links.length > 0) {
    data.push({
      title: "links",
      name: tr("common:nav.link"),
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
