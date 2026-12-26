import type { TAppTable } from "../../types";

const STUDENTS = Array.from({ length: 20 }, (_, i) => `학생 ${i + 1}`).join(", ");

/** 이름을 쓰는 웹앱이 함께 두는 표 */
export const NAMES: TAppTable = { id: "names", title: "이름 (쉼표로 나눕니다)", head: ["이름"], rows: [[STUDENTS]] };
