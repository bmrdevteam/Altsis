/** 드라이브 파일·폴더 정리(manage_drive). 구글 드라이브를 말한 턴은 열지 않는다. 업무 목록(skills.js)은 규칙 동결 대상이라 파일로 둔다. */
import { defineWorkSkill } from "./defineWorkSkill.js";

export const driveSkill = defineWorkSkill({
  id: "drive",
  name: "드라이브 정리",
  family: "drive",
  when: /(?<!구글\s*)드라이브/,
  pages: [],
  tools: ["manage_drive"],
});
