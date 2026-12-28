/**
 * Alter에 보내는 「어디서 하는 일인지」. 보통은 학기 id다.
 * 등록된 학기가 없지만 서버가 열어 준 사람(school.aiRoleWithoutSeason)은 학교를 가리키는 글자를 보낸다(서버 alter/core/place.js).
 */
type School = { _id?: string; aiRoleWithoutSeason?: string } | null;

export const alterPlaceOf = ({
  school,
  season,
  registration,
}: {
  school?: School;
  season?: { _id?: string } | null;
  registration?: { season?: string } | null;
}): string => {
  if (season?._id) return season._id;
  // 등록이 있으면 학기를 읽는 중이다. 그동안 학교로 열지 않는다.
  if (registration) return "";
  return school?._id && school.aiRoleWithoutSeason ? `school-${school._id}` : "";
};
