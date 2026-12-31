/**
 * 학생 이름을 가리고 모델을 부르는 자리.
 *
 * 스킬마다 이름을 바꾸게 하면 평가, 기록, 채점처럼 빠뜨리는 곳이 생긴다(연락처가 그랬다, aiPrivacy.js). 그래서 감싼 자리
 * 안에서 부른 모델은 모두 aiProvider가 이름을 가려 보내고 되돌린다. 감싸는 곳은 초안 스킬을 부르는 자리, 활동 챗봇,
 * 보드 AI 채팅이다. Alter와 나누는 대화는 감싸지 않는다: 「민준이 출석 알려 줘」처럼 성을 빼고 부른 학생을 도구로 찾아야 한다.
 */
import { AsyncLocalStorage } from "node:async_hooks";

const scope = new AsyncLocalStorage();

/** 이 학원의 학생 이름. 지난 학기 학생도 글에 나오므로 학기를 가리지 않는다. */
const loadStudentNames = async (academyId) => {
  const { Registration } = await import("../models/index.js");
  return Registration(academyId).distinct("userName", { role: "student" });
};

/**
 * fn 안에서 부르는 모델에게 이 학원 학생의 이름을 가린다. 이름은 모델을 처음 부를 때 한 번 읽는다.
 * @template T
 * @param {string} academyId
 * @param {() => Promise<T>} fn
 * @param {{ load?: (academyId: string) => Promise<string[]> }} [deps]
 * @returns {Promise<T>}
 */
export const withStudentNamesHidden = (academyId, fn, { load = loadStudentNames } = {}) => {
  let names = null;
  return scope.run(() => (names ??= load(academyId)), fn);
};

/** aiProvider가 부른다: 가릴 학생 이름. 감싸지 않은 호출이면 빈 목록. 읽지 못하면 이름을 그대로 보내지 않도록 오류를 던진다. */
export const studentNamesToHide = async () => (await scope.getStore()?.()) ?? [];
