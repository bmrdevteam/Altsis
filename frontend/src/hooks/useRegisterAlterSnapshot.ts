import { useEffect, useRef } from "react";
import {
  TAlterPageContext,
  TAlterSkillId,
  useAlter,
} from "contexts/alterContext";
import { TAlterChatSnapshot } from "utils/alterChatSnapshot";

type Params = {
  enabled?: boolean;
  pageType: TAlterPageContext["pageType"];
  label: string;
  getChatSnapshot: (opts?: {
    dataExpand?: boolean;
  }) => TAlterChatSnapshot | null;
  suggestedSkills?: TAlterSkillId[];
  boardId?: string;
  boardName?: string;
  formId?: string;
  postId?: string;
  /** 화면의 수업 이름. Alter가 「이 수업」을 이 수업으로 고른다. */
  classTitle?: string;
  syllabusId?: string;
};

/**
 * 읽기 전용 페이지 문맥 등록 (chatSnapshot만).
 * Skill 쓰기(applyDraft 등)가 필요 없는 화면용 공통 헬퍼.
 */
const useRegisterAlterSnapshot = (params: Params) => {
  const { registerPageContext } = useAlter();
  const getChatSnapshotRef = useRef(params.getChatSnapshot);
  getChatSnapshotRef.current = params.getChatSnapshot;

  useEffect(() => {
    if (params.enabled === false) return;

    return registerPageContext({
      pageType: params.pageType,
      label: params.label,
      boardId: params.boardId,
      boardName: params.boardName,
      formId: params.formId,
      postId: params.postId,
      classTitle: params.classTitle,
      syllabusId: params.syllabusId,
      getChatSnapshot: (opts) => getChatSnapshotRef.current(opts),
      suggestedSkills: params.suggestedSkills?.length
        ? params.suggestedSkills
        : ["chat"],
    });
  }, [
    params.enabled,
    params.pageType,
    params.label,
    params.boardId,
    params.boardName,
    params.formId,
    params.postId,
    params.classTitle,
    params.syllabusId,
    params.suggestedSkills,
    registerPageContext,
  ]);
};

export default useRegisterAlterSnapshot;
