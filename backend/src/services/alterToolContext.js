/**
 * 학교 밖에서 온 호출(MCP 앱, 요청 페이지)이 Alter 도구를 부를 때 쓰는 도구 맥락.
 * 접근 검사(resolveMcpAccess)를 지난 결과로만 만든다. AI 키는 맥락에 넣지 않는다.
 * 예전엔 MCP 처리기 안에만 있었는데, 요청 페이지도 같은 맥락으로 결과를 검사해야 해서 한 곳으로 옮겼다.
 */
import { isSchoolManager } from "../utils/schoolManager.js";

export const externalToolContext = ({ academyId, user, access, seasonId }) => {
  const academy = typeof access.academy?.toObject === "function" ? access.academy.toObject() : { ...access.academy };
  delete academy.aiApiKey;
  return {
    academyId,
    user,
    academy,
    school: access.school,
    season: access.season,
    seasonId: String(access.season?._id || seasonId),
    registration: access.registration,
    isSchoolManager: isSchoolManager(user, access.school?._id),
    message: "",
    screen: {},
    pageContext: {},
  };
};
