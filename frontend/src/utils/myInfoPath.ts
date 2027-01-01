/**
 * 「내 정보」가 여는 주소. 학기에 등록했으면 일정·시간표가 함께 있는 사용자 화면이고,
 * 등록한 학기가 없으면(학교가 없는 계정 포함) 그 화면에 보일 것이 없어 설정의 사용자 정보를 연다.
 */
export const myInfoPath = (userId: string, registration: { season?: string } | null | undefined): string =>
  registration ? `/search/${userId}` : "/settings";
