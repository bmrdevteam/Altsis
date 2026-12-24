/**
 * 관리자 양식(시간표·강의계획서·출력)을 옮겨 만드는 한 길(#2778). 복제와 템플릿 적용이 여기로 온다.
 * 본문을 옮겨 적는 일은 변환기(services/templateConverter)가 한다.
 */
import { Form } from "../models/index.js";
import { defaultNameFor } from "./creatorLocale.js";
import { exportForTransfer, importFromTransfer } from "./templateConverter/index.js";

/**
 * 변환기가 준 값으로 양식을 만든다. 작성자는 만든 사람이고, 열람 권한·발급 설정은 기본값이다.
 * @param {string} academyId
 * @param {{ type: string, title: string, data: object[] }} values
 * @param {object} user req.user
 */
const createAdminForm = (academyId, values, user) =>
  Form(academyId).create({ type: values.type, title: values.title, data: values.data, userId: user.userId, userName: user.userName });

/** 같은 학원 안의 복제. 학교 아이디는 그대로 둔다. */
export const copyAdminForm = async (academyId, original, user) => {
  const values = importFromTransfer(original.type, exportForTransfer(original.type, original, "clone"));
  return createAdminForm(academyId, { ...values, title: await defaultNameFor(user, "formCopy", { title: original.title }) }, user);
};

/**
 * 템플릿 본문으로 새 양식을 만든다. 같은 종류에 같은 이름이 있으면 만들지 않는다(양식 만들기와 같은 규칙).
 * @param {object} input
 * @param {string} input.academyId
 * @param {object} input.user
 * @param {string} input.kind timetable | syllabus | print
 * @param {object} input.portable 템플릿 본문
 * @param {string} [input.schoolId] 받는 학교의 학교 아이디. 출력 양식의 자료 연결 경로에 넣는다
 * @param {string} [input.title]
 * @returns {Promise<{ form?: object, titleInUse?: boolean }>}
 */
export const receiveAdminForm = async ({ academyId, user, kind, portable, schoolId, title }) => {
  const values = importFromTransfer(kind, portable, { schoolId });
  const asked = typeof title === "string" ? title.trim() : "";
  const name = asked || values.title || (await defaultNameFor(user, "importedForm"));
  if (await Form(academyId).exists({ title: name, type: values.type })) return { titleInUse: true };
  return { form: await createAdminForm(academyId, { ...values, title: name }, user) };
};
