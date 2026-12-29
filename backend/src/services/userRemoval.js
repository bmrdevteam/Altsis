/**
 * 계정을 지울 때 함께 없앨 본인만의 것. 보드 글·공유 스킬처럼 다른 사람이 쓰는 것은 남긴다.
 */
import { AlterAccessToken, AlterConnection, AlterCustomSkill, AlterMemory, PersonalNote } from "../models/index.js";
import { trashSpace } from "./drive/trash.js";

/** 개인 데이터를 지운다. 실패하면 던지므로, 계정을 지우기 전에 불러 다시 시도할 수 있게 한다. */
export const removePersonalData = async (academyId, userId) => {
  // Alter 기억은 본인만 쓰는 개인 데이터다.
  await AlterMemory(academyId).deleteMany({ user: userId });
  // 메모지도 본인만 본다. 붙인 파일은 아래에서 내 드라이브와 함께 휴지통에 들어간다.
  await PersonalNote(academyId).deleteMany({ user: userId });
  // 개인 스킬도 본인만 쓴다. 공유·학교 스킬은 다른 교사가 쓰므로 남긴다.
  await AlterCustomSkill(academyId).deleteMany({ owner: userId, visibility: "personal" });
  // 외부 AI 연결 토큰(지운 계정의 토큰은 이미 쓸 수 없지만 남기지 않는다).
  await AlterAccessToken(academyId).deleteMany({ user: userId });
  // 구글 캘린더 연결 토큰(구글 쪽 권한은 사용자가 구글 계정 설정에서 거둘 수 있다).
  await AlterConnection(academyId).deleteMany({ user: userId });
  // 내 자료는 휴지통에 넣어 30일 뒤 지운다. 보드에 올린 자료는 남는다.
  await trashSpace(academyId, { type: "user", id: userId });
};
