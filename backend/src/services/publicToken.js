/**
 * 로그인 없이 여는 공유 주소(웹앱 공개 링크, 홈페이지 공유 링크)를 읽는 한곳.
 * 주소만으로 학원 자료를 여는 길은 splitPublicToken을 바로 쓰지 않고 여기를 지난다.
 */
import { hasAcademyConnection } from "../_database/mongodb/index.js";
import { ROOT_ACADEMY_ID } from "../utils/ownerBootstrap.js";
import { isAcademyOpen } from "./accountAccess.js";
import { splitPublicToken } from "./altAppToken.js";

/**
 * 켜져 있는 학원의 주소면 { academyId, secret, tokenHash }. 모양이 틀렸거나, 없는 학원이거나, 꺼진 학원이면
 * 까닭을 가르지 않고 null. 링크 자체는 건드리지 않아 학원을 다시 켜면 같은 주소로 열린다.
 */
export const readPublicToken = async (token) => {
  const parts = splitPublicToken(token);
  return parts && (await isPublicAcademy(parts.academyId)) ? parts : null;
};

/** 로그인 없이 자료를 보일 수 있는 학원인가: 있고, 켜져 있고, 뿌리 학원이 아니다. */
export const isPublicAcademy = async (academyId) =>
  academyId !== ROOT_ACADEMY_ID && hasAcademyConnection(academyId) && (await isAcademyOpen(academyId));
