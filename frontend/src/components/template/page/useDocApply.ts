/** 문서 템플릿을 보드에 적용한다. 스타일을 골랐으면 생긴 초안의 글을 그 스타일로 바꿔 저장한다. */
import { useCallback, useRef } from "react";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TPost } from "types/post";

const useDocApply = () => {
  const { PostAPI } = useAPIv2();
  const { CApplyTemplate } = useTemplateAPI();
  const api = useRef(PostAPI);
  api.current = PostAPI;
  return useCallback(
    async (templateId: string, board: string, content?: string): Promise<TPost | undefined> => {
      const { post } = await CApplyTemplate({ params: { _id: templateId }, data: { board } });
      if (!post || !content) return post;
      try {
        return (await api.current.UPost({ params: { _id: post._id }, data: { content } })).post;
      } catch (err) {
        // 초안은 이미 생겼다. 스타일만 입지 못한 채로 연다
        ALERT_ERROR(err);
        return post;
      }
    },
    [CApplyTemplate],
  );
};

export default useDocApply;
