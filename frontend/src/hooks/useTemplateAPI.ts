/**
 * @file 공용 템플릿 API(#2786). 서버는 controllers/templates.js(`/api/templates`).
 * useAPIv2가 너무 커서(큰 파일 래칫) 여기 따로 둔다. 보드 활동 화면과 학원 양식 화면이 함께 쓴다.
 */
import { useMemo } from "react";
import useDatabase from "hooks/useDatabase";
import {
  TTemplate,
  TTemplateDetail,
  TTemplateKind,
  TTemplatePeople,
  TTemplateScope,
} from "types/template";

export default function useTemplateAPI() {
  const database = useDatabase();

  return useMemo(() => {
    /** 보이는 템플릿 목록(본문 제외, 새것부터): 우리 학교 템플릿과 내가 만든 「나만」 템플릿 */
    async function RTemplates(props: { query: { kind: TTemplateKind } }) {
      const { templates } = await database.R({
        location: `templates?kind=${encodeURIComponent(props.query.kind)}`,
      });
      return { templates: (templates || []) as TTemplate[] };
    }

    /** 템플릿 하나와 본문(미리 보기) */
    async function RTemplate<TPayload = any>(props: {
      params: { _id: string };
    }) {
      const { template } = await database.R({
        location: `templates/${encodeURIComponent(props.params._id)}`,
      });
      return { template: template as TTemplateDetail<TPayload> };
    }

    /** 양식을 템플릿으로 저장. source는 원본의 _id(보드 활동이면 활동, 아니면 관리자 양식) */
    async function CTemplate(props: {
      data: {
        kind: TTemplateKind;
        source: string;
        title?: string;
        description?: string;
        scope?: TTemplateScope;
      };
    }) {
      const { template } = await database.C({
        location: "templates",
        data: props.data,
      });
      return { template: template as TTemplate };
    }

    /**
     * 템플릿으로 새 양식 만들기.
     * 보드 활동은 board(대상 보드)를, 출력 양식은 school(대상 학교의 _id)을 넣는다.
     * people.missing이 있으면 결재자·회람 대상을 되살리지 못한 자리가 있다.
     */
    async function CApplyTemplate<TForm = any>(props: {
      params: { _id: string };
      data: {
        board?: string;
        school?: string;
        title?: string;
        openAt?: string;
        closeAt?: string;
        season?: string;
      };
    }) {
      const result = await database.C({
        location: `templates/${encodeURIComponent(props.params._id)}/apply`,
        data: props.data,
      });
      return {
        form: result?.form as TForm,
        people: result?.people as TTemplatePeople | undefined,
      };
    }

    /** 템플릿 지우기(만든 사람, 또는 우리 학교 템플릿이면 학원 관리자) */
    async function DTemplate(props: { params: { _id: string } }) {
      return await database.D({
        location: `templates/${encodeURIComponent(props.params._id)}`,
      });
    }

    return { RTemplates, RTemplate, CTemplate, CApplyTemplate, DTemplate };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- database는 그릴 때마다 새로 만들어지지만 하는 일은 같다
  }, []);
}
