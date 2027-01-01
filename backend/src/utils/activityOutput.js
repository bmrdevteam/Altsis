/**
 * 활동의 출력 양식(AltForm.output): 낸 응답을 문서 한 장으로 보일 때 쓰는 글.
 *
 * 글은 보드 문서와 같은 마크다운이고, 응답이 들어갈 자리는 표식으로 적는다.
 *   <span data-output="종류:문항 id[:표의 열 이름]">보이는 이름</span>   글 가운데의 자리
 *   <div data-output-approval="문항 id"></div>                         결재란
 * 응답을 채우는 일은 화면이 한다(frontend/src/utils/activityOutput). 서버는 글을 저장하고, 옮길 때 문항 id만 바꾼다.
 */
export const OUTPUT_MAX_LENGTH = 200000;

/** 저장할 출력 양식. 비었거나 모양이 다르면 undefined(출력 양식을 쓰지 않는다). */
export const outputOf = (value) => {
  const content = typeof value?.content === "string" ? value.content : "";
  if (!content.trim() || content.length > OUTPUT_MAX_LENGTH) return undefined;
  return { content };
};

/** 너무 길어 저장할 수 없는 글인가. 조용히 지우지 않고 저장을 막아 알린다 */
export const outputTooLong = (value) => typeof value?.content === "string" && value.content.length > OUTPUT_MAX_LENGTH;

const FIELD_MARK = /(data-output=")([a-z]+):([^":]+)/g;
const APPROVAL_MARK = /(data-output-approval=")([^"]+)/g;

/**
 * 자리가 가리키는 문항 id를 새 id로. 모르는 id는 그대로 둔다(화면이 빈칸으로 보인다).
 * @param {string} content
 * @param {Map<string, string>} newIds
 */
export const remapOutput = (content, newIds) =>
  content
    .replace(FIELD_MARK, (_all, head, kind, id) => `${head}${kind}:${newIds.get(id) || id}`)
    .replace(APPROVAL_MARK, (_all, head, id) => `${head}${newIds.get(id) || id}`);

/** 양식마다 하나씩(할 일 목록은 같은 양식의 응답이 여럿이라 줄마다 싣지 않는다). */
export const outputsByForm = (forms) =>
  Object.fromEntries(forms.filter((form) => form.output?.content).map((form) => [String(form._id), { content: form.output.content }]));
