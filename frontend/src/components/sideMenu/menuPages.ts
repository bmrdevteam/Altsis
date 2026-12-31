/**
 * 주소가 따로 있는 관리 화면의 아이콘·색·주소. 왼쪽 메뉴(PC), 첫 화면의 단추(휴대폰), 앱 사이드바가 모두 여기서 가져간다.
 * 한 메뉴 안에서 색이 겹치지 않게 고른다.
 */
import { Tone } from "components/panel/Panel";

export type MenuPage = { icon: string; tone: Tone; to: string };

export type OwnerPageKey = "academies" | "usage" | "templates" | "keys" | "platform";

export const OWNER_PAGES: Record<OwnerPageKey, MenuPage> = {
  academies: { icon: "school", tone: "blue", to: "/owner/academies" },
  usage: { icon: "analyze", tone: "green", to: "/owner/usage" },
  templates: { icon: "article", tone: "orange", to: "/owner/templates" },
  keys: { icon: "link", tone: "violet", to: "/owner/keys" },
  platform: { icon: "gear", tone: "gray", to: "/owner/platform" },
};

export type AcademyPageKey = "schools" | "users" | "forms" | "plans" | "email" | "backup";

export const ACADEMY_PAGES: Record<AcademyPageKey, MenuPage> = {
  schools: { icon: "school", tone: "blue", to: "/admin/schools/list" },
  users: { icon: "users", tone: "teal", to: "/admin/users" },
  forms: { icon: "article", tone: "orange", to: "/forms" },
  plans: { icon: "analyze", tone: "green", to: "/admin/plans" },
  email: { icon: "send", tone: "pink", to: "/admin/email" },
  backup: { icon: "save", tone: "gray", to: "/admin/backup" },
};
