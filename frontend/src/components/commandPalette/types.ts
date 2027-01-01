export type CommandCategory = "page" | "user" | "course" | "board" | "post";

export interface CommandItem {
  id: string;
  category: CommandCategory;
  label: string;
  description?: string;
  icon: string;
  /** 지금 목록에 없어도 다시 열 수 있는 학교 안 주소(수업·보드·게시물) */
  path?: string;
  action: () => void;
}

export interface CommandGroup {
  category: CommandCategory;
  label: string;
  items: CommandItem[];
}

export interface RecentItem {
  id: string;
  label: string;
  description?: string;
  category: CommandCategory;
  icon: string;
  path?: string;
  /** 주소가 통하는 학교 */
  school?: string;
}
