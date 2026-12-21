const pattern = {
  userId: "^[a-zA-Z0-9]{4,20}$",
  userName: "^[a-zA-Z0-9ㄱ-ㅎㅏ-ㅣ가-힣]{2,20}$",
  password: "^(?=.*[!@#$%^&*()])[a-zA-Z0-9!@#$%^&*()]{8,26}$",
  email: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$",
  tel: "^[0-9]{3}-[0-9]{4}-[0-9]{4}$",

  academyId: "^[a-zA-Z0-9]{2,20}$",
  academyName: "^[a-zA-Z0-9ㄱ-ㅎㅏ-ㅣ가-힣 ]{2,20}$",
  adminId: "^[a-zA-Z0-9]{4,20}$",
  adminName: "^[a-zA-Z0-9ㄱ-ㅎㅏ-ㅣ가-힣]{2,20}$",

  schoolId: "^[a-zA-Z0-9]{2,20}$",
  schoolName: "^[a-zA-Z0-9ㄱ-ㅎㅏ-ㅣ가-힣 ]{2,20}$",

  dateText: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$",
};

/**
 * 형식 검사. 글자만 받는다.
 * RegExp.test는 배열·객체도 글자로 바꿔 읽기 때문에(["a@b.co"] → "a@b.co") 먼저 형식을 본다.
 * 배열이 통과하면 뒤의 save()가 실패해 요청 하나로 서버가 꺼질 수 있었다(2026-12-21 점검).
 */
const validate = (type, val) => {
  if (typeof val !== "string" || !val) return false;
  if (pattern[type]) return new RegExp(pattern[type]).test(val);
  return false;
};

export { validate };
