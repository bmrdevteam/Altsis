/**
 * 학부모의 사이드바(#2363): 수업(학교가 열어 둔 경우), 자녀 기록(조회 권한이 있는 양식만), 문서.
 * 일정·보드는 SidebarData가 모든 역할에 공통으로 넣는다.
 */
import i18n from "i18n";
import Svg from "../../assets/svg/Svg";
import { TSchool } from "types/schools";
import { parentCoursesOpen } from "utils/parentCourses";
import type { INavLink } from "./SidebarData";

/** 학부모가 볼 수 있는 기록 양식 이름 */
export const parentArchiveLabels = (
  school?: Pick<TSchool, "formArchive"> | null
): string[] =>
  (school?.formArchive ?? [])
    .filter((form) => form.authParent === "view")
    .map((form) => form.label);

export const parentNavLinks = (
  school?: Pick<TSchool, "formArchive" | "parentAccess"> | null,
  tr: (key: string) => string = (key) => i18n.t(key as "common:nav.guide")
): INavLink[] => {
  const links: INavLink[] = [];
  if (parentCoursesOpen(school)) {
    links.push({
      title: "courses",
      name: tr("common:nav.courses"),
      path: "/courses/list",
      icon: <Svg type="menuBook" />,
      matchPaths: ["courses"],
    });
  }
  const labels = parentArchiveLabels(school);
  if (labels.length > 0) {
    links.push({
      title: "childArchive",
      name: tr("common:nav.records"),
      path: `/childArchive/${labels[0]}`,
      icon: <Svg type="editNote" />,
      matchPaths: ["childArchive"],
      subLink: labels.map((label) => ({
        title: label,
        name: label,
        path: `/childArchive/${label}`,
        icon: <Svg type="file" />,
      })),
    });
  }
  links.push({
    title: "docs",
    name: tr("common:nav.docs"),
    path: "/docs",
    icon: <Svg type="article" />,
  });
  return links;
};
