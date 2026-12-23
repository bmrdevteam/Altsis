/**
 * 사용자 일괄 생성 엑셀 파일의 형식(화면 문구 아님): 첫 줄 머리글과 양식 예시.
 * 이미 내려받은 양식이 계속 읽히도록 화면 언어와 무관하게 같다.
 */
export const USER_SHEET = {
  userId: "ID",
  userName: "이름",
  password: "비밀번호",
  email: "이메일",
  google: "구글 로그인 이메일",
  tel: "전화번호",
  parent: "학부모",
} as const;

/** 내려받는 양식에 넣는 예시 두 줄(일반 계정, 학부모 계정). */
export const USER_SHEET_EXAMPLE = [
  {
    [USER_SHEET.userId]: "user01",
    [USER_SHEET.userName]: "홍길동",
    [USER_SHEET.password]: "asdfqwer!@#$",
    [USER_SHEET.email]: "google@email.com",
    [USER_SHEET.google]: "google@gmail.com",
    [USER_SHEET.tel]: "010-0000-1111",
    [USER_SHEET.parent]: "",
  },
  {
    [USER_SHEET.userId]: "parent01",
    [USER_SHEET.userName]: "홍부모",
    [USER_SHEET.password]: "asdfqwer!@#$",
    [USER_SHEET.email]: "parent@email.com",
    [USER_SHEET.google]: "",
    [USER_SHEET.tel]: "",
    [USER_SHEET.parent]: "Y",
  },
];
