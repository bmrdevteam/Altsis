import { particle } from "utils/koParticle";

/**
 * 초안을 「양식으로 저장」하다 실패한 까닭을 사람 말로. 같은 제목이 이미 있으면 서버가 409를 주는데
 * 화면에는 "Request failed with status code 409"만 떴다(#824). 까닭과 다음에 할 일을 함께 알린다.
 */
export const formSaveErrorText = (err: any, title: string): string => {
  const status = err?.response?.status;
  if (status === 409) {
    const name = `「${title}」`;
    return `같은 제목의 양식 ${name}${particle(name, "이/가")} 이미 있어 저장하지 않았습니다. 초안 제목을 바꿔 달라고 하거나(예: "제목을 ○○로 바꿔 줘"), 관리자 양식 목록에서 있는 양식을 열어 고쳐 주세요.`;
  }
  if (status === 403) return "양식을 만들 권한이 없어 저장하지 않았습니다. 관리자 양식은 학교 관리자만 만들 수 있습니다.";
  const message = String(err?.response?.data?.message || "");
  return message && !/status code/i.test(message) ? message : "양식을 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.";
};
