import type { TAppTable } from "../../types";

const STUDENTS = Array.from({ length: 20 }, (_, i) => `학생 ${i + 1}`).join(", ");

/** 이름을 쓰는 웹앱이 함께 두는 표 */
export const NAMES: TAppTable = { id: "names", title: "이름 (쉼표로 나눕니다)", head: ["이름"], rows: [[STUDENTS]] };

/** 이름을 쓰는 웹앱의 맨 아래 글 */
export const PRIVATE = "이름은 이 화면에만 있고 어디에도 보내지 않습니다.";
