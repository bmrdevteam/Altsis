/**
 * 계정을 만들 때의 학부모 전용 표시(#2363).
 * 학부모 전용 계정은 허용된 화면만 쓴다. 학기에 학부모로 등록하기 전에도 제한이 걸리도록 만들 때부터 표시한다.
 * 화면에서는 등급 고르기에 「학부모」를 한 줄 더 두고, 서버에는 멤버 등급 + isParent로 보낸다.
 */
export const PARENT_GRADE = "parent";

export type AccountGrade = "member" | "manager" | "admin" | typeof PARENT_GRADE;

export const accountFromGrade = (
  grade: AccountGrade,
): { auth: "member" | "manager" | "admin"; isParent: boolean } =>
  grade === PARENT_GRADE
    ? { auth: "member", isParent: true }
    : { auth: grade, isParent: false };

const YES = new Set(["y", "yes", "o", "true", "1", "예", "네", "학부모"]);

/** 엑셀 「학부모」 칸. 비어 있거나 다른 값이면 일반 계정이다. */
export const parseParentCell = (value: unknown): boolean =>
  YES.has(
    String(value ?? "")
      .trim()
      .toLowerCase(),
  );
