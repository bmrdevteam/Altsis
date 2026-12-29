/**
 * 파일 버킷의 키가 이 학원의 그 폴더(`{academyId}/{folder}/...`)에 있는 파일인지.
 *
 * 버킷 하나를 모든 학원이 함께 쓴다. 화면이 보낸 키를 저장하거나, 저장된 키로 서명 주소를 만들 때는
 * 기록을 볼 권한과 따로 이것을 본다. 상위 경로·빈 마디·문자열이 아닌 값은 거절한다.
 * @param {unknown} academyId
 * @param {string} folder - 예: "archive", `chat/${roomId}`
 * @param {unknown} key
 * @returns {boolean}
 */
export const isAcademyFileKey = (academyId, folder, key) => {
  if (typeof key !== "string" || !academyId) return false;
  const prefix = `${academyId}/${folder}/`;
  return key.startsWith(prefix) && key.slice(prefix.length).split("/").every((part) => part !== "" && part !== "." && part !== "..");
};
