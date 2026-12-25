/**
 * 템플릿 나누기(#2801)의 이름 검사 문턱. 학원 안팎으로 나누는 모든 길(저장·수정·파일 올리기)이 여기 한 곳을 거친다.
 * 공개 요청과 소유자의 「전체」 올리기·내리기는 없어졌다(#2818: 누구나 「전체」로 바로 저장한다).
 * @namespace APIs.TemplateAPI
 */
import { checkTemplateNames } from "../services/templateNameCheck.js";

/** 이름 검사(#2801)에서 찾은 것이 있어 멈췄을 때의 응답 글. 화면은 nameCheck를 보여 주고, 「그대로 진행」이면 acceptNameCheck와 함께 다시 보낸다. */
export const NAME_CHECK_FOUND = "TEMPLATE_NAME_CHECK_FOUND";

/**
 * 이름 검사 문턱(#2801): 학원 안팎으로 나누기 전에 본문에 든 사람 정보를 찾는다.
 * 찾은 것이 있고 「그대로 진행」(body.acceptNameCheck)을 고르지 않았으면 409로 보여 주고 true를 돌려준다(부르는 쪽은 거기서 멈춘다).
 * 「아카데미」·「전체」로 저장하기, 작성자의 수정(범위 넓히기·이름·설명·내용 바꾸기), 파일 올리기가 모두 이 한 곳을 거친다.
 * @param {{ academyId: string, title?: string, description?: string, payload: unknown }} template 사용자는 만든 학원(academyId)의 것으로 찾는다
 */
export const stoppedByNameCheck = async (req, res, template) => {
  if (req.body?.acceptNameCheck === true) return false;
  const nameCheck = await checkTemplateNames(template);
  if (nameCheck.findings.length === 0) return false;
  res.status(409).send({ message: NAME_CHECK_FOUND, nameCheck });
  return true;
};
