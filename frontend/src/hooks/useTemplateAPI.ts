/**
 * @file 공용 템플릿 API(#2786). 서버는 controllers/templates.js(`/api/templates`).
 * useAPIv2가 너무 커서(큰 파일 래칫) 여기 따로 둔다. 보드 활동 화면과 학원 양식 화면이 함께 쓴다.
 */
import { useMemo } from "react";
import useDatabase from "hooks/useDatabase";
import { TAcademy } from "types/academies";
import { TSchool } from "types/schools";
import { TUser } from "types/users";
import {
  TDefaultsResult,
  TPackPlan,
  TPackTarget,
  TSchoolStarterAsk,
  TStarterAsk,
  TStarterReport,
  TTemplate,
  TTemplateCategory,
  TTemplateDetail,
  TTemplateFile,
  TTemplateKind,
  TTemplatePeople,
  TTemplateScope,
} from "types/template";

/** 저장·요청·올리기에 함께 보내는 값: 이름 검사에서 찾은 것을 보고 그대로 진행 */
type TAccept = { acceptNameCheck?: boolean };

export default function useTemplateAPI() {
  const database = useDatabase();

  return useMemo(() => {
    /**
     * 보이는 템플릿 목록(본문 제외, 새것부터): 우리 학교 템플릿, 내가 만든 「나만」 템플릿, 「전체」 템플릿.
     * 소유자에게는 「전체」와 공개 요청이 온 것, 학원들의 「우리 학교」 꾸러미가 온다.
     * kind·scope(여럿이면 그 가운데 하나)·locale(그 언어로 만든 것만, #2801)로 좁힐 수 있다.
     * 줄마다 분류·사용 횟수와 본문의 한 조각(peek, #2813)이 온다.
     */
    async function RTemplates(props: {
      query: {
        kind?: TTemplateKind | TTemplateKind[];
        scope?: TTemplateScope | TTemplateScope[];
        locale?: string;
      };
    }) {
      const { kind, scope, locale } = props.query;
      const query = new URLSearchParams();
      if (kind) query.set("kind", [kind].flat().join(","));
      if (scope) query.set("scope", [scope].flat().join(","));
      if (locale) query.set("locale", locale);
      const { templates } = await database.R({
        location: `templates?${query.toString()}`,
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

    /**
     * 양식을 템플릿으로 저장. source는 원본의 _id(보드 활동이면 활동, 아니면 관리자 양식).
     * 「우리 학교」로 저장할 때 본문에 사람 정보가 있으면 409로 멈춘다(components/template/NameCheck의 nameCheckOf로 읽는다)
     */
    async function CTemplate(props: {
      data: TAccept & {
        kind: TTemplateKind;
        source: string;
        title?: string;
        description?: string;
        /** 분류(#2813). 보드 활동일 때만 저장된다 */
        category?: TTemplateCategory;
        scope?: TTemplateScope;
        publishRequest?: boolean;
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
      data: TAccept & {
        title: string;
        scope: TTemplateScope;
        publishRequest?: boolean;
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

    /** 템플릿을 「전체」로 올리거나 「우리 학교」로 내린다(#2798·#2801, 소유자만). 올릴 때 이름 검사에 걸리면 409 */
    async function UTemplateScope(props: {
      params: { _id: string };
      data: TAccept & { scope: "global" | "school" };
    }) {
      const { template } = await database.U({
        location: `templates/${encodeURIComponent(props.params._id)}/scope`,
        data: props.data,
      });
      return { template: template as TTemplate };
    }

    /**
     * 「공개 요청」을 하거나 거둔다(#2801: 만든 사람·학원 관리자. 소유자는 거두기만).
     * 요청할 때 이름 검사에 걸리면 409
     */
    async function UTemplatePublishRequest(props: {
      params: { _id: string };
      data: TAccept & { requested: boolean };
    }) {
      const { template } = await database.U({
        location: `templates/${encodeURIComponent(props.params._id)}/publish-request`,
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

    /**
     * 학교 만들기(#2808, 학원 관리자). starter를 주면 첫 학기를 만들고 그 꾸러미(우리 학교·전체)를 적용한 결과가 함께 온다.
     * 꾸러미 적용이 실패해도 학교는 만들어지고(던지지 않는다) starter.result·stoppedAt이 알린다.
     */
    async function CSchoolWithStarter(props: {
      data: {
        schoolId: string;
        schoolName: string;
        starter?: TSchoolStarterAsk;
      };
    }) {
      const { school, starter } = await database.C({
        location: "schools",
        data: props.data,
      });
      return {
        school: school as TSchool,
        starter: starter as TStarterReport | undefined,
      };
    }

    /** 템플릿 하나를 파일로(#2804). 볼 수 있는 템플릿이면 받는다. 만든 학원·사람은 담기지 않는다 */
    async function RTemplateFile(props: { params: { _id: string } }) {
      const { file } = await database.R({
        location: `templates/${encodeURIComponent(props.params._id)}/file`,
      });
      return { file: file as TTemplateFile };
    }

    /**
     * 파일을 올려 템플릿으로 저장(#2804). file은 파일을 JSON으로 읽은 값(템플릿 파일, 보드 활동 파일, 관리자 양식 파일, 꾸러미 파일).
     * scope가 없으면 소유자는 「전체」, 그 밖은 「나만」. 같은 이름이 있으면 409(TITLE_IN_USE), 이름 검사에 걸려도 409(nameCheck)
     */
    async function CTemplateFile(props: {
      data: TAccept & { file: unknown; scope?: TTemplateScope };
    }) {
      const { template } = await database.C({
        location: "templates/file",
        data: props.data,
      });
      return { template: template as TTemplate };
    }

    /** 저장소의 기본 템플릿을 「전체」로 넣는다(#2804, 소유자만). 이미 있는 것은 건너뛴다 */
    async function CDefaultTemplates() {
      const { result } = await database.C({
        location: "templates/defaults",
        data: {},
      });
      return { result: result as TDefaultsResult };
    }

    /** 템플릿 지우기(만든 사람, 또는 우리 학교 템플릿이면 학원 관리자. 「전체」 템플릿은 소유자) */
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
      UTemplatePublishRequest,
      CAcademyWithStarter,
      CSchoolWithStarter,
      RTemplateFile,
      CTemplateFile,
      CDefaultTemplates,
      DTemplate,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- database는 그릴 때마다 새로 만들어지지만 하는 일은 같다
  }, []);
}
