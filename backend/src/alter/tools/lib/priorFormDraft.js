/**
 * 같은 대화에서 만든 관리자 양식 초안을 채팅에서 고치기(#804).
 *
 * 양식 초안은 카드에만 있고 대화 기록 글에는 없다. 그래서 문서 화면 등에서 "방금 초안에서 '신청 프로그램'만
 * '신청 프로그램명'으로 바꿔"라고 하면 모델은 "화면에 초안이 없다"고 답했다. 서버가 저장한 앞 초안
 * (routes/alterTurnHandler → carriedFormDraft)을 바탕으로 「해당 부분만 수정」을 돌리고, 고친 곳을
 * 앞 초안 블록에 적용해 온전한 새 초안 카드로 돌려준다. 양식 편집 화면에서는 화면의 양식을 고친다(여기 안 옴).
 */


const REVISE_RE = /(고쳐|고치|바꿔|바꾸|바꾼|수정|추가|넣어|넣고|빼|삭제|지워|없애|옮겨|합쳐|나눠|이름만|연결)/;
const NEW_RE = /(새로\s*(?:만들|작성|써)|새\s*양식|하나\s*더|따로\s*(?:만들|써)|다른\s*양식|처음부터)/;
const squash = (s) => String(s || "").replace(/[\s'"「」[\]]/g, "").toLowerCase();

const priorOf = (pageContext) => {
  const prior = pageContext?.priorFormDraft;
  return prior && Array.isArray(prior.blocks) && prior.blocks.length ? prior : null;
};

/** 이번 말이 이 대화의 앞 양식 초안을 고치라는 말인가. 양식 편집 화면에서는 화면 양식을 고치므로 아니다. */
export const isPriorFormEdit = (message, pageContext) => {
  const prior = priorOf(pageContext);
  if (!prior || pageContext?.pageType === "form-editor") return false;
  const text = String(message || "");
  if (NEW_RE.test(text) || !REVISE_RE.test(text)) return false;
  const title = squash(prior.title);
  return (
    (title.length >= 4 && squash(text).includes(title.slice(0, 12))) ||
    /(방금|앞서|아까|위\s*의?|이\s*대화|이|그)\s*(?:만든\s*)?(양식|초안)|초안(에서|의|을|를)/.test(text)
  );
};

/** 턴 앞 사실: 이 대화에 고칠 양식 초안이 있다는 것과 부를 도구. */
export const priorFormNote = (message, pageContext) => {
  if (!isPriorFormEdit(message, pageContext)) return "";
  const prior = priorOf(pageContext);
  return `[이 대화의 양식 초안] 앞서 만든 관리자 양식 초안 「${String(prior.title || "제목 없음").slice(0, 60)}」(블록 ${prior.blocks.length}개)이 이 대화에 있습니다. 이번 말은 그 초안을 고치라는 말이니 use_skill form-draft를 부르세요(request에 바꿀 곳만). 앞 초안을 바탕으로 바꾼 곳만 고친 새 초안 카드가 나옵니다. 화면에 초안이 없다고 하지 마세요.`;
};

/** form-draft 스킬에 넘길 문맥: 앞 초안을 지금 양식으로 둔 「해당 부분만 수정」. 고칠 일이 아니면 null. */
export const priorFormEditContext = (pageContext, message) => {
  if (!isPriorFormEdit(message, pageContext)) return null;
  const prior = priorOf(pageContext);
  return {
    ...pageContext,
    writeMode: "refine",
    formType: prior.formType || pageContext?.formType,
    currentTitle: prior.title,
    currentBlocks: prior.blocks,
    // 열린 양식이 없으니 스킬이 고친 곳을 이 블록에 적용해 온전한 새 초안으로 돌려준다(services/formDraftApply).
    wholeDraftFromBase: true,
  };
};
