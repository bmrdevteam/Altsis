/**
 * @file 공용 템플릿 API(#2786). 서버는 controllers/templates.js(`/api/templates`).
 * useAPIv2가 너무 커서(큰 파일 래칫) 여기 따로 둔다. 보드 활동 화면과 학원 양식 화면이 함께 쓴다.
 */
import { useMemo } from "react";
import useDatabase from "hooks/useDatabase";
import { TAcademy } from "types/academies";
import { TUser } from "types/users";
import {
  TPackPlan,
  TPackTarget,
  TStarterAsk,
  TStarterReport,
  TTemplate,
  TTemplateDetail,
  TTemplateKind,
  TTemplatePeople,
  TTemplateScope,
} from "types/template";

export default function useTemplateAPI() {
  const database = useDatabase();

  return useMemo(() => {
    /**
     * 보이는 템플릿 목록(본문 제외, 새것부터): 우리 학교 템플릿, 내가 만든 「나만」 템플릿, 「전체」 꾸러미.
     * 소유자에게는 「전체」 꾸러미와 학원들의 「우리 학교」 꾸러미가 온다. scope로 좁힐 수 있다.
     */
    async function RTemplates(props: {
      query: { kind: TTemplateKind; scope?: TTemplateScope };
    }) {
      const { kind, scope } = props.query;
      const { templates } = await database.R({
        location: `templates?kind=${encodeURIComponent(kind)}${scope ? `&scope=${encodeURIComponent(scope)}` : ""}`,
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

    /**
     * 꾸러미 만들기(#2791): 지금 학교의 설정에서 고른 것을 한 묶음으로 저장한다.
     * formArchive·formEvaluation은 이름, forms는 관리자 양식의 _id. 평가 항목을 담으면 season이 있어야 한다.
     */
    async function CPackTemplate(props: {
      data: {
        title: string;
        scope: TTemplateScope;
        school: string;
        season?: string;
        formArchive: string[];
        formEvaluation: string[];
        forms: string[];
      };
    }) {
      const { template } = await database.C({
        location: "templates",
        data: { kind: "pack", ...props.data },
      });
      return { template: template as TTemplate };
    }

    /** 꾸러미 미리 보기: 적용하면 들어갈 것과 건너뛸 것. 아무것도 쓰지 않는다 */
    async function CPreviewPack(props: {
      params: { _id: string };
      data: TPackTarget;
    }) {
      const { plan } = await database.C({
        location: `templates/${encodeURIComponent(props.params._id)}/apply/preview`,
        data: props.data,
      });
      return { plan: plan as TPackPlan };
    }

    /**
     * 꾸러미 적용. 도중에 실패해도(500) 서버가 어디까지 들어갔는지를 함께 보내므로,
     * 그 결과가 있으면 던지지 않고 돌려준다(result.complete가 false). 결과가 없는 실패는 던진다.
     */
    async function CApplyPack(props: {
      params: { _id: string };
      data: TPackTarget;
    }) {
      try {
        const { result } = await database.C({
          location: `templates/${encodeURIComponent(props.params._id)}/apply`,
          data: props.data,
        });
        return { result: result as TPackPlan };
      } catch (err: any) {
        const partial = err?.response?.data?.result;
        if (partial && Array.isArray(partial.items))
          return { result: partial as TPackPlan };
        throw err;
      }
    }

    /** 꾸러미를 「전체」로 올리거나 「우리 학교」로 내린다(#2798, 소유자만) */
    async function UTemplateScope(props: {
      params: { _id: string };
      data: { scope: "global" | "school" };
    }) {
      const { template } = await database.U({
        location: `templates/${encodeURIComponent(props.params._id)}/scope`,
        data: props.data,
      });
      return { template: template as TTemplate };
    }

    /**
     * 학원 만들기(#2798, 소유자만). starter를 주면 첫 학교·학기를 만들고 그 「전체」 꾸러미를 적용한 결과가 함께 온다.
     * 꾸러미 적용이 실패해도 학원은 만들어지고(던지지 않는다) starter.result·stoppedAt이 알린다.
     */
    async function CAcademyWithStarter(props: {
      data: {
        academyId: string;
        academyName: string;
        adminId: string;
        adminName: string;
        email?: string;
        tel?: string;
        starter?: TStarterAsk;
      };
    }) {
      const { academy, admin, starter } = await database.C({
        location: "academies",
        data: props.data,
      });
      return {
        academy: academy as TAcademy,
        admin: admin as TUser & { auth: "admin"; password: string },
        starter: starter as TStarterReport | undefined,
      };
    }

    /** 템플릿 지우기(만든 사람, 또는 우리 학교 템플릿이면 학원 관리자. 「전체」 꾸러미는 소유자) */
    async function DTemplate(props: { params: { _id: string } }) {
      return await database.D({
        location: `templates/${encodeURIComponent(props.params._id)}`,
      });
    }

    return {
      RTemplates,
      RTemplate,
      CTemplate,
      CApplyTemplate,
      CPackTemplate,
      CPreviewPack,
      CApplyPack,
      UTemplateScope,
      CAcademyWithStarter,
      DTemplate,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- database는 그릴 때마다 새로 만들어지지만 하는 일은 같다
  }, []);
}
