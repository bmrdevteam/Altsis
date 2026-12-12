/**
 * 학기 설정을 읽고 바꿀 수 있는 사람: 그 학기 학교의 관리자(라우트 isAdManager + requireSeasonSchoolManager와 같은 기준).
 * 도구는 라우트 미들웨어를 거치지 않고 컨트롤러를 부르므로 카드 전과 저장 전에 여기서 다시 본다.
 */

import { hasAnySchoolManagerRole, isSchoolManager } from "../../utils/schoolManager.js";

export const canManageSeasons = (user) => hasAnySchoolManagerRole(user);
export const canManageSeason = (user, season) =>
  Boolean(season?.school) && hasAnySchoolManagerRole(user) && isSchoolManager(user, season.school);
