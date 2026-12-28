export type TUser = {
  _id: string;
  auth: "owner" | "admin" | "manager" | "member";
  /** 학교 목록(GET /users?sid=)에서만: 그 학교에서의 등급(계정 등급이 owner·admin이면 그대로). */
  schoolLevel?: "owner" | "admin" | "manager" | "member";
  userId: string;
  userName: string;
  schools: {
    school: string;
    schoolId: string;
    schoolName: string;
    schoolAuth?: "manager" | "member";
    /** 내 정보(GET /users/current)에서만: 그 학교의 로고 주소 */
    logo?: string;
  }[];
  tel?: string;
  email?: string;
  snsId?: { google: string };
  profile?: string;
  calendar?: string;
  /** false면 비활성 계정 (로그인 불가, 활성 사용자 수에서 제외). 없으면 활성 */
  isActive?: boolean;
  deactivatedAt?: string | null;
  /** 학부모 전용 계정. 보드 채팅만 쓰고 일반 채팅·Alter는 쓰지 않는다 */
  isParent?: boolean;
  /** 화면 언어. 없으면 학원 기본 언어를 따른다 (i18n/locale.ts) */
  locale?: "ko" | "en";
  academyId: string;
  academyName: string;
};
