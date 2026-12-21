/**
 * @file uesAPIv2 hook
 *
 *
 * @author <jessie129j@gmail.com>
 *
 */

import useDatabase from "hooks/useDatabase";

import { archiveBulkLockHeldMessage, MESSAGE } from "./_message";
import {
  TAcademy,
  TAcademyPlans,
  TAcademyPlanPrice,
  TAcademyPlanUsage,
  TAcademyEmailSmtp,
  TEmailNotifyTypes,
  TPlatformAiAvailability,
  TPlatformSettings,
  TSettingSource,
} from "types/academies";
import {
  TAlterCustomSkill,
  TAlterCustomSkillInput,
  TAlterCustomSkillVisibility,
} from "types/alterSkills";
import { TAlterAccessToken } from "types/alterAccessTokens";
import {
  TGoogleCalendarConnection,
  TGoogleDriveConnection,
  TGoogleDriveFile,
  TGoogleDrivePicker,
} from "types/alterConnections";
import { TAlterMcpServer } from "types/alterMcpServers";
import { TAlterAuditView } from "types/alterAudits";
import { TAlterMemory, TAlterMemoryKind } from "types/alterMemories";
import { TAlterSchedule, TAlterScheduleInput, TAlterScheduleLimits } from "types/alterSchedules";
import { TUser } from "types/users";
import { CustomThemeColors } from "utils/themeGenerator";
import { CustomTheme } from "utils/themeLibrary";
import _ from "lodash";
import { TCurrentUser } from "types/auth";
import {
  TSchool,
  TSchoolFormArchive,
  TDeletedSchoolFormArchive,
  TAcademyFeatures,
  TSchoolAiConfig,
  TSchoolAiSkillConfig,
  TAiLibraryItem,
  TAlterSkillId,
} from "types/schools";
import { TGoalDisplay, TGoalsMe } from "types/goals";
import {
  TDashboard,
  TDashboardPeriod,
  TDashboardScope,
} from "types/dashboard";
import {
  TFormEvaluation,
  TSeason,
  TSeasonWithRegistrations,
} from "types/seasons";
import { TRegistration } from "types/registrations";
import { TSyllabus } from "types/syllabuses";
import { TEnrollment } from "types/enrollments";
import { TNotification, TNotificationSettings } from "types/notification";
import { TChatRoom, TChatMessage, TChatUser, TChatRoomSettings, TChatFile, TChatRoomNotice } from "types/chat";
import { TBoard, TBoardFavorite, TBoardMembers, TBoardNotificationEvents, TMemberUser } from "types/board";
import { TPost, TPostAttachment, TPostUpdateData } from "types/post";

import {
  TSurvey,
  TSurveyResponse,
  TSurveyStats,
  TSurveyFileInfo,
  TSurveyExportData,
  TSurveyAnswer,
} from "types/survey";
import { TAltForm, TAltFormFavorite, TAltFormField, TAltFormSettings } from "types/altForm";
import {
  TAltSheet,
  TAltSheetRow,
  TAltSheetRowSaveData,
  TApprovalListPage,
} from "types/altSheet";
import { TAIChatSession, TAIChatMessage, TFormAiChatSummary } from "types/aiChat";

function QUERY_BUILDER(params?: object) {
  let query = "";
  if (params) {
    query = "?";
    for (const [key, value] of Object.entries(params)) {
      query = query.concat(`${key}=${encodeURIComponent(value)}&`);
    }
  }
  return query;
}

export type TThemeSettingsResponse = {
  selectedTheme: string;
  /** 고른 적 없으면 undefined */
  designStyle: string | undefined;
  /** 지금 쓰는 사용자 정의 테마의 색 */
  colors: CustomThemeColors | undefined;
  /** 예전 서버는 보내지 않는다 */
  customThemes: CustomTheme[] | undefined;
  activeCustomThemeId: string | undefined;
};

const toThemeSettingsResponse = (res: any): TThemeSettingsResponse => ({
  selectedTheme: res?.selectedTheme,
  designStyle: res?.designStyle,
  colors: res?.colors,
  customThemes: Array.isArray(res?.customThemes) ? res.customThemes : undefined,
  activeCustomThemeId:
    typeof res?.activeCustomThemeId === "string"
      ? res.activeCustomThemeId
      : undefined,
});

export const ALERT_ERROR = (err: any) => {
  if (err?.response?.data?.message === "ARCHIVE_BULK_LOCK_HELD") {
    alert(archiveBulkLockHeldMessage(err.response.data.holderName));
    return;
  }
  let message = "";
  if (err.response?.data?.message) {
    message += MESSAGE.get(err.response.data.message) ?? "";
    if (message === "") {
      message += MESSAGE.get("UNKNOWN");
      message += `\n\nstatus: ${err.response.status}`;
      message += `\nmessage: ${err.response.data.message}`;
    }
  } else {
    message += MESSAGE.get("UNKNOWN");
  }
  alert(message);
};

export default function useAPIv2() {
  const database = useDatabase();

  /**
   * API FUNCTIONS
   */

  /**
   * ##########################################################################
   * Academy API
   * ##########################################################################
   */

  /**
   * CAcademy API
   * @description 아카데미 생성 API
   * @version 2.0.0
   * @auth owner
   */
  async function CAcademy(props: {
    data: {
      academyId: string;
      academyName: string;
      adminId: string;
      adminName: string;
      email?: string;
      tel?: string;
    };
  }) {
    const { academy, admin } = await database.C({
      location: `academies`,
      data: props.data,
    });
    return {
      academy: academy as TAcademy,
      admin: admin as TUser & {
        auth: "admin";
        password: string;
      },
    };
  }

  /**
   * RAcademy API
   * @description 아카데미 조회 API
   * @version 2.0.0
   * @auth owner|guest
   */
  async function RAcademy(props: {
    query: {
      academyId: string;
    };
  }) {
    const { academy } = await database.R({
      location: `academies` + QUERY_BUILDER(props.query),
    });
    return {
      academy: academy as TAcademy,
    };
  }

  /**
   * RAcademies API
   * @description 아카데미 목록 조회 API
   * @version 2.0.0
   * @auth owner
   */

  async function RAcademies() {
    const { academies } = await database.R({
      location: `academies`,
    });
    return {
      academies: academies as TAcademy[],
    };
  }

  /**
   * UAcademyEmail API
   * @description 아카데미 이메일 변경 API
   * @version 2.0.0
   * @auth owner
   */

  async function UAcademyEmail(props: {
    params: {
      academyId: string;
    };
    data: {
      email?: string;
    };
  }) {
    const { academy } = await database.U({
      location: `academies/${props.params.academyId}/email`,
      data: props.data,
    });
    return {
      academy: academy as TAcademy,
    };
  }

  /**
   * UAcademyTel API
   * @description 아카데미 전화번호 변경 API
   * @version 2.0.0
   * @auth owner
   */
  async function UAcademyTel(props: {
    params: {
      academyId: string;
    };
    data: {
      tel?: string;
    };
  }) {
    const { academy } = await database.U({
      location: `academies/${props.params.academyId}/tel`,
      data: props.data,
    });
    return {
      academy: academy as TAcademy,
    };
  }

  /**
   * UActivateAcademy API
   * @description 아카데미 활성화 API
   * @version 2.0.0
   * @auth owner
   */
  async function UActivateAcademy(props: {
    params: {
      academyId: string;
    };
  }) {
    const { academy } = await database.U({
      location: `academies/${props.params.academyId}/activate`,
      data: {},
    });
    return {
      academy: academy as TAcademy,
    };
  }

  /**
   * UInactivateAcademy API
   * @description아카데미 비활성화 API
   * @version 2.0.0
   * @auth owner
   */
  async function UInactivateAcademy(props: {
    params: {
      academyId: string;
    };
  }) {
    const { academy } = await database.U({
      location: `academies/${props.params.academyId}/inactivate`,
      data: {},
    });
    return {
      academy: academy as TAcademy,
    };
  }

  /**
   * CAcademyBackup API
   * @description 아카데미 백업 생성 API
   * @version 2.0.0
   * @auth owner
   */
  async function CAcademyBackup(props: {
    params: { academyId: string };
    data: { models: { title: string }[] };
  }) {
    const { logs } = await database.C({
      location: `academies/${props.params.academyId}/backup`,
      data: props.data,
    });
    return { logs: logs as string[] };
  }

  /**
   * URestoreAcademy API
   * @description 아카데미 복구 API
   * @version 2.0.0
   * @auth owner
   */
  async function URestoreAcademy(props: {
    params: { academyId: string };
    data: { model: string; documents: any[] };
  }) {
    return await database.U({
      location: `academies/${props.params.academyId}/restore`,
      data: props.data,
    });
  }

  /**
   * RAcademyBackupList API
   * @description 아카데미 백업 목록 조회 API
   * @version 2.0.0
   * @auth owner
   */
  async function RAcademyBackupList(props: {
    params: {
      academyId: string;
    };
  }) {
    const { backupList } = await database.R({
      location: `academies/${props.params.academyId}/backup`,
    });
    return {
      backupList: _.sortBy(backupList, "title").reverse() as {
        title: string;
        key: string;
      }[],
    };
  }

  /**
   * RAcademyBackup API
   * @description 아카데미 백업 조회 API
   * @version 2.0.0
   * @auth owner
   */
  async function RAcademyBackup(props: {
    params: {
      academyId: string;
    };
    query: {
      title: string;
    };
  }) {
    const { backup } = await database.R({
      location:
        `academies/${props.params.academyId}/backup` +
        QUERY_BUILDER(props.query),
    });
    return {
      backup: backup as {
        title: string;
        key: string;
        size: number;
        lastModified: string;
      }[],
    };
  }

  /**
   * DAcademyBackup API
   * @description 아카데미 백업 삭제 API
   * @version 2.0.0
   * @auth owner
   */
  async function DAcademyBackup(props: {
    params: {
      academyId: string;
    };
    query: {
      title: string;
    };
  }) {
    return await database.D({
      location:
        `academies/${props.params.academyId}/backup` +
        QUERY_BUILDER(props.query),
    });
  }

  /**
   * RAcademyDocuments API
   * @description 아카데미 데이터 목록 조회 API
   * @version 2.0.0
   * @auth owner
   */
  async function RAcademyDocuments(props: {
    params: {
      academyId: string;
      docType: "schools" | "registrations" | "seasons";
    };
    query?: object;
  }) {
    const { documents } = await database.R({
      location:
        `academies/${props.params.academyId}/${props.params.docType}` +
        (props.query ? QUERY_BUILDER(props.query) : ""),
    });
    return {
      documents,
    };
  }

  /**
   * RAcademyDocument API
   * @description 아카데미 데이터 조회 API
   * @version 2.0.0
   * @auth owner
   */
  async function RAcademyDocument(props: {
    params: {
      academyId: string;
      docType: "schools" | "registrations" | "seasons";
      docId: string;
    };
  }) {
    const { document } = await database.R({
      location: `academies/${props.params.academyId}/${props.params.docType}/${props.params.docId}`,
    });
    return {
      document,
    };
  }

  /**
   * DAcademy API
   * @description 아카데미 삭제 API
   * @version 2.0.0
   * @auth owner
   */
  async function DAcademy(props: {
    params: {
      academyId: string;
    };
  }) {
    await database.D({
      location: `academies/${props.params.academyId}`,
    });
    return {};
  }

  /**
   * UAcademyChatEnabled API
   * @description 아카데미 채팅 기능 활성화/비활성화 API
   * @version 1.0.0
   * @auth owner
   */
  async function UAcademyChatEnabled(props: {
    params: {
      academyId: string;
    };
    data: {
      chatEnabled: boolean;
    };
  }) {
    const { academy } = await database.U({
      location: `academies/${props.params.academyId}/chat`,
      data: props.data,
    });
    return { academy: academy as TAcademy };
  }

  /**
   * UAcademyBoardEnabled API
   * @description 아카데미 보드 기능 활성화/비활성화 API
   * @version 1.0.0
   * @auth owner
   */
  async function UAcademyBoardEnabled(props: {
    params: {
      academyId: string;
    };
    data: {
      boardEnabled: boolean;
    };
  }) {
    const { academy } = await database.U({
      location: `academies/${props.params.academyId}/board`,
      data: props.data,
    });
    return { academy: academy as TAcademy };
  }

  /**
   * UAcademySitePublishEnabled API
   * @description 아카데미 공개 웹사이트 기능 허용/비허용 API
   * @version 1.0.0
   * @auth owner
   */
  async function UAcademySitePublishEnabled(props: {
    params: {
      academyId: string;
    };
    data: {
      sitePublishEnabled: boolean;
    };
  }) {
    const { academy } = await database.U({
      location: `academies/${props.params.academyId}/site-publish-enabled`,
      data: props.data,
    });
    return { academy: academy as TAcademy };
  }

  /**
   * UAcademyEmailNotifyEnabled API
   * @description 아카데미 이메일 알림 허용/비허용
   * @auth owner
   */
  async function UAcademyEmailNotifyEnabled(props: {
    params: {
      academyId: string;
    };
    data: {
      emailNotifyEnabled: boolean;
    };
  }) {
    const { academy } = await database.U({
      location: `academies/${props.params.academyId}/email-notify`,
      data: props.data,
    });
    return { academy: academy as TAcademy };
  }

  /**
   * RAcademyEmailSmtp API
   * @description 아카데미 SMTP·메일 유형 조회 (비밀번호 없음)
   * @auth owner | admin
   */
  async function RAcademyEmailSmtp(props: {
    params: {
      academyId: string;
    };
  }) {
    return (await database.R({
      location: `academies/${props.params.academyId}/email-smtp`,
    })) as TAcademyEmailSmtp;
  }

  /**
   * UAcademyEmailSmtpSource API
   * @description 메일 발송 서버 선택 (소유자 기본 메일 / 자체 SMTP)
   * @auth owner | admin
   */
  async function UAcademyEmailSmtpSource(props: {
    params: { academyId: string };
    data: { source: TSettingSource };
  }) {
    return (await database.U({
      location: `academies/${props.params.academyId}/email-smtp/source`,
      data: props.data,
    })) as TAcademyEmailSmtp;
  }

  /**
   * UAcademyEmailSmtp API
   * @description 아카데미 SMTP 저장/삭제
   * @auth owner | admin
   */
  async function UAcademyEmailSmtp(props: {
    params: {
      academyId: string;
    };
    data: {
      host?: string;
      port?: number;
      secure?: boolean;
      user?: string;
      pass?: string;
      from?: string;
      clear?: boolean;
    };
  }) {
    return (await database.U({
      location: `academies/${props.params.academyId}/email-smtp`,
      data: props.data,
    })) as TAcademyEmailSmtp;
  }

  /**
   * UAcademyEmailNotifyTypes API
   * @description 메일로 보낼 알림 유형 화이트리스트
   * @auth owner | admin
   */
  async function UAcademyEmailNotifyTypes(props: {
    params: {
      academyId: string;
    };
    data: {
      emailNotifyTypes: TEmailNotifyTypes;
    };
  }) {
    const { emailNotifyTypes } = await database.U({
      location: `academies/${props.params.academyId}/email-notify-types`,
      data: props.data,
    });
    return { emailNotifyTypes: emailNotifyTypes as TEmailNotifyTypes };
  }

  /**
   * CAcademyEmailSmtpTest API
   * @description SMTP 테스트 메일 (호출자 주소)
   * @auth owner | admin
   */
  async function CAcademyEmailSmtpTest(props: {
    params: {
      academyId: string;
    };
  }) {
    return await database.C({
      location: `academies/${props.params.academyId}/email-smtp/test`,
      data: {},
    });
  }

  /**
   * UAcademyAiEnabled API
   * @description 아카데미 AI 기능 활성화/비활성화 API
   * @version 1.0.0
   * @auth owner
   */
  async function UAcademyAiEnabled(props: {
    params: {
      academyId: string;
    };
    data: {
      aiEnabled?: boolean;
      alterSchedulesEnabled?: boolean;
      alterEventTriggersEnabled?: boolean;
      webSearchEnabled?: boolean;
      imageGenEnabled?: boolean;
      alterMcpEnabled?: boolean;
      alterStudentModeEnabled?: boolean;
      alterDmEnabled?: boolean;
      alterGoogleCalendarEnabled?: boolean;
      alterExternalMcpEnabled?: boolean;
      alterGoogleDriveEnabled?: boolean;
    };
  }) {
    const { academy } = await database.U({
      location: `academies/${props.params.academyId}/ai`,
      data: props.data,
    });
    return { academy: academy as TAcademy };
  }

  /**
   * UAcademyAiApiKey API
   * @description 아카데미 AI API 키 설정·삭제 API (`clear: true`면 저장된 키 제거)
   * @version 1.0.0
   * @auth owner|admin
   */
  async function UAcademyAiApiKey(props: {
    params: {
      academyId: string;
    };
    data: {
      apiKey?: string;
      clear?: boolean;
      aiModel?: string;
      aiProvider?: string;
    };
  }) {
    const { success, apiKeyHint, aiModel, aiProvider, models, modelAdjusted } =
      await database.U({
        location: `academies/${props.params.academyId}/ai/apikey`,
        data: props.data,
      });
    return {
      success: success as boolean,
      apiKeyHint: apiKeyHint as string | undefined,
      aiModel: aiModel as string | undefined,
      aiProvider: aiProvider as string | undefined,
      models: (models || []) as { name: string; displayName: string }[],
      modelAdjusted: !!modelAdjusted,
    };
  }

  /**
   * RAcademyAiApiKey API
   * @description 아카데미 AI API 키 존재 여부 확인 API
   * @version 1.0.0
   * @auth owner|admin
   */
  async function RAcademyAiApiKey(props: {
    params: {
      academyId: string;
    };
  }) {
    const {
      aiKeySource,
      platformAi,
      hasApiKey,
      apiKeyHint,
      aiModel,
      aiProvider,
      models,
      modelAdjusted,
    } = await database.R({
      location: `academies/${props.params.academyId}/ai/apikey`,
    });
    return {
      aiKeySource: (aiKeySource || "academy") as TSettingSource,
      platformAi: (platformAi || {
        available: false,
        provider: null,
        model: null,
      }) as TPlatformAiAvailability,
      hasApiKey: hasApiKey as boolean,
      apiKeyHint: apiKeyHint as string | null,
      aiModel: aiModel as string,
      aiProvider: aiProvider as string,
      models: (models || []) as { name: string; displayName: string }[],
      modelAdjusted: !!modelAdjusted,
    };
  }

  /**
   * UAcademyAiKeySource API
   * @description AI 키 선택 (소유자 기본 모델 / 자체 API 키)
   * @auth owner|admin
   */
  async function UAcademyAiKeySource(props: {
    params: { academyId: string };
    data: { source: TSettingSource };
  }) {
    const { aiKeySource, platformAi } = await database.U({
      location: `academies/${props.params.academyId}/ai/source`,
      data: props.data,
    });
    return {
      aiKeySource: aiKeySource as TSettingSource,
      platformAi: platformAi as TPlatformAiAvailability,
    };
  }

  /**
   * UAcademyAiModel API
   * @description 아카데미 AI 모델 설정 API
   * @version 1.0.0
   * @auth owner|admin
   */
  async function UAcademyAiModel(props: {
    params: {
      academyId: string;
    };
    data: {
      aiModel: string;
    };
  }) {
    const { success } = await database.U({
      location: `academies/${props.params.academyId}/ai/model`,
      data: props.data,
    });
    return { success: success as boolean };
  }

  /**
   * UAcademyAiUsageLimits API
   * @description 아카데미 사용자별 일일 Alt 한도 설정 (1 Alt = 10,000 토큰)
   * @auth owner|admin|manager
   */
  async function UAcademyAiUsageLimits(props: {
    params: {
      academyId: string;
    };
    data: {
      enabled: boolean;
      dailyUserAlts: number;
    };
  }) {
    const { academy } = await database.U({
      location: `academies/${props.params.academyId}/ai/usage-limits`,
      data: props.data,
    });
    return { academy: academy as TAcademy };
  }

  /**
   * RAcademyPlans API
   * @auth owner|admin
   */
  async function RAcademyPlans(props: { params: { academyId: string } }) {
    const result = await database.R({
      location: `academies/${props.params.academyId}/plans`,
    });
    return {
      plans: result.plans as TAcademyPlans,
      usage: result.usage as TAcademyPlanUsage,
      price: result.price as TAcademyPlanPrice,
      suggested: result.suggested as {
        seasonSeatLimit: number;
        storageLimitBytes: number;
        tokenLimit: number;
      },
      academy: result.academy as TAcademy,
    };
  }

  /**
   * UAcademyPlans API
   * @auth owner
   */
  async function UAcademyPlans(props: {
    params: { academyId: string };
    data: {
      alt?: {
        enabled?: boolean;
        seasonSeatLimit?: number | null;
        unitPrice?: number;
      };
      shift?: {
        enabled?: boolean;
        storageLimitBytes?: number | null;
        unitPrice?: number;
      };
      ctrl?: {
        enabled?: boolean;
        tokenLimit?: number | null;
        unitPrice?: number;
        resetUsage?: boolean;
      };
    };
  }) {
    const { academy, plans, price } = await database.U({
      location: `academies/${props.params.academyId}/plans`,
      data: props.data,
    });
    return {
      academy: academy as TAcademy,
      plans: plans as TAcademyPlans,
      price: price as TAcademyPlanPrice,
    };
  }

  /**
   * ##########################################################################
   * User API
   * ##########################################################################
   */

  /**
   * LoginLocal API
   * @description 로컬 로그인 API
   * @version 2.0.0
   * @auth guest
   */
  async function LoginLocal(props: {
    data: {
      academyId: string;
      userId: string;
      password: string;
    };
  }) {
    return await database.C({
      location: "users/login/local",
      data: props.data,
    });
  }

  /**
   * CPasswordReset API
   * @description 비밀번호 재설정 메일 요청. 계정이 있든 없든 같은 응답이 온다
   * @auth guest
   */
  async function CPasswordReset(props: {
    data: { academyId: string; userId: string };
  }) {
    return await database.C({
      location: "users/password-reset",
      data: props.data,
    });
  }

  /**
   * UPasswordReset API
   * @description 재설정 링크의 토큰으로 새 비밀번호 저장
   * @auth guest
   */
  async function UPasswordReset(props: {
    data: { academyId: string; token: string; password: string };
  }) {
    return await database.U({
      location: "users/password-reset",
      data: props.data,
    });
  }

  /**
   * LoginGoogle API
   * @description 구글 로그인 API
   * @version 2.0.0
   * @auth guest
   */
  async function LoginGoogle(props: {
    data: {
      academyId: string;
      credential: string;
    };
  }) {
    return await database.C({
      location: "users/login/google",
      data: props.data,
    });
  }

  /**
   * Logout API
   * @description 로그아웃 API
   * @version 2.0.0
   * @auth user
   */
  async function Logout() {
    return await database.R({
      location: "users/logout",
    });
  }

  /**
   * CGoogleAuth API
   * @description 구글 로그인 활성화 API
   * @version 2.0.0
   * @auth admin
   */
  async function CGoogleAuth(props: {
    params: {
      uid: string;
    };
    data: {
      email: string;
    };
  }) {
    const { snsId } = await database.U({
      location: `users/${props.params.uid}/google`,
      data: props.data,
    });

    return { snsId: snsId as { google?: string } };
  }

  /**
   * DGoogleAuth API
   * @description 구글 로그인 비활성화 API
   * @version 2.0.0
   * @auth admin
   */
  async function DGoogleAuth(props: {
    params: {
      uid: string;
    };
  }) {
    const { snsId } = await database.D({
      location: `users/${props.params.uid}/google`,
    });

    return { snsId: snsId as { google?: string } };
  }

  /**
   * UUserAuth API
   * @description 등급 변경 API
   * @version 2.0.0
   * @auth admin|owner
   */
  async function UUserAuth(props: {
    params: {
      uid: string;
    };
    data: {
      auth: "admin" | "manager" | "member";
    };
  }) {
    const { auth } = await database.U({
      location: `users/${props.params.uid}/auth`,
      data: props.data,
    });

    return { auth: auth as "admin" | "member" | "manager" };
  }

  /**
   * UUsersActive API
   * @description 사용자 계정 활성화·비활성화 (여러 명). 소유자·본인 계정은 skipped로 돌아온다.
   * @version 1.0.0
   * @auth owner|admin
   */
  async function UUsersActive(props: {
    data: {
      userIds: string[];
      isActive: boolean;
      /** owner만 */
      academyId?: string;
    };
  }) {
    const { updated, skipped } = await database.U({
      location: `users/active`,
      data: props.data,
    });
    return {
      updated: (updated || []) as string[],
      skipped: (skipped || []) as {
        _id: string;
        reason: "OWNER" | "SELF" | "NOT_FOUND";
      }[],
    };
  }

  /**
   * UUserEmail API
   * @description 이메일 변경 API
   * @version 2.0.0
   * @auth admin|user
   */
  async function UUserEmail(props: {
    params: {
      uid: string;
    };
    data: {
      email?: string;
    };
  }) {
    const { email } = await database.U({
      location: `users/${props.params.uid}/email`,
      data: props.data,
    });

    return { email: email as string | undefined };
  }

  /**
   * UUserTel API
   * @description 전화번호 변경 API
   * @version 2.0.0
   * @auth admin|user
   */
  async function UUserTel(props: {
    params: {
      uid: string;
    };
    data: {
      tel?: string;
    };
  }) {
    const { tel } = await database.U({
      location: `users/${props.params.uid}/tel`,
      data: props.data,
    });

    return { tel: tel as string | undefined };
  }

  /**
   * UUserName API
   * @description 이름 변경 API
   * @version 2.0.0
   * @auth admin|user
   */
  async function UUserName(props: {
    params: {
      uid: string;
    };
    data: {
      userName: string;
    };
  }) {
    const { userName } = await database.U({
      location: `users/${props.params.uid}/userName`,
      data: props.data,
    });

    return { userName: userName as string };
  }

  /**
   * UUserProfile API
   * @description 프로필 사진 변경 API
   * @version 2.0.0
   * @auth user
   */
  async function UUserProfile(props: { data: FormData }) {
    const { profile } = await database.U({
      location: `users/profile`,
      data: props.data,
    });

    return { profile: profile as string | undefined };
  }

  /**
   * UUserPassword API
   * @description 비밀번호 변경 API
   * @version 2.0.0
   * @auth admin|user
   */
  async function UUserPassword(props: {
    params: {
      uid: string;
    };
    /** currentPassword: 본인 계정이면 필요 */
    data: { password: string; currentPassword?: string };
  }) {
    return await database.U({
      location: `users/${props.params.uid}/password`,
      data: props.data,
    });
  }

  /**
   * CUserSchool API
   * @description 소속 학교 추가 API
   * @version 2.0.0
   * @auth admin
   */
  async function CUserSchool(props: {
    params: {
      uid: string;
    };
    data: {
      sid: string;
      schoolAuth?: "manager" | "member";
    };
  }) {
    const { schools } = await database.C({
      location: `users/${props.params.uid}/schools`,
      data: props.data,
    });
    return {
      schools: schools as {
        school: string;
        schoolId: string;
        schoolName: string;
        schoolAuth?: "manager" | "member";
      }[],
    };
  }

  /**
   * UUserSchool API
   * @description 소속 학교 관리 여부 수정
   * @version 2.0.0
   * @auth admin
   */
  async function UUserSchool(props: {
    params: {
      uid: string;
    };
    data: {
      sid: string;
      schoolAuth: "manager" | "member";
    };
  }) {
    const { schools } = await database.U({
      location: `users/${props.params.uid}/schools`,
      data: props.data,
    });
    return {
      schools: schools as {
        school: string;
        schoolId: string;
        schoolName: string;
        schoolAuth?: "manager" | "member";
      }[],
    };
  }

  /**
   * DUserSchool API
   * @description 소속 학교 삭제 API
   * @version 2.0.0
   * @auth admin
   */
  async function DUserSchool(props: {
    params: {
      uid: string;
    };
    query: {
      sid: string;
    };
  }) {
    const { schools } = await database.D({
      location:
        `users/${props.params.uid}/schools` + QUERY_BUILDER(props.query),
    });
    return {
      schools: schools as {
        school: string;
        schoolId: string;
        schoolName: string;
        schoolAuth?: "manager" | "member";
      }[],
    };
  }

  /**
   * CUser API
   * @description 사용자 생성 API
   * @version 2.0.0
   * @auth admin|owner
   */
  async function CUser(props: {
    data: {
      schools: { school: string; schoolAuth?: "manager" | "member" }[];
      auth: "admin" | "member" | "manager";
      userId: string;
      userName: string;
      password: string;
      tel?: string;
      email?: string;
      snsId?: {
        google?: string;
      };
      academyId?: string;
      /** 학부모 전용 계정으로 만든다(등급이 멤버일 때만) */
      isParent?: boolean;
    };
  }) {
    const { user } = await database.C({
      location: `users`,
      data: props.data,
    });
    return {
      user,
    };
  }

  /**
   * RUsers API
   * @description 사용자 목록 조회 API
   * @version 2.0.0
   * @auth 전체 목록은 owner|admin, 학교 목록(sid)은 그 학교 소속. 사람마다 받는 항목은 backend utils/userVisibility.js
   */
  async function RUsers(props: {
    query?: {
      sid?: string; // school objectId
      academyId?: string; // if user is owner
    };
  }) {
    const { users } = await database.R({
      location: `users` + QUERY_BUILDER(props.query),
    });
    return {
      users: _.orderBy(users, ["userName", "userId"], ["asc", "asc"]),
    };
  }

  /**
   * RUser API
   * @description 사용자 조회 API
   * @version 2.0.0
   * @auth RUsers와 같은 규칙. 볼 수 없는 사람은 404
   */
  async function RUser(props: {
    params: {
      _id: string; // user objectId
    };
    query?: {
      academyId?: string; // required for owner
    };
  }) {
    const { user } = await database.R({
      location: `users/${props.params._id}` + QUERY_BUILDER(props.query),
    });
    return {
      user,
    };
  }

  /**
   * DUser API
   * @description 사용자 삭제 API
   * @version 2.0.0
   * @auth admin
   */
  async function DUser(props: {
    params: {
      _id: string; // user objectId
    };
  }) {
    return await database.D({
      location: `users/${props.params._id}`,
    });
  }

  /**
   * RMySelf API
   * @description 본인 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RMySelf() {
    const { user, registrations } = await database.R({
      location: `users/current`,
    });

    user.registrations = _.orderBy(
      registrations,
      [(reg) => reg?.period?.end ?? ""],
      ["desc"]
    );

    return { user: user as TCurrentUser };
  }

  /**
   * RUserProfile API
   * @description 사용자 프로필사진 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RUserProfile(props: { params: { _id: string } }) {
    const { profile } = await database.R({
      location: `users/${props.params._id}/profile`,
    });
    return { profile: profile as string | undefined };
  }

  /**
   * ##########################################################################
   * School API
   * ##########################################################################
   */

  /**
   * CSchool API
   * @description 학교 생성 API
   * @version 2.0.0
   * @auth admin
   */
  async function CSchool(props: {
    data: {
      schoolId: string;
      schoolName: string;
    };
  }) {
    const { school } = await database.C({
      location: "schools",
      data: props.data,
    });
    return {
      school: school as {
        _id: string;
        schoolId: string;
        schoolName: string;
      },
    };
  }

  /**
   * RSchools API
   * @description 학교 목록 조회 API
   * @version 2.0.0
   * @auth user|owner
   */
  async function RSchools(props?: {
    query?: {
      academyId?: string; // required for owner
    };
  }) {
    const { schools } = await database.R({
      location: "schools" + QUERY_BUILDER(props?.query),
    });
    return {
      schools: schools as TSchool[],
    };
  }

  /**
   * RSchool API
   * @description 학교 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RSchool(props: {
    params: {
      _id: string;
    };
  }) {
    const { school, academyFeatures } = await database.R({
      location: `schools/${props.params._id}`,
    });
    return {
      school: school as TSchool,
      academyFeatures: academyFeatures as TAcademyFeatures | undefined,
    };
  }

  /**
   * RSchoolDashboard API
   * @description 학교 대시보드 통계 조회 API
   * @version 2.1.0
   * @auth admin|manager
   */
  async function RSchoolDashboard(props: {
    params: {
      _id: string;
    };
    query?: {
      period?: TDashboardPeriod;
      scope?: TDashboardScope;
    };
  }) {
    const { dashboard } = await database.R({
      location:
        `schools/${props.params._id}/dashboard` +
        QUERY_BUILDER(props.query),
    });
    return {
      dashboard: dashboard as TDashboard,
    };
  }

  /**
   * USchoolFormArchive API
   * @description 학교 기록 양식 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USchoolFormArchive(props: {
    params: {
      _id: string;
    };
    data: {
      formArchive: TSchoolFormArchive;
    };
  }) {
    const { formArchive } = await database.U({
      location: `schools/${props.params._id}/formArchive`,
      data: props.data,
    });
    return {
      formArchive: formArchive as TSchoolFormArchive,
    };
  }

  /**
   * USchoolFormArchive API
   * @description 학교 링크 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USchoolLinks(props: {
    params: {
      _id: string;
    };
    data: {
      links: { title: string; url: string }[];
    };
  }) {
    const { links } = await database.U({
      location: `schools/${props.params._id}/links`,
      data: props.data,
    });
    return {
      links: links as { title: string; url: string }[],
    };
  }

  /**
   * USchoolGoalDisplay API
   * @description 학교 목표 표시 블록 on/off 수정
   * @auth admin|manager
   */
  async function USchoolGoalDisplay(props: {
    params: { _id: string };
    data: { goalDisplay: TGoalDisplay };
  }) {
    const { goalDisplay } = await database.U({
      location: `schools/${props.params._id}/goalDisplay`,
      data: props.data,
    });
    return { goalDisplay: goalDisplay as TGoalDisplay };
  }

  /**
   * RGoalMe API
   * @description 본인 목표 표시 설정 + 기록 건수
   */
  async function RGoalMe(props: {
    query: { school: string; season?: string };
  }) {
    const data = await database.R({
      location: "goals/me" + QUERY_BUILDER(props.query),
    });
    return data as TGoalsMe;
  }

  async function USchoolBoardCreationPermission(props: {
    params: { _id: string };
    data: {
      boardCreationPermission: { teacher: boolean; student: boolean };
    };
  }) {
    const { boardCreationPermission } = await database.U({
      location: `schools/${props.params._id}/boardCreationPermission`,
      data: props.data,
    });
    return {
      boardCreationPermission: boardCreationPermission as {
        teacher: boolean;
        student: boolean;
      },
    };
  }

  async function USchoolBoardNotificationEvents(props: {
    params: { _id: string };
    data: {
      boardNotificationEvents: TBoardNotificationEvents;
    };
  }) {
    const { boardNotificationEvents } = await database.U({
      location: `schools/${props.params._id}/boardNotificationEvents`,
      data: props.data,
    });
    return {
      boardNotificationEvents: boardNotificationEvents as TBoardNotificationEvents,
    };
  }

  /**
   * USchoolFeatureFlags API
   * @description 학교 기능 활성화 설정 API
   * @version 1.0.0
   * @auth admin|manager
   */
  async function USchoolFeatureFlags(props: {
    params: { _id: string };
    data: {
      chatEnabled?: boolean;
      boardEnabled?: boolean;
      aiEnabled?: boolean;
      goalsEnabled?: boolean;
      parentCoursesEnabled?: boolean;
    };
  }) {
    const { features } = await database.U({
      location: `schools/${props.params._id}/features`,
      data: props.data,
    });
    return {
      features: features as {
        chatEnabled: boolean;
        boardEnabled: boolean;
        aiEnabled: boolean;
        goalsEnabled: boolean;
        parentCoursesEnabled?: boolean;
      },
    };
  }

  /**
   * RSchoolAiConfig API
   * @description 학교 AI 설정 조회
   */
  async function RSchoolAiConfig(props: { params: { _id: string } }) {
    const { aiConfig } = await database.R({
      location: `schools/${props.params._id}/ai-config`,
    });
    return { aiConfig: aiConfig as TSchoolAiConfig };
  }

  /**
   * USchoolAiConfig API
   * @description 학교 AI 권한·스킬 설정 업데이트
   */
  async function USchoolAiConfig(props: {
    params: { _id: string };
    data: {
      permission?: {
        teacher?: boolean;
        student?: boolean;
        exceptions?: TSchoolAiConfig["permission"]["exceptions"];
      };
      skills?: Partial<Record<TAlterSkillId, TSchoolAiSkillConfig>>;
    };
  }) {
    const { aiConfig } = await database.U({
      location: `schools/${props.params._id}/ai-config`,
      data: props.data,
    });
    return { aiConfig: aiConfig as TSchoolAiConfig };
  }

  /**
   * RSchoolAiLibrary API
   */
  async function RSchoolAiLibrary(props: {
    params: { _id: string };
    query?: { kind?: "instruction" | "learning" };
  }) {
    const kindQ = props.query?.kind ? `?kind=${props.query.kind}` : "";
    const { items } = await database.R({
      location: `schools/${props.params._id}/ai-library${kindQ}`,
    });
    return { items: items as TAiLibraryItem[] };
  }

  /**
   * CSchoolAiLibraryItem API
   */
  async function CSchoolAiLibraryItem(props: {
    params: { _id: string };
    data: {
      kind?: "instruction" | "learning";
      title?: string;
      content?: string;
      skillTags?: string[];
    };
  }) {
    const { item, aiConfig } = await database.C({
      location: `schools/${props.params._id}/ai-library`,
      data: props.data,
    });
    return {
      item: item as TAiLibraryItem,
      aiConfig: aiConfig as TSchoolAiConfig | undefined,
    };
  }

  /**
   * USchoolAiLibraryItem API
   */
  async function USchoolAiLibraryItem(props: {
    params: { _id: string; itemId: string };
    data: {
      kind?: "instruction" | "learning";
      title?: string;
      content?: string;
      skillTags?: string[];
    };
  }) {
    const { item, aiConfig } = await database.U({
      location: `schools/${props.params._id}/ai-library/${props.params.itemId}`,
      data: props.data,
    });
    return {
      item: item as TAiLibraryItem,
      aiConfig: aiConfig as TSchoolAiConfig | undefined,
    };
  }

  /**
   * DSchoolAiLibraryItem API
   */
  async function DSchoolAiLibraryItem(props: {
    params: { _id: string; itemId: string };
  }) {
    await database.D({
      location: `schools/${props.params._id}/ai-library/${props.params.itemId}`,
    });
    return { success: true as const };
  }

  /**
   * CSchoolAiLibraryUpload API
   */
  async function CSchoolAiLibraryUpload(props: {
    params: { _id: string };
    data: FormData;
  }) {
    const { item, aiConfig, contentLength, extractWarning } = await database.C({
      location: `schools/${props.params._id}/ai-library/upload`,
      data: props.data,
    });
    return {
      item: item as TAiLibraryItem,
      aiConfig: aiConfig as TSchoolAiConfig | undefined,
      contentLength: contentLength as number | undefined,
      extractWarning: extractWarning as string | undefined,
    };
  }

  /**
   * RSchoolAiLibraryDownload API
   */
  async function RSchoolAiLibraryDownload(props: {
    params: { _id: string; itemId: string };
  }) {
    const { url } = await database.R({
      location: `schools/${props.params._id}/ai-library/${props.params.itemId}/download`,
    });
    return { url: url as string };
  }

  /**
   * RestoreFormArchive API
   * @description 삭제된 기록 양식 복원 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function RestoreFormArchive(props: {
    params: {
      _id: string;
      label: string;
    };
  }) {
    const { formArchive, deletedFormArchive } = await database.U({
      location: `schools/${props.params._id}/deletedFormArchive/${encodeURIComponent(props.params.label)}/restore`,
      data: {},
    });
    return {
      formArchive: formArchive as TSchoolFormArchive,
      deletedFormArchive: deletedFormArchive as TDeletedSchoolFormArchive,
    };
  }

  /**
   * RemoveFormArchive API
   * @description 삭제된 기록 양식 완전 삭제 API (휴지통에서 영구 삭제)
   * @version 2.0.0
   * @auth admin|manager
   */
  async function RemoveFormArchive(props: {
    params: {
      _id: string;
      label: string;
    };
  }) {
    const { deletedFormArchive } = await database.D({
      location: `schools/${props.params._id}/deletedFormArchive/${encodeURIComponent(props.params.label)}`,
    });
    return {
      deletedFormArchive: deletedFormArchive as TDeletedSchoolFormArchive,
    };
  }

  /**
   * DSchool API
   * @description 학교 삭제 API
   * @version 2.0.0
   * @auth admin
   */
  async function DSchool(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.D({
      location: "schools/" + props.params._id,
    });
  }

  /**
   * ##########################################################################
   * CalendarEvent API
   * ##########################################################################
   */

  /**
   * CCalendarEvent API
   * @description 캘린더 일정 생성 API
   * @version 1.0.0
   * @auth user
   */
  async function CCalendarEvent(props: {
    data: {
      title: string;
      description?: string;
      start: string;
      end: string;
      isAllDay?: boolean;
      scope: "school" | "personal";
      school?: string;
      recurrence?: {
        type: "none" | "daily" | "weekly" | "monthly";
        endDate?: string;
        days?: number[];
      };
      color?: string;
      calendarId?: string;
      reminder?: {
        enabled: boolean;
        minutesBefore?: number;
        useDefault?: boolean;
      };
      scheduleStart?: {
        enabled: boolean;
      };
      notifySchool?: boolean;
    };
  }) {
    const { calendarEvent } = await database.C({
      location: "calendar-events",
      data: props.data,
    });
    return { calendarEvent };
  }

  /**
   * RCalendarEvents API
   * @description 캘린더 일정 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RCalendarEvents(props: {
    query: {
      startDate: string;
      endDate: string;
      scope?: string;
      school?: string;
      user?: string;
    };
  }) {
    const { calendarEvents } = await database.R({
      location: "calendar-events" + QUERY_BUILDER(props.query),
    });
    return { calendarEvents: calendarEvents as any[] };
  }

  /**
   * UCalendarEvent API
   * @description 캘린더 일정 수정 API
   * @version 1.0.0
   * @auth user
   */
  async function UCalendarEvent(props: {
    params: { _id: string };
    data: {
      title?: string;
      description?: string;
      start?: string;
      end?: string;
      isAllDay?: boolean;
      recurrence?: {
        type: "none" | "daily" | "weekly" | "monthly";
        endDate?: string;
        days?: number[];
      };
      color?: string;
      calendarId?: string;
      reminder?: {
        enabled: boolean;
        minutesBefore?: number;
        useDefault?: boolean;
      };
      scheduleStart?: {
        enabled: boolean;
      };
      notifySchool?: boolean;
      // 반복 일정: "this"면 occurrence 회차만, "series"면 그 회차에서 옮긴 만큼 반복 전체(#762)
      applyTo?: "this" | "series";
      occurrence?: string;
    };
  }) {
    const { calendarEvent } = await database.U({
      location: `calendar-events/${props.params._id}`,
      data: props.data,
    });
    return { calendarEvent };
  }

  /**
   * DCalendarEvent API
   * @description 캘린더 일정 삭제 API
   * @version 1.0.0
   * @auth user
   */
  async function DCalendarEvent(props: {
    params: { _id: string };
    // 반복 일정의 그 회차만 지우기(회차 시작 시각 ISO 또는 YYYY-MM-DD)
    query?: { occurrence?: string };
  }) {
    const occurrence = props.query?.occurrence;
    return await database.D({
      location:
        `calendar-events/${props.params._id}` +
        (occurrence ? `?occurrence=${encodeURIComponent(occurrence)}` : ""),
    });
  }

  /**
   * SyncCalendarEvents API
   * @description 수강/멘토링 일정을 캘린더 일정으로 동기화
   * @version 1.0.0
   * @auth user
   */
  async function SyncCalendarEvents(props: {
    data: { season: string; targetUser?: string };
  }) {
    const result = await database.C({
      location: "calendar-events/sync",
      data: props.data,
    });
    return result as { synced: number; removed: number; total: number };
  }

  /**
   * ##########################################################################
   * UserCalendar API
   * ##########################################################################
   */

  /**
   * CUserCalendar API
   * @description 사용자 캘린더 생성 API
   */
  async function CUserCalendar(props: {
    data: {
      name: string;
      color?: string;
      scope?: "school" | "personal";
      school?: string;
      isPrivate?: boolean;
    };
  }) {
    const { userCalendar } = await database.C({
      location: "user-calendars",
      data: props.data,
    });
    return { userCalendar };
  }

  /**
   * RUserCalendars API
   * @description 사용자 캘린더 목록 조회 API
   */
  async function RUserCalendars(props?: {
    query?: { school?: string; user?: string };
  }) {
    const { userCalendars } = await database.R({
      location: "user-calendars" + QUERY_BUILDER(props?.query),
    });
    return { userCalendars: userCalendars as any[] };
  }

  /**
   * UUserCalendar API
   * @description 사용자 캘린더 수정 API
   */
  async function UUserCalendar(props: {
    params: { _id: string };
    data: { name?: string; color?: string; isPrivate?: boolean };
  }) {
    const { userCalendar } = await database.U({
      location: `user-calendars/${props.params._id}`,
      data: props.data,
    });
    return { userCalendar };
  }

  /**
   * DUserCalendar API
   * @description 사용자 캘린더 삭제 API
   */
  async function DUserCalendar(props: { params: { _id: string } }) {
    return await database.D({
      location: `user-calendars/${props.params._id}`,
    });
  }

  /**
   * ##########################################################################
   * Season API
   * ##########################################################################
   */

  /**
   * CSeason API
   * @description 학기 생성 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function CSeason(props: {
    data: {
      school: string;
      year: string;
      term: string;
      period?: {
        start?: string;
        end?: string;
      };
      copyFrom?: string;
      copyFromData?: any; // 다른 학교에서 가져온 학기 JSON 데이터
      copyRecurringEvents?: boolean;
      copySchoolCalendar?: boolean;
    };
  }) {
    const { season } = await database.C({
      location: `seasons`,
      data: props.data,
    });
    return { season: season as TSeason };
  }

  /**
   * RSeasons API
   * @description 학기 목록 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RSeasons(props: {
    query: {
      school?: string;
    };
  }) {
    const { seasons } = await database.R({
      location: `seasons` + QUERY_BUILDER(props.query),
    });
    return {
      seasons: _.orderBy(
        seasons,
        [
          (season) => new Date(season.period?.start ?? "").getTime(),
          (season) => new Date(season.period?.end ?? "").getTime(),
          "createdAt",
        ],
        ["desc", "desc", "desc"]
      ) as TSeason[],
    };
  }

  /**
   * RSeason API
   * @description 학기 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RSeason(props: {
    params: {
      _id: string;
    };
  }) {
    const { season, registrations } = await database.R({
      location: `seasons/${props.params._id}`,
    });
    season.registrations = _.orderBy(
      registrations,
      [
        (reg) => (reg.role && reg.role !== "" ? reg.role : "_"),
        (reg) => (reg.grade && reg.grade !== "" ? reg.grade : "_"),
        "userName",
        "userId",
      ],
      ["asc", "asc", "asc", "asc"]
    );

    return { season: season as TSeasonWithRegistrations };
  }

  /**
   * RSeasonFormUsage API
   * @description 학기 양식별 데이터 사용 여부 조회 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function RSeasonFormUsage(props: {
    params: {
      _id: string;
    };
  }) {
    const { usage } = await database.R({
      location: `seasons/${props.params._id}/form/usage`,
    });
    return {
      usage: usage as {
        evaluation: boolean;
        syllabus: boolean;
        timetable: boolean;
      },
    };
  }

  /**
   * UActivateSeason API
   * @description 학기 활성화 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function UActivateSeason(props: {
    params: {
      _id: string;
    };
  }) {
    const { season } = await database.U({
      location: `seasons/${props.params._id}/activate`,
      data: {},
    });

    return { season: season as TSeason };
  }

  /**
   * UInactivateSeason API
   * @description 학기 비활성화 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function UInactivateSeason(props: {
    params: {
      _id: string;
    };
  }) {
    const { season } = await database.U({
      location: `seasons/${props.params._id}/inactivate`,
      data: {},
    });

    return { season: season as TSeason };
  }

  /**
   * USeasonClassrooms API
   * @description 학기 강의실 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USeasonClassrooms(props: {
    params: {
      _id: string;
    };
    data: {
      classrooms: string[];
    };
  }) {
    return await database.U({
      location: `seasons/${props.params._id}/classrooms`,
      data: props.data,
    });
  }

  /**
   * USeasonSubjects API
   * @description 학기 교과목 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USeasonSubjects(props: {
    params: {
      _id: string;
    };
    data: {
      label: string[];
      data: string[][];
    };
  }) {
    return await database.U({
      location: `seasons/${props.params._id}/subjects`,
      data: props.data,
    });
  }

  /**
   * USeasonPeriod API
   * @description 학기 기간 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USeasonPeriod(props: {
    params: {
      _id: string;
    };
    data: {
      start?: string;
      end?: string;
    };
  }) {
    const { season } = await database.U({
      location: `seasons/${props.params._id}/period`,
      data: props.data,
    });
    return { season: season as TSeason };
  }

  /**
   * USeasonCredits API
   * @description 학기 최소/최대 신청 학점 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USeasonCredits(props: {
    params: {
      _id: string;
    };
    data: {
      minCredit?: number;
      maxCredit?: number;
    };
  }) {
    const { season } = await database.U({
      location: `seasons/${props.params._id}/credits`,
      data: props.data,
    });
    return { season: season as TSeason };
  }

  /**
   * USeasonBasic API
   * @description 학기 기본 정보 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USeasonBasic(props: {
    params: {
      _id: string;
    };
    data: {
      year?: string;
      term?: string;
    };
  }) {
    const { season } = await database.U({
      location: `seasons/${props.params._id}/basic`,
      data: props.data,
    });
    return { season: season as TSeason };
  }

  /**
   * USeasonPermission API
   * @description 학기 권한 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USeasonPermission(props: {
    params: {
      _id: string;
      type: "syllabus" | "enrollment" | "evaluation";
    };
    data: {
      teacher?: boolean;
      student?: boolean;
    };
  }) {
    return await database.U({
      location: `seasons/${props.params._id}/permission/${props.params.type}`,
      data: props.data,
    });
  }

  /**
   * CSeasonPermissionException API
   * @description 학기 권한 예외 추가 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function CSeasonPermissionException(props: {
    params: {
      _id: string;
      type: "syllabus" | "enrollment" | "evaluation";
    };
    data: {
      registration: string;
      isAllowed: boolean;
    };
  }) {
    return await database.C({
      location: `seasons/${props.params._id}/permission/${props.params.type}/exceptions`,
      data: props.data,
    });
  }

  /**
   * DSeasonPermissionException API
   * @description 학기 권한 예외 삭제 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function DSeasonPermissionException(props: {
    params: {
      _id: string;
      type: "syllabus" | "enrollment" | "evaluation";
    };
    query: {
      registration: string;
    };
  }) {
    return await database.D({
      location:
        `seasons/${props.params._id}/permission/${props.params.type}/exceptions` +
        QUERY_BUILDER(props.query),
    });
  }

  /**
   * USeasonFormTimetable API
   * @description 학기 시간표 양식 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USeasonFormTimetable(props: {
    params: {
      _id: string;
    };
    data: {
      form: string;
    };
  }) {
    const { season } = await database.U({
      location: `seasons/${props.params._id}/form/timetable`,
      data: props.data,
    });
    return { season: season as TSeason };
  }

  /**
   * USeasonFormTimetable API
   * @description 학기 강의계획서 양식 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USeasonFormSyllabus(props: {
    params: {
      _id: string;
    };
    data: {
      form: string;
    };
  }) {
    const { season } = await database.U({
      location: `seasons/${props.params._id}/form/syllabus`,
      data: props.data,
    });
    return { season: season as TSeason };
  }

  /**
   * USeasonFormEvaluation API
   * @description 학기 평가 양식 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function USeasonFormEvaluation(props: {
    params: {
      _id: string;
    };
    data: {
      formEvaluation: TFormEvaluation;
    };
  }) {
    const { season } = await database.U({
      location: `seasons/${props.params._id}/form/evaluation`,
      data: props.data,
    });
    return { season: season as TSeason };
  }

  /**
   * USeasonAiSettings API
   * @description 학기 AI 설정 수정 API
   * @version 1.0.0
   * @auth admin|manager
   */
  async function USeasonAiSettings(props: {
    params: {
      _id: string;
    };
    data: {
      enabled: boolean;
    };
  }) {
    const { season } = await database.U({
      location: `seasons/${props.params._id}/ai`,
      data: props.data,
    });
    return { season: season as TSeason };
  }

  /**
   * CSeasonAiReferenceUpload API
   * @description AI 참고 자료 파일 업로드 API
   * @version 1.0.0
   * @auth admin|manager
   */
  async function CSeasonAiReferenceUpload(props: {
    params: { _id: string };
    data: FormData;
  }) {
    const { season } = await database.C({
      location: `seasons/${props.params._id}/ai/reference/upload`,
      data: props.data,
    });
    return { season: season as TSeason };
  }

  /**
   * RSeasonAiReferenceDownload API
   * @description AI 참고 자료 파일 다운로드 URL 조회 API
   * @version 1.0.0
   * @auth admin|manager
   */
  async function RSeasonAiReferenceDownload(props: {
    params: { _id: string; index: number };
  }) {
    const { url } = await database.R({
      location: `seasons/${props.params._id}/ai/reference/${props.params.index}/download`,
    });
    return { url: url as string };
  }

  /**
   * DSeasonAiReference API
   * @description AI 참고 자료 삭제 API (S3 파일 포함)
   * @version 1.0.0
   * @auth admin|manager
   */
  async function DSeasonAiReference(props: {
    params: { _id: string; index: number };
  }) {
    const { season } = await database.D({
      location: `seasons/${props.params._id}/ai/reference/${props.params.index}`,
    });
    return { season: season as TSeason };
  }

  /**
   * DSeason API
   * @description 학기 삭제 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function DSeason(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.D({
      location: `seasons/${props.params._id}`,
    });
  }

  /**
   * ##########################################################################
   * Registration API
   * ##########################################################################
   */

  /**
   * CRegistration API
   * @description 학기 등록 정보 생성 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function CRegistration(props: {
    data: {
      season: string;
      user: string;
      role: "teacher" | "student" | "parent";
      grade?: string;
      group?: string;
      teacher?: string;
      subTeacher?: string;
    };
  }) {
    const { registration } = await database.C({
      location: "registrations",
      data: props.data,
    });
    return {
      registration: registration as TRegistration,
    };
  }

  /**
   * CCopyRegistrations API
   * @description 학기 등록 정보 복제 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function CCopyRegistrations(props: {
    data: {
      toSeason: string;
      fromSeason: string;
    };
  }) {
    const { registrations } = await database.C({
      location: "registrations/copy",
      data: props.data,
    });
    return {
      registrations: registrations as TRegistration[],
    };
  }

  /**
   * RRegistrations API
   * @description 학기 등록 정보 목록 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RRegistrations(props: {
    query: {
      user?: string;
      school?: string;
      season?: string;
      role?: string;
    };
  }) {
    const { registrations } = await database.R({
      location: "registrations" + QUERY_BUILDER(props.query),
    });
    return {
      registrations: _.orderBy(
        registrations,
        [
          (reg) => reg?.period?.end ?? "",
          (reg) => (reg.role && reg.role !== "" ? reg.role : "_"),
          (reg) => (reg.grade && reg.grade !== "" ? reg.grade : "_"),
          "userName",
          "userId",
        ],
        ["desc", "asc", "asc", "asc", "asc"]
      ) as TRegistration[],
    };
  }

  /**
   * RRegistration API
   * @description 학기 등록 정보 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RRegistration(props: {
    params: {
      _id: string;
    };
  }) {
    const { registration } = await database.R({
      location: `registrations/${props.params._id}`,
    });
    return {
      registration: registration as TRegistration,
    };
  }

  /**
   * URegistration API
   * @description 학기 등록 정보 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function URegistration(props: {
    params: {
      _id: string;
    };
    data: {
      role: "teacher" | "student" | "parent";
      grade?: string;
      group?: string;
      teacher?: string;
      subTeacher?: string;
      /** 학부모 사용자 _id 목록. 보내지 않으면 그대로 둔다 */
      parents?: string[];
    };
  }) {
    const { registration } = await database.U({
      location: `registrations/${props.params._id}`,
      data: props.data,
    });
    return {
      registration: registration as TRegistration,
    };
  }

  /**
   * DRegistration API
   * @description 학기 등록 정보 삭제 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function DRegistration(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.D({
      location: `registrations/${props.params._id}`,
    });
  }

  /**
   * ##########################################################################
   * Syllabus API
   * ##########################################################################
   */

  /**
   * CSyllabus API
   * @description 강의계획서 생성 API
   * @version 2.0.0
   * @auth user
   */
  async function CSyllabus(props: {
    data: {
      season: string;
      classTitle: string;
      point: number;
      subject: string[];
      teachers: { _id: string; userId: string; userName: string }[];
      classroom: string;
      time: { label: string; day?: string; start?: string; end?: string }[];
      info: any;
      limit: number;
      coverImage?: string;
      coverColor?: string;
    };
  }) {
    const { syllabus } = await database.C({
      location: `syllabuses`,
      data: props.data,
    });
    return { syllabus: syllabus as TSyllabus };
  }

  /**
   * RSyllabuses API
   * @description 강의계획서 목록 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RSyllabuses(props: {
    query: {
      season?: string;
      school?: string;
      classroom?: string;
      confirmed?: boolean;
      user?: string;
      teacher?: string;
      student?: string;
    };
  }) {
    const { syllabuses, enrollments } = await database.R({
      location: `syllabuses` + QUERY_BUILDER(props.query),
    });
    return { syllabuses: syllabuses as TSyllabus[], enrollments };
  }

  /**
   * RSyllabusCourseTodos API
   * @description 학기 수업 할 일 뱃지 집계
   * @version 2.0.0
   * @auth user
   */
  async function RSyllabusCourseTodos(props: {
    query: { school: string; season?: string };
  }) {
    const { items, count } = await database.R({
      location: "syllabuses/course-todos" + QUERY_BUILDER(props.query),
    });
    return {
      items: (items || []) as {
        kind: "approve" | "confirmPending" | "evaluation";
        surface: "mentoring" | "created" | "enrolled";
        syllabusId: string;
        syllabusTitle: string;
        missingEvalLabels?: string[];
        evalStatus?: "없음" | "대기" | "평가중" | "완료";
        periodOpen?: boolean;
      }[],
      count: (count || 0) as number,
    };
  }

  /**
   * RSyllabuses API
   * @description 강의계획서 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RSyllabus(props: {
    params: {
      _id: string;
    };
  }) {
    const { syllabus } = await database.R({
      location: `syllabuses/${props.params._id}`,
    });
    return { syllabus: syllabus as TSyllabus };
  }

  /**
   * UConfirmSyllabus API
   * @description 강의계획서 승인 API
   * @version 2.0.0
   * @auth user
   */
  async function UConfirmSyllabus(props: {
    params: {
      _id: string;
    };
  }) {
    const { syllabus } = await database.C({
      location: `syllabuses/${props.params._id}/confirmed`,
      data: {},
    });
    return { syllabus: syllabus as TSyllabus };
  }

  /**
   * UCancleConfirmSyllabus API
   * @description 강의계획서 승인 취소 API
   * @version 2.0.0
   * @auth user
   */
  async function UCancleConfirmSyllabus(props: {
    params: {
      _id: string;
    };
  }) {
    const { syllabus } = await database.D({
      location: `syllabuses/${props.params._id}/confirmed`,
    });
    return { syllabus: syllabus as TSyllabus };
  }

  /**
   * USyllabus API
   * @description 강의계획서 수정 API
   * @version 2.0.0
   * @auth user
   */
  async function USyllabus(props: {
    params: {
      _id: string;
    };
    data: {
      classTitle: string;
      point: number;
      subject: string[];
      teachers: { _id: string; userId: string; userName: string }[];
      classroom: string;
      time: { label: string; day?: string; start?: string; end?: string }[];
      info: any;
      limit: number;
      coverImage?: string;
      coverColor?: string;
    };
  }) {
    const { syllabus } = await database.U({
      location: `syllabuses/${props.params._id}`,
      data: props.data,
    });
    return { syllabus: syllabus as TSyllabus };
  }

  /**
   * USyllabusSubject API
   * @description 강의계획서 교과목 수정 API
   * @version 2.0.0
   * @auth user
   */
  async function USyllabusSubject(props: {
    params: {
      _id: string;
    };
    data: {
      subject: string[];
    };
  }) {
    const { syllabus, changes } = await database.U({
      location: `syllabuses/${props.params._id}/subject`,
      data: props.data,
    });
    return { syllabus: syllabus as TSyllabus, changes };
  }

  /**
   * UHideSyllabusFromCalendar API
   * @description 캘린더(멘토링 수업)에서 숨김 설정 API
   * @version 2.0.0
   * @auth user
   */
  async function UHideSyllabusFromCalendar(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.U({
      location: "syllabuses/" + props.params._id + "/hide",
      data: {},
    });
  }

  /**
   * UShowSyllabusOnCalendar API
   * @description 캘린더(멘토링 수업)에서 조회 설정 API
   * @version 2.0.0
   * @auth user
   */
  async function UShowSyllabusOnCalendar(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.U({
      location: "syllabuses/" + props.params._id + "/show",
      data: {},
    });
  }
  /**
   * DSyllabus API
   * @description 강의계획서 삭제 API
   * @version 2.0.0
   * @auth user
   */
  async function DSyllabus(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.D({
      location: "syllabuses/" + props.params._id,
    });
  }

  /**
   * USyllabusCoverImage API
   * @description 강의계획서 커버 이미지 업로드 API
   * @version 1.0.0
   * @auth user
   */
  async function USyllabusCoverImage(props: {
    params: { _id: string };
    data: FormData;
  }) {
    const { coverImage } = await database.U({
      location: `syllabuses/${props.params._id}/cover-image`,
      data: props.data,
    });
    return { coverImage: coverImage as string };
  }

  /**
   * DSyllabusCoverImage API
   * @description 강의계획서 커버 이미지 삭제 API
   * @version 1.0.0
   * @auth user
   */
  async function DSyllabusCoverImage(props: { params: { _id: string } }) {
    return await database.D({
      location: `syllabuses/${props.params._id}/cover-image`,
    });
  }

  async function CSyllabusAltBoard(props: { params: { _id: string } }) {
    const { board } = await database.C({
      location: `syllabuses/${props.params._id}/alt-board`,
      data: {},
    });
    return { board: board as TBoard };
  }

  async function RSyllabusAltBoard(props: { params: { _id: string } }) {
    const { board } = await database.R({
      location: `syllabuses/${props.params._id}/alt-board`,
    });
    return { board: board as TBoard | null };
  }

  async function USyllabusAltBoardSync(props: { params: { _id: string } }) {
    const { board, added, removed } = await database.U({
      location: `syllabuses/${props.params._id}/alt-board/sync`,
      data: {},
    });
    return { board: board as TBoard, added: added as number, removed: removed as number };
  }

  async function LinkSyllabusAltBoard(props: {
    params: { _id: string };
    data: { board: string };
  }) {
    const { board, syllabus } = await database.C({
      location: `syllabuses/${props.params._id}/alt-board/link`,
      data: props.data,
    });
    return { board: board as TBoard, syllabus };
  }

  /**
   * ImportEvaluationFromBoard API
   * @description 수업 보드 활동 양식 응답을 평가 빈 칸에만 반영
   */
  async function ImportEvaluationFromBoard(props: {
    params: { _id: string };
    data: {
      form: string;
      mappings: { fieldId: string; evaluationLabel: string }[];
    };
  }) {
    return (await database.C({
      location: `syllabuses/${props.params._id}/evaluation/import-from-board`,
      data: props.data,
    })) as {
      filled: number;
      skippedExisting: number;
      skippedNoResponse: number;
      skippedNoValue: number;
      skippedNoPermission: number;
    };
  }

  /**
   * ImportEvaluationFromCsv API
   * @description CSV 행의 평가값을 빈 칸에만 반영
   */
  async function ImportEvaluationFromCsv(props: {
    params: { _id: string };
    data: {
      rows: {
        studentId: string;
        evaluation: { [label: string]: string | number };
      }[];
    };
  }) {
    return (await database.C({
      location: `syllabuses/${props.params._id}/evaluation/import-from-csv`,
      data: props.data,
    })) as {
      filled: number;
      skippedExisting: number;
      skippedNoValue: number;
      skippedNoPermission: number;
      skippedUnknownStudent: number;
      skippedUnknownLabel: number;
    };
  }

  /**
   * ##########################################################################
   * Enrollment API
   * ##########################################################################
   */

  /**
   * CEnrollment API
   * @description 수강신청 API
   * @version 2.0.0
   * @auth user
   */
  async function CEnrollment(props: {
    data: {
      syllabus: string;
      registration: string;
      socketId?: string;
    };
  }) {
    return await database.C({
      location: `enrollments`,
      data: props.data,
    });
  }

  /**
   * REnrollments API
   * @description 수강 정보 목록 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function REnrollments(props: {
    query: {
      syllabus?: string;
      season?: string;
      student?: string;
    };
  }) {
    const { enrollments } = await database.R({
      location: `enrollments` + QUERY_BUILDER(props.query),
    });
    return { enrollments: _.sortBy(enrollments, "createdAt") as TEnrollment[] };
  }

  /**
   * REnrollment API
   * @description 수강 정보 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function REnrollment(props: {
    params: {
      _id: string;
    };
  }) {
    const { enrollment } = await database.R({
      location: `enrollments/${props.params._id}`,
    });
    return { enrollment: enrollment as TEnrollment };
  }

  /**
   * REnrollmentsWithEvaluation API
   * @description 평가 목록 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function REnrollmentsWithEvaluation(props: {
    query: {
      syllabus?: string;
      school?: string;
      student?: string;
    };
  }) {
    const { enrollments } = await database.R({
      location: `enrollments/evaluation` + QUERY_BUILDER(props.query),
    });
    return {
      enrollments: _.orderBy(
        enrollments,
        ["createdAt"],
        ["asc"]
      ) as TEnrollment[],
    };
  }

  /**
   * UEvaluation API
   * @description 평가 수정 API
   * @version 2.0.0
   * @auth user
   */
  async function UEvaluation(props: {
    params: {
      _id: string;
    };
    data: {
      evaluation: { [key: string]: string };
    };
  }) {
    return await database.U({
      location: `enrollments/${props.params._id}/evaluation`,
      data: props.data,
    });
  }

  /**
   * UEnrollmentMemo API
   * @description 수강 정보 메모 수정 수정 API
   * @version 2.0.0
   * @auth user
   */
  async function UEnrollmentMemo(props: {
    params: {
      _id: string;
    };
    data: {
      memo: string;
    };
  }) {
    return await database.U({
      location: `enrollments/${props.params._id}/memo`,
      data: props.data,
    });
  }

  /**
   * UHideEnrollmentFromCalendar API
   * @description 캘린더(수강 중인 수업)에서 숨김 설정 API
   * @version 2.0.0
   * @auth user
   */
  async function UHideEnrollmentFromCalendar(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.U({
      location: `enrollments/${props.params._id}/hide`,
      data: {},
    });
  }

  /**
   * UShowEnrollmentOnCalendar API
   * @description 캘린더(수강 중인 수업)에서 조회 설정 API
   * @version 2.0.0
   * @auth user
   */
  async function UShowEnrollmentOnCalendar(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.U({
      location: `enrollments/${props.params._id}/show`,
      data: {},
    });
  }

  /**
   * DEnrollment API
   * @description 수강 취소 API
   * @version 2.0.0
   * @auth user
   */
  async function DEnrollment(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.D({
      location: `enrollments/${props.params._id}`,
    });
  }

  /**
   * ##########################################################################
   * Archive API
   * ##########################################################################
   */

  /**
   * RArchiveByRegistration API
   * @description 아카이브 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RArchiveByRegistration(props: {
    query: {
      registration: string;
      label?: string;
    };
  }) {
    const { archive } = await database.R({
      location: "archives" + QUERY_BUILDER(props.query),
    });
    return {
      archive: archive as {
        _id: string;
        user: string;
        data: any;
      },
    };
  }

  /**
   * UArchiveByRegistration API
   * @description 아카이브 수정 API
   * @version 2.0.0
   * @auth user
   */
  async function UArchiveByRegistration(props: {
    params: { _id: string };
    data: { label: string; data: object; registration: string };
  }) {
    const { archive } = await database.U({
      location: `archives/${props.params._id}`,
      data: props.data,
    });
    return {
      archive: archive as {
        _id: string;
        user: string;
        data: any;
      },
    };
  }

  async function RArchiveBulkLock(props: {
    query: { school: string; label: string };
  }) {
    return (await database.R({
      location: "archives/bulk-lock" + QUERY_BUILDER(props.query),
    })) as {
      locked: boolean;
      holderName: string;
      holderId: string;
      isMine: boolean;
    };
  }

  async function CArchiveBulkLock(props: {
    data: { school: string; label: string };
  }) {
    return (await database.C({
      location: "archives/bulk-lock",
      data: props.data,
    })) as {
      lockId: string;
      holderName: string;
      holderId: string;
    };
  }

  async function UArchiveBulkLock(props: {
    data: { school: string; label: string; lockId: string };
  }) {
    return (await database.U({
      location: "archives/bulk-lock",
      data: props.data,
    })) as { lockId: string };
  }

  async function DArchiveBulkLock(props: {
    query: { school: string; label: string; lockId: string };
  }) {
    return database.D({
      location: "archives/bulk-lock" + QUERY_BUILDER(props.query),
    });
  }

  /**
   * ##########################################################################
   * Form API
   * ##########################################################################
   */

  /**
   * CForm API
   * @description 양식 생성 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function CForm(props: {
    data: {
      type: "syllabus" | "timetable" | "print";
      title: string;
      data: object[];
    };
  }) {
    const { form } = await database.C({ location: "forms", data: props.data });

    return { form };
  }

  /**
   * CCopyForm API
   * @description 양식 복사 생성 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function CCopyForm(props: {
    params: {
      _id: string;
    };
  }) {
    const { form } = await database.C({
      location: `forms/${props.params._id}/copy`,
      data: {},
    });

    return { form };
  }

  /**
   * RForms API
   * @description 양식 목록 조회 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function RForms(props: {
    query?: {
      type: "syllabus" | "timetable" | "print";
      archived?: boolean;
    };
  }) {
    const { forms } = await database.R({
      location: "forms" + QUERY_BUILDER(props.query),
    });
    return { forms };
  }

  /**
   * RForm API
   * @description 양식 조회 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function RForm(props: { params: { _id: string } }) {
    const { form } = await database.R({
      location: `forms/${props.params._id}`,
    });
    return { form };
  }

  /**
   * UForm API
   * @description 양식 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function UForm(props: {
    params: {
      _id: string;
    };
    data: {
      title: string;
      data: object[];
    };
  }) {
    const { form } = await database.U({
      location: `forms/${props.params._id}`,
      data: props.data,
    });

    return { form };
  }

  /**
   * UArchiveForm API
   * @description 양식 보관 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function UArchiveForm(props: {
    params: {
      _id: string;
    };
  }) {
    const { form } = await database.U({
      location: `forms/${props.params._id}/archive`,
      data: {},
    });

    return { form };
  }

  /**
   * URestoreForm API
   * @description 양식 복원 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function URestoreForm(props: {
    params: {
      _id: string;
    };
  }) {
    const { form } = await database.U({
      location: `forms/${props.params._id}/restore`,
      data: {},
    });

    return { form };
  }

  /**
   * DForm API
   * @description 양식 삭제 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function DForm(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.D({
      location: `forms/${props.params._id}`,
    });
  }

  /**
   * UFormPermission API
   * @description 양식 열람 권한 수정 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function UFormPermission(props: {
    params: { _id: string };
    data: { teacher?: boolean; student?: boolean; parent?: boolean };
  }) {
    const { form } = await database.U({
      location: `forms/${props.params._id}/permission`,
      data: props.data,
    });
    return { form };
  }

  /**
   * CFormPermissionException API
   * @description 양식 열람 권한 예외 추가 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function CFormPermissionException(props: {
    params: { _id: string };
    data: {
      user: string;
      userId: string;
      userName: string;
      isAllowed: boolean;
    };
  }) {
    const { form } = await database.C({
      location: `forms/${props.params._id}/permission/exceptions`,
      data: props.data,
    });
    return { form };
  }

  /**
   * DFormPermissionException API
   * @description 양식 열람 권한 예외 삭제 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function DFormPermissionException(props: {
    params: { _id: string };
    query: { userId: string };
  }) {
    const { form } = await database.D({
      location:
        `forms/${props.params._id}/permission/exceptions` +
        QUERY_BUILDER(props.query),
    });
    return { form };
  }

  /**
   * ##########################################################################
   * File API
   * ##########################################################################
   */

  /**
   * CUploadFileArchive API
   * @description 아카이브 파일 업로드 API
   * @version 2.0.0
   * @auth user
   */
  async function CUploadFileArchive(props: { data: FormData }) {
    const { originalName, key, url, preSignedUrl, expiryDate } =
      await database.C({
        location: "files/archive",
        data: props.data,
      });
    return {
      originalName: originalName as string,
      key: key as string,
      url: url as string,
      preSignedUrl: preSignedUrl as string,
      expiryDate: expiryDate as string,
    };
  }

  /**
   * CUploadFileForm API
   * @description 양식 첨부 파일 업로드
   * @version 2.0.0
   * @auth user
   */
  async function CUploadFileForm(props: { data: FormData }) {
    const { originalName, key, url, preSignedUrl, expiryDate, type, mimeType, size } =
      await database.C({
        location: "files/form",
        data: props.data,
      });
    return {
      originalName: originalName as string,
      key: key as string,
      url: url as string,
      preSignedUrl: preSignedUrl as string,
      expiryDate: expiryDate as string,
      mimeType: (mimeType || type) as string,
      size: size as number,
    };
  }

  /**
   * RSignedUrlArchive API
   * @description 서명된 아카이브 파일 주소 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RSignedUrlArchive(props: {
    query: {
      key: string;
      archive: string;
      label: string;
      fieldLabel: string;
      fileName: string;
    };
  }) {
    const { preSignedUrl, expiryDate } = await database.R({
      location: "files/archive/signed" + QUERY_BUILDER(props.query),
    });
    return {
      preSignedUrl: preSignedUrl as string,
      expiryDate: expiryDate as string,
    };
  }

  /**
   * RSignedUrlDocument API
   * @description 서명된 문서 파일 주소 조회
   * @version 2.0.0
   * @auth user
   */
  async function RSignedUrlDocument(props: {
    query: {
      key: string;
      fileName: string;
      view?: boolean;
    };
  }) {
    const { preSignedUrl, expiryDate } = await database.R({
      location: "files/document/signed" + QUERY_BUILDER(props.query),
    });
    return {
      preSignedUrl: preSignedUrl as string,
      expiryDate: expiryDate as string,
    };
  }

  /**
   * RSignedUrlBackup API
   * @description 서명된 백업 파일 주소 조회
   * @version 2.0.0
   * @auth owner
   */
  async function RSignedUrlBackup(props: {
    query: {
      key: string;
      fileName: string;
    };
  }) {
    const { preSignedUrl, expiryDate } = await database.R({
      location: "files/backup/signed" + QUERY_BUILDER(props.query),
    });
    return {
      preSignedUrl: preSignedUrl as string,
      expiryDate: expiryDate as string,
    };
  }

  /**
   * ##########################################################################
   * Form API
   * ##########################################################################
   */

  /**
   * RNotifications API
   * @description 알림 목록 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RNotifications(props: {
    query: {
      type: "received" | "sent";
      checked?: boolean;
    };
  }) {
    const { notifications } = await database.R({
      location: "notifications" + QUERY_BUILDER(props.query),
    });

    return {
      notifications: _.sortBy(
        notifications,
        "createdAt"
      ).reverse() as TNotification[],
    };
  }

  /**
   * RNotification API
   * @description 알림 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RNotification(props: {
    params: {
      _id: string;
    };
  }) {
    const { notification } = await database.R({
      location: `notifications/${props.params._id}`,
    });

    return { notification: notification as TNotification };
  }

  /**
   * UCheckNotification API
   * @description 알림 확인 API
   * @version 2.0.0
   * @auth user
   */
  async function UCheckNotification(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.U({
      location: `notifications/${props.params._id}/check`,
      data: {},
    });
  }

  /**
   * DNotification API
   * @description 알림 삭제 API
   * @version 2.0.0
   * @auth user
   */
  async function DNotification(props: {
    params: {
      _id: string;
    };
  }) {
    return await database.D({
      location: `notifications/${props.params._id}`,
    });
  }

  /**
   * RNotificationSettings API
   * @description 알림 설정 조회 API
   * @version 2.0.0
   * @auth user
   */
  async function RNotificationSettings() {
    const { settings } = await database.R({
      location: "notifications/settings",
    });
    return { settings: settings as TNotificationSettings };
  }

  /**
   * UNotificationSettings API
   * @description 알림 설정 수정 API
   * @version 2.0.0
   * @auth user
   */
  async function UNotificationSettings(props: {
    data: Partial<TNotificationSettings>;
  }) {
    const { settings } = await database.U({
      location: "notifications/settings",
      data: props.data,
    });
    return { settings: settings as TNotificationSettings };
  }

  /**
   * RVapidPublicKey API
   * @description Web Push VAPID 공개키 조회
   */
  async function RVapidPublicKey() {
    const { publicKey } = await database.R({
      location: "notifications/push/vapid-public-key",
    });
    return { publicKey: publicKey as string };
  }

  /**
   * CPushSubscription API
   * @description Web Push 구독 등록
   */
  async function CPushSubscription(props: {
    data: {
      endpoint: string;
      keys: { p256dh: string; auth: string };
      expirationTime?: number | null;
    };
  }) {
    return await database.C({
      location: "notifications/push/subscribe",
      data: props.data,
    });
  }

  /**
   * DPushSubscription API
   * @description Web Push 구독 해제
   */
  async function DPushSubscription(props: {
    query?: { endpoint?: string };
  }) {
    return await database.D({
      location:
        "notifications/push/subscribe" + QUERY_BUILDER(props.query || {}),
    });
  }

  /**
   * CTestPush API
   * @description Web Push 테스트 발송
   */
  async function CTestPush() {
    return await database.C({
      location: "notifications/push/test",
      data: {},
    });
  }

  /**
   * CTestEmail API
   * @description 이메일 알림 테스트 발송
   */
  async function CTestEmail() {
    return await database.C({
      location: "notifications/email/test",
      data: {},
    });
  }

  // ============================================================
  // CalendarSettings API
  // ============================================================

  /**
   * RCalendarSettings API
   * @description 캘린더 설정 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RCalendarSettings() {
    const { visibleDays, referenceTime, categoryColors, hiddenCalendars } =
      await database.R({
        location: "calendar-settings/settings",
      });
    return {
      // 일정 화면에서 숨긴 캘린더 키. 한 번도 저장하지 않았으면 null.
      hiddenCalendars: (hiddenCalendars ?? null) as string[] | null,
      visibleDays: visibleDays as number[],
      referenceTime: referenceTime as string | null,
      categoryColors: categoryColors as Partial<{
        schoolCalendar: string;
        personalCalendar: string;
        enrollments: string;
        mentorings: string;
        memos: string;
      }>,
    };
  }

  /**
   * UCalendarSettings API
   * @description 캘린더 설정 수정 API
   * @version 1.0.0
   * @auth user
   */
  async function UCalendarSettings(props: {
    data: {
      visibleDays?: number[];
      hiddenCalendars?: string[];
      referenceTime?: string | null;
      categoryColors?: Partial<{
        schoolCalendar: string | null;
        personalCalendar: string | null;
        enrollments: string | null;
        mentorings: string | null;
        memos: string | null;
      }>;
    };
  }) {
    const { visibleDays, referenceTime, categoryColors } = await database.U({
      location: "calendar-settings/settings",
      data: props.data,
    });
    return {
      visibleDays: visibleDays as number[],
      referenceTime: referenceTime as string | null,
      categoryColors: categoryColors as Partial<{
        schoolCalendar: string;
        personalCalendar: string;
        enrollments: string;
        mentorings: string;
        memos: string;
      }>,
    };
  }

  // ============================================================
  // ThemeSettings API
  // ============================================================

  /**
   * RThemeSettings API
   * @description 테마 설정 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RThemeSettings(): Promise<TThemeSettingsResponse> {
    const res = await database.R({
      location: "theme-settings/settings",
    });
    return toThemeSettingsResponse(res);
  }

  /**
   * UThemeSettings API
   * @description 테마 설정 수정 API. customThemes를 보내면 목록 전체가 바뀐다.
   * @version 1.1.0
   * @auth user
   */
  async function UThemeSettings(props: {
    data: {
      selectedTheme?: string;
      designStyle?: "classic" | "modern";
      colors?: Partial<CustomThemeColors>;
      customThemes?: CustomTheme[];
      activeCustomThemeId?: string;
    };
  }): Promise<TThemeSettingsResponse> {
    const res = await database.U({
      location: "theme-settings/settings",
      data: props.data,
    });
    return toThemeSettingsResponse(res);
  }

  /**
   * UBulkCheckNotifications API
   * @description 알림 일괄 확인 API
   * @version 2.0.0
   * @auth user
   */
  async function UBulkCheckNotifications() {
    const { deletedCount, checkedCount } = await database.U({
      location: "notifications/bulk-check",
      data: {},
    });
    return {
      deletedCount: deletedCount as number,
      checkedCount: checkedCount as number,
    };
  }

  /**
   * ##########################################################################
   * Board API
   * ##########################################################################
   */

  /**
   * CBoard API
   * @description 게시판 생성 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function CBoard(props: {
    data: {
      school: string;
      name: string;
      description?: string;
      contentViewMode?: "table" | "gallery" | "blog";
      coverColor?: string;
      members?: TBoardMembers;
      writers?: TBoardMembers;
      scope?: "school" | "season";
      season?: string;
    };
  }) {
    const { board } = await database.C({
      location: "boards",
      data: props.data,
    });
    return { board: board as TBoard };
  }

  /**
   * DuplicateBoard API
   * @description 보드 복제 (양식 구조 + 문서, 응답·채팅 비복사)
   */
  async function DuplicateBoard(props: {
    params: { _id: string };
    data?: { name?: string };
  }) {
    const { board } = await database.C({
      location: `boards/${props.params._id}/duplicate`,
      data: props.data || {},
    });
    return { board: board as TBoard };
  }

  /**
   * RBoards API
   * @description 게시판 목록 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RBoards(props: {
    query: { school: string; mode?: string; season?: string };
  }) {
    const { boards } = await database.R({
      location: "boards" + QUERY_BUILDER(props.query),
    });
    return { boards: boards as TBoard[] };
  }

  /**
   * RBoard API
   * @description 게시판 상세 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RBoard(props: { params: { _id: string } }) {
    const { board } = await database.R({
      location: `boards/${props.params._id}`,
    });
    return { board: board as TBoard };
  }

  /**
   * UBoard API
   * @description 게시판 수정 API
   * @version 1.0.0
   * @auth admin|manager
   */
  async function UBoard(props: {
    params: { _id: string };
    data: {
      name?: string;
      description?: string;
      order?: number;
      contentViewMode?: "table" | "gallery" | "blog";
      coverColor?: string;
      notificationEvents?: TBoardNotificationEvents;
      chatEnabled?: boolean; chatIcon?: string;
    };
  }) {
    const { board } = await database.U({
      location: `boards/${props.params._id}`,
      data: props.data,
    });
    return { board: board as TBoard };
  }

  /**
   * DBoardLeave API
   * @description 보드 탈퇴 API (자기 자신을 멤버에서 제거)
   * @version 2.0.0
   * @auth user
   */
  async function DBoardLeave(props: { params: { _id: string } }) {
    return await database.D({
      location: `boards/${props.params._id}/leave`,
    });
  }

  /**
   * CBoardMemberUser API
   * @description 보드 개별 멤버 추가 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function CBoardMemberUser(props: {
    params: { _id: string };
    data: {
      user: string;
      userId: string;
      userName: string;
    };
  }) {
    const { board } = await database.C({
      location: `boards/${props.params._id}/members/users`,
      data: props.data,
    });
    return { board: board as TBoard };
  }

  /**
   * DBoardMemberUser API
   * @description 보드 개별 멤버 제거 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function DBoardMemberUser(props: {
    params: { _id: string };
    query: { userId: string };
  }) {
    const { board } = await database.D({
      location:
        `boards/${props.params._id}/members/users` +
        QUERY_BUILDER(props.query),
    });
    return { board: board as TBoard };
  }

  /**
   * CBoardWriterUser API
   * @description 보드 개별 작성자 추가 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function CBoardWriterUser(props: {
    params: { _id: string };
    data: {
      user: string;
      userId: string;
      userName: string;
    };
  }) {
    const { board } = await database.C({
      location: `boards/${props.params._id}/writers/users`,
      data: props.data,
    });
    return { board: board as TBoard };
  }

  /**
   * DBoardWriterUser API
   * @description 보드 개별 작성자 제거 API
   * @version 2.0.0
   * @auth admin|manager
   */
  async function DBoardWriterUser(props: {
    params: { _id: string };
    query: { userId: string };
  }) {
    const { board } = await database.D({
      location:
        `boards/${props.params._id}/writers/users` +
        QUERY_BUILDER(props.query),
    });
    return { board: board as TBoard };
  }

  /**
   * RBoardMemberList API
   * @description 보드 멤버 사용자 목록 (resolved) 조회 API
   * @version 2.0.0
   */
  async function RBoardMemberList(props: {
    params: { _id: string };
    query?: { season?: string };
  }) {
    const { users } = await database.R({
      location:
        `boards/${props.params._id}/members/list` +
        QUERY_BUILDER(props.query),
    });
    return {
      users: users as TMemberUser[],
    };
  }

  /**
   * DBoard API
   * @description 게시판 삭제 API
   * @version 1.0.0
   * @auth admin|manager
   */
  async function DBoard(props: { params: { _id: string } }) {
    return await database.D({
      location: `boards/${props.params._id}`,
    });
  }

  /**
   * UBoardCoverImage API
   * @description 보드 커버 이미지 업로드 API
   * @version 1.0.0
   * @auth user
   */
  async function UBoardCoverImage(props: {
    params: { _id: string };
    data: FormData;
  }) {
    const { coverImage } = await database.U({
      location: `boards/${props.params._id}/cover-image`,
      data: props.data,
    });
    return { coverImage: coverImage as string };
  }

  /**
   * DBoardCoverImage API
   * @description 보드 커버 이미지 삭제 API
   * @version 1.0.0
   * @auth user
   */
  async function DBoardCoverImage(props: { params: { _id: string } }) {
    return await database.D({
      location: `boards/${props.params._id}/cover-image`,
    });
  }

  /**
   * ##########################################################################
   * Board Favorite API
   * ##########################################################################
   */

  /**
   * RBoardFavorites API
   * @description 보드 즐겨찾기 목록 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RBoardFavorites(props: {
    query: { school: string };
  }) {
    const { boardFavorites } = await database.R({
      location: "board-favorites" + QUERY_BUILDER(props.query),
    });
    return { boardFavorites: boardFavorites as TBoardFavorite[] };
  }

  /**
   * CBoardFavorite API
   * @description 보드 즐겨찾기 추가 API
   * @version 1.0.0
   * @auth user
   */
  async function CBoardFavorite(props: {
    data: { board: string; school: string };
  }) {
    const { boardFavorite } = await database.C({
      location: "board-favorites",
      data: props.data,
    });
    return { boardFavorite: boardFavorite as TBoardFavorite };
  }

  /**
   * DBoardFavorite API
   * @description 보드 즐겨찾기 삭제 API (보드 ID로)
   * @version 1.0.0
   * @auth user
   */
  async function DBoardFavoriteByBoard(props: {
    params: { boardId: string };
  }) {
    return await database.D({
      location: `board-favorites/board/${props.params.boardId}`,
    });
  }

  /**
   * ##########################################################################
   * Post API
   * ##########################################################################
   */

  /**
   * CPost API
   * @description 게시글 생성 API
   * @version 1.0.0
   * @auth user
   */
  async function CPost(props: {
    data: {
      board: string;
      title: string;
      content: string;
      postType?: string;
      category?: string;
      attachments?: TPostAttachment[];
      permissionRead?: TBoardMembers;
      surveys?: TSurvey[];
      isDraft?: boolean;
    };
  }) {
    const { post } = await database.C({
      location: "posts",
      data: props.data,
    });
    return { post: post as TPost };
  }

  /**
   * RPosts API
   * @description 게시글 목록 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RPosts(props: {
    query: {
      board: string;
      limit?: number;
      before?: string;
    };
  }) {
    const { posts, board } = await database.R({
      location: "posts" + QUERY_BUILDER(props.query),
    });
    return { posts: posts as TPost[], board: board as TBoard };
  }

  /**
   * RPostUnreadCount API
   * @description 보드별 안 읽은 공개 게시글 수
   */
  async function RPostUnreadCount(props: { query: { board: string } }) {
    const { count } = await database.R({
      location: "posts/unread-count" + QUERY_BUILDER(props.query),
    });
    return { count: (count as number) || 0 };
  }

  /**
   * RPost API
   * @description 게시글 상세 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RPost(props: {
    params: { _id: string };
    query?: {
      merge?: "true";
      userId?: string;
      filters?: string;
      skipRead?: "true";
    };
  }) {
    const { post, board } = await database.R({
      location:
        `posts/${props.params._id}` +
        (props.query ? QUERY_BUILDER(props.query) : ""),
    });
    return { post: post as TPost & { _mergeApplied?: boolean }, board: board as TBoard };
  }

  /**
   * UPost API
   * @description 게시글 수정 API
   * @version 1.0.0
   * @auth user
   */
  async function UPost(props: {
    params: { _id: string };
    data: TPostUpdateData;
  }) {
    const { post } = await database.U({
      location: `posts/${props.params._id}`,
      data: props.data,
    });
    return { post: post as TPost };
  }

  /**
   * UPostPin API
   * @description 게시글 고정/해제 API
   * @version 1.0.0
   * @auth admin|manager
   */
  async function UPostPin(props: {
    params: { _id: string };
    data: { isPinned: boolean };
  }) {
    const { post } = await database.U({
      location: `posts/${props.params._id}/pin`,
      data: props.data,
    });
    return { post: post as TPost };
  }

  /**
   * RPostReaders API
   * @description 게시글 열람 대상 사용자 목록 조회 API
   * @version 2.0.0
   */
  async function RPostReaders(props: {
    params: { _id: string };
  }) {
    const { users } = await database.R({
      location: `posts/${props.params._id}/readers`,
    });
    return {
      users: users as { user: string; userId: string; userName: string }[],
    };
  }

  /**
   * DPost API
   * @description 게시글 삭제 API
   * @version 1.0.0
   * @auth user
   */
  async function DPost(props: { params: { _id: string } }) {
    return await database.D({
      location: `posts/${props.params._id}`,
    });
  }

  async function DuplicatePost(props: { params: { _id: string } }) {
    const { post } = await database.C({
      location: `posts/${props.params._id}/duplicate`,
      data: {},
    });
    return { post: post as TPost };
  }

  /**
   * SearchPosts API
   * @description 게시물 검색 API (CommandPalette용)
   * @version 1.0.0
   * @auth user
   */
  async function SearchPosts(props: {
    query: { school: string; q: string };
  }) {
    const { posts } = await database.R({
      location: "posts/search" + QUERY_BUILDER(props.query),
    });
    return {
      posts: posts as (TPost & { boardName: string })[],
    };
  }

  /**
   * CUploadPostFile API
   * @description 게시글 첨부파일 업로드 API
   * @version 1.0.0
   * @auth user
   */
  async function CUploadPostFile(props: { data: FormData }) {
    const result = await database.C({
      location: "posts/upload",
      data: props.data,
    });
    return result as {
      fileName: string;
      fileSize: number;
      mimeType: string;
      key: string;
      url: string;
      isImage: boolean;
      viewUrl: string;
      preSignedUrl: string;
      expiryDate: string;
    };
  }

  /**
   * RSignedUrlPostFile API
   * @description 게시글 첨부파일 서명된 URL 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RSignedUrlPostFile(props: {
    query: { key: string; fileName: string; view?: string };
  }) {
    const { preSignedUrl, expiryDate } = await database.R({
      location: "posts/file/signed" + QUERY_BUILDER(props.query),
    });
    return {
      preSignedUrl: preSignedUrl as string,
      expiryDate: expiryDate as string | undefined,
    };
  }

  /**
   * RPostOgMeta API
   * @description 링크 OG 메타데이터 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RPostOgMeta(props: { query: { url: string } }) {
    const result = await database.R({
      location: "posts/og-meta" + QUERY_BUILDER(props.query),
    });
    return result as {
      ogTitle: string;
      ogDescription: string;
      ogImage: string;
    };
  }

  /**
   * ##########################################################################
   * SurveyResponse API
   * ##########################################################################
   */

  /**
   * CSurveyResponse API
   * @description 설문 응답 제출 API
   * @version 1.0.0
   * @auth user
   */
  async function CSurveyResponse(props: {
    data: {
      post: string;
      surveyId: string;
      answers: TSurveyAnswer[];
    };
  }) {
    const { surveyResponse } = await database.C({
      location: "survey-responses",
      data: props.data,
    });
    return { surveyResponse: surveyResponse as TSurveyResponse };
  }

  /**
   * RSurveyResponseMy API
   * @description 내 설문 응답 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RSurveyResponseMy(props: {
    query: { post: string; surveyId: string };
  }) {
    const { surveyResponse } = await database.R({
      location: "survey-responses/my" + QUERY_BUILDER(props.query),
    });
    return { surveyResponse: surveyResponse as TSurveyResponse | null };
  }

  /**
   * RSurveyResponses API
   * @description 설문 응답 전체 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RSurveyResponses(props: {
    query: { post: string; surveyId: string };
  }) {
    const { surveyResponses } = await database.R({
      location: "survey-responses" + QUERY_BUILDER(props.query),
    });
    return { surveyResponses: surveyResponses as TSurveyResponse[] };
  }

  /**
   * RSurveyStats API
   * @description 설문 통계 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RSurveyStats(props: {
    query: { post: string; surveyId: string };
  }) {
    const { stats } = await database.R({
      location: "survey-responses/stats" + QUERY_BUILDER(props.query),
    });
    return { stats: stats as TSurveyStats };
  }

  /**
   * USurveyResponse API
   * @description 설문 응답 수정 API
   * @version 1.0.0
   * @auth user
   */
  async function USurveyResponse(props: {
    params: { _id: string };
    data: { answers: TSurveyAnswer[] };
  }) {
    const { surveyResponse } = await database.U({
      location: `survey-responses/${props.params._id}`,
      data: props.data,
    });
    return { surveyResponse: surveyResponse as TSurveyResponse };
  }

  /**
   * ExportSurveyJSON API
   * @description 설문 JSON 내보내기 API
   * @version 1.0.0
   * @auth user
   */
  async function ExportSurveyJSON(props: {
    params: { postId: string; surveyId: string };
  }) {
    const result = await database.R({
      location: `survey-responses/export/${props.params.postId}/${props.params.surveyId}`,
    });
    return result as TSurveyExportData;
  }

  /**
   * CSurveyFileUpload API
   * @description 설문 파일 업로드 API
   * @version 1.0.0
   * @auth user
   */
  async function CSurveyFileUpload(props: {
    query: { post: string };
    data: FormData;
  }) {
    const result = await database.C({
      location: "survey-responses/upload" + QUERY_BUILDER(props.query),
      data: props.data,
    });
    return result as TSurveyFileInfo;
  }

  /**
   * RSurveyFileSignedUrl API
   * @description 설문 파일 signed URL 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RSurveyFileSignedUrl(props: {
    query: { key: string; fileName: string };
  }) {
    const { preSignedUrl, expiryDate } = await database.R({
      location: "survey-responses/file/signed" + QUERY_BUILDER(props.query),
    });
    return { preSignedUrl: preSignedUrl as string, expiryDate: expiryDate as string };
  }

  /**
   * ##########################################################################
   * Comment API
   * ##########################################################################
   */

  /**
   * CComment API
   * @description 댓글 생성 API
   * @version 1.0.0
   * @auth user
   */
  async function CComment(props: {
    data: {
      post: string;
      content: string;
      parentComment?: string;
    };
  }) {
    const { comment } = await database.C({
      location: "comments",
      data: props.data,
    });
    return { comment };
  }

  /**
   * RComments API
   * @description 댓글 목록 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RComments(props: { query: { post: string } }) {
    const { comments } = await database.R({
      location: "comments" + QUERY_BUILDER(props.query),
    });
    return { comments };
  }

  /**
   * UComment API
   * @description 댓글 수정 API
   * @version 1.0.0
   * @auth user
   */
  async function UComment(props: {
    params: { _id: string };
    data: { content: string };
  }) {
    const { comment } = await database.U({
      location: `comments/${props.params._id}`,
      data: props.data,
    });
    return { comment };
  }

  /**
   * DComment API
   * @description 댓글 삭제 API
   * @version 1.0.0
   * @auth user
   */
  async function DComment(props: { params: { _id: string } }) {
    return await database.D({
      location: `comments/${props.params._id}`,
    });
  }

  /**
   * RCommentCounts API
   * @description 여러 게시글의 댓글 수 일괄 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RCommentCounts(props: { query: { posts: string } }) {
    const { counts } = await database.R({
      location: "comments/counts" + QUERY_BUILDER(props.query),
    });
    return { counts } as { counts: Record<string, number> };
  }

  /**
   * ##########################################################################
   * Chat API
   * ##########################################################################
   */

  /**
   * RChatRooms API
   * @description 채팅방 목록 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RChatRooms(props?: { query?: { archived?: string } }) {
    const { rooms } = await database.R({
      location: "chats/rooms" + QUERY_BUILDER(props?.query),
    });
    return { rooms: rooms as TChatRoom[] };
  }

  /**
   * RChatBoardRooms API
   * @description 내가 참여한 보드 채팅방 목록
   * @version 1.0.0
   * @auth user
   */
  async function RChatBoardRooms(props?: {
    query?: { season?: string; school?: string };
  }) {
    const { rooms } = await database.R({
      location: "chats/board-rooms" + QUERY_BUILDER(props?.query),
    });
    return { rooms: rooms as TChatRoom[] };
  }

  /**
   * RChatRoom API
   * @description 채팅방 상세 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RChatRoom(props: { params: { roomId: string } }) {
    const { room } = await database.R({
      location: `chats/rooms/${props.params.roomId}`,
    });
    return { room: room as TChatRoom };
  }

  /**
   * CChatRoom API
   * @description 채팅방 생성 API
   * @version 1.0.0
   * @auth user
   */
  async function CChatRoom(props: {
    data: {
      type: "direct" | "group";
      participants: {
        user: string;
        userId: string;
        userName: string;
        profile?: string;
      }[];
      name?: string;
    };
  }) {
    const { room, existing } = await database.C({
      location: "chats/rooms",
      data: props.data,
    });
    return {
      room: room as TChatRoom,
      existing: existing as boolean | undefined,
    };
  }

  /**
   * UChatRoom API
   * @description 채팅방 수정 API (그룹 이름/설정 변경)
   * @version 1.0.0
   * @auth user
   */
  async function UChatRoom(props: {
    params: { roomId: string };
    data: { name?: string; settings?: TChatRoomSettings };
  }) {
    const { room } = await database.U({
      location: `chats/rooms/${props.params.roomId}`,
      data: props.data,
    });
    return { room: room as TChatRoom };
  }

  /**
   * DChatRoom API
   * @description 채팅방 나가기/삭제 API
   * @version 1.0.0
   * @auth user
   */
  async function DChatRoom(props: { params: { roomId: string } }) {
    return await database.D({
      location: `chats/rooms/${props.params.roomId}`,
    });
  }

  /**
   * CChatRoomParticipants API
   * @description 채팅방 참가자 추가 API
   * @version 1.0.0
   * @auth user
   */
  async function CChatRoomParticipants(props: {
    params: { roomId: string };
    data: {
      participants: {
        user: string;
        userId: string;
        userName: string;
        profile?: string;
      }[];
    };
  }) {
    const { room } = await database.C({
      location: `chats/rooms/${props.params.roomId}/participants`,
      data: props.data,
    });
    return { room: room as TChatRoom };
  }

  /**
   * DChatRoomParticipant API
   * @description 채팅방 참가자 제거 API (방장 전용)
   * @version 1.0.0
   * @auth user
   */
  async function DChatRoomParticipant(props: {
    params: { roomId: string; participantId: string };
  }) {
    const { room } = await database.D({
      location: `chats/rooms/${props.params.roomId}/participants/${props.params.participantId}`,
    });
    return { room: room as TChatRoom };
  }

  /**
   * RChatMessages API
   * @description 채팅 메시지 목록 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RChatMessages(props: {
    params: { roomId: string };
    query?: { limit?: number; before?: string };
  }) {
    const { messages } = await database.R({
      location:
        `chats/rooms/${props.params.roomId}/messages` +
        QUERY_BUILDER(props.query),
    });
    return { messages: messages as TChatMessage[] };
  }

  /**
   * CChatMessage API
   * @description 채팅 메시지 전송 API
   * @version 1.0.0
   * @auth user
   */
  async function CChatMessage(props: {
    params: { roomId: string };
    data: {
      content: string;
      messageType?: string;
      attachment?: {
        url: string;
        fileName: string;
        fileSize: number;
        mimeType: string;
        key?: string;
      };
    };
  }) {
    const { message } = await database.C({
      location: `chats/rooms/${props.params.roomId}/messages`,
      data: props.data,
    });
    return { message: message as TChatMessage };
  }

  /**
   * UChatMessageReaction API
   * @description 채팅 메시지 이모지 리액션 토글
   */
  async function UChatMessageReaction(props: {
    params: { roomId: string; messageId: string };
    data: { emoji: string };
  }) {
    const { reactions } = await database.U({
      location: `chats/rooms/${props.params.roomId}/messages/${props.params.messageId}/reactions`,
      data: props.data,
    });
    return {
      reactions: reactions as TChatMessage["reactions"],
    };
  }

  /**
   * DChatMessage API
   * @description 채팅 메시지 삭제 API
   * @version 1.0.0
   * @auth user
   */
  async function DChatMessage(props: {
    params: { roomId: string; messageId: string };
  }) {
    return await database.D({
      location: `chats/rooms/${props.params.roomId}/messages/${props.params.messageId}`,
    });
  }

  /**
   * UChatRoomRead API
   * @description 채팅방 읽음 처리 API
   * @version 1.0.0
   * @auth user
   */
  async function UChatRoomRead(props: { params: { roomId: string } }) {
    return await database.U({
      location: `chats/rooms/${props.params.roomId}/read`,
      data: {},
    });
  }

  /**
   * UChatRoomPin API
   * @description 채팅방 고정/고정해제 API
   * @version 1.0.0
   * @auth user
   */
  async function UChatRoomPin(props: { params: { roomId: string } }) {
    const { isPinned } = await database.U({
      location: `chats/rooms/${props.params.roomId}/pin`,
      data: {},
    });
    return { isPinned: isPinned as boolean };
  }

  /**
   * UChatRoomArchive API
   * @description 채팅방 보관/보관해제 API
   * @version 1.0.0
   * @auth user
   */
  async function UChatRoomArchive(props: { params: { roomId: string } }) {
    const { isArchived } = await database.U({
      location: `chats/rooms/${props.params.roomId}/archive`,
      data: {},
    });
    return { isArchived: isArchived as boolean };
  }

  /**
   * RChatUsers API
   * @description 채팅 가능한 사용자 검색 API
   * @version 1.0.0
   * @auth user
   */
  async function RChatUsers(props: {
    query?: { q?: string; sid?: string; seasonId?: string };
  }) {
    const { users } = await database.R({
      location: "chats/users" + QUERY_BUILDER(props.query),
    });
    return { users: users as TChatUser[] };
  }

  /**
   * CChatFileUpload API
   * @description 채팅 파일 업로드 API
   * @version 1.0.0
   * @auth user
   */
  async function CChatFileUpload(props: {
    params: { roomId: string };
    data: FormData;
  }) {
    const result = await database.C({
      location: `chats/rooms/${props.params.roomId}/upload`,
      data: props.data,
    });

    if (!result?.attachment) {
      console.error("[CChatFileUpload] Invalid response:", result);
      throw new Error("파일 업로드에 실패했습니다.");
    }

    return {
      attachment: result.attachment as {
        url: string;
        fileName: string;
        fileSize: number;
        mimeType: string;
        key: string;
      },
    };
  }

  /**
   * RChatFiles API
   * @description 내 채팅 파일 목록 조회 API (개인 저장소)
   * @version 1.0.0
   * @auth user
   */
  async function RChatFiles(props: {
    query?: { fileType?: string; limit?: number; before?: string };
  }) {
    const { files } = await database.R({
      location: "chats/files" + QUERY_BUILDER(props.query),
    });
    return { files: files as TChatFile[] };
  }

  /**
   * DChatFile API
   * @description 채팅 파일 삭제 API
   * @version 1.0.0
   * @auth user
   */
  async function DChatFile(props: { params: { fileId: string } }) {
    return await database.D({
      location: `chats/files/${props.params.fileId}`,
    });
  }

  /**
   * RChatFileSignedUrl API
   * @description 채팅 파일 다운로드용 Signed URL 조회 API
   * @version 1.0.0
   * @auth user
   */
  async function RChatFileSignedUrl(props: { params: { fileId: string } }) {
    const { preSignedUrl, expiryDate } = await database.R({
      location: `chats/files/${props.params.fileId}/signed`,
    });
    return { preSignedUrl: preSignedUrl as string, expiryDate: expiryDate as string };
  }

  /**
   * ##########################################################################
   * Board Chat API
   * ##########################################################################
   */

  /**
   * RBoardChatRoom API
   * @description 보드 전체 채팅방 조회 (없으면 생성 + 참여자 동기화)
   */
  async function RBoardChatRoom(props: { params: { boardId: string } }) {
    const { room } = await database.R({
      location: `boards/${props.params.boardId}/chat/room`,
    });
    return { room: room as TChatRoom };
  }

  /**
   * RBoardChatRooms API
   * @description 보드 채팅방 목록 (전체 + 팀/주제방)
   */
  async function RBoardChatRooms(props: { params: { boardId: string } }) {
    const { rooms } = await database.R({
      location: `boards/${props.params.boardId}/chat/rooms`,
    });
    return { rooms: rooms as TChatRoom[] };
  }

  /**
   * CBoardChatRoom API
   * @description 보드 비공개 팀방 생성
   */
  async function CBoardChatRoom(props: {
    params: { boardId: string };
    data: { name: string; description?: string; memberIds?: string[] };
  }) {
    const { room } = await database.C({
      location: `boards/${props.params.boardId}/chat/rooms`,
      data: props.data,
    });
    return { room: room as TChatRoom };
  }

  /**
   * CBoardChatRoomParticipants API
   * @description 팀방 참여자 추가
   */
  async function CBoardChatRoomParticipants(props: {
    params: { boardId: string; roomId: string };
    data: { memberIds: string[] };
  }) {
    const { room } = await database.C({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/participants`,
      data: props.data,
    });
    return { room: room as TChatRoom };
  }

  /**
   * DBoardChatRoomParticipant API
   * @description 팀방 참여자 제거 / 나가기
   */
  async function DBoardChatRoomParticipant(props: {
    params: { boardId: string; roomId: string; userId: string };
  }) {
    const { room } = await database.D({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/participants/${props.params.userId}`,
    });
    return { room: room as TChatRoom };
  }

  /**
   * UBoardChatRoom API
   * @description 보드 채팅방 이름/설명 수정
   */
  async function UBoardChatRoom(props: {
    params: { boardId: string; roomId: string };
    data: { name?: string; description?: string };
  }) {
    const { room } = await database.U({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}`,
      data: props.data,
    });
    return { room: room as TChatRoom };
  }

  /**
   * DBoardChatRoom API
   * @description 보드 주제방 비활성
   */
  async function DBoardChatRoom(props: {
    params: { boardId: string; roomId: string };
  }) {
    return await database.D({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}`,
    });
  }

  /**
   * RBoardChatMessages API
   * @description 보드 채팅 메시지 목록 조회
   */
  async function RBoardChatMessages(props: {
    params: { boardId: string; roomId: string };
    query?: { limit?: number; before?: string; q?: string };
  }) {
    const { messages } = await database.R({
      location:
        `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/messages` +
        QUERY_BUILDER(props.query),
    });
    return { messages: messages as TChatMessage[] };
  }

  /**
   * CBoardChatMessage API
   * @description 보드 채팅 메시지 전송
   */
  async function CBoardChatMessage(props: {
    params: { boardId: string; roomId: string };
    data: {
      content: string;
      messageType?: "text" | "image" | "file";
      attachment?: {
        url: string;
        fileName: string;
        fileSize: number;
        mimeType: string;
        key?: string;
      };
    };
  }) {
    const { message } = await database.C({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/messages`,
      data: props.data,
    });
    return { message: message as TChatMessage };
  }

  /**
   * UBoardChatMessageReaction API
   * @description 보드 채팅 메시지 이모지 리액션 토글
   */
  async function UBoardChatMessageReaction(props: {
    params: { boardId: string; roomId: string; messageId: string };
    data: { emoji: string };
  }) {
    const { reactions } = await database.U({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/messages/${props.params.messageId}/reactions`,
      data: props.data,
    });
    return {
      reactions: reactions as TChatMessage["reactions"],
    };
  }

  /**
   * UBoardChatMessage API
   * @description 보드 채팅 내 글 메시지 고치기. 공지로 올린 글이면 바뀐 공지도 준다
   */
  async function UBoardChatMessage(props: {
    params: { boardId: string; roomId: string; messageId: string };
    data: { content: string };
  }) {
    const { message, notice } = await database.U({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/messages/${props.params.messageId}`,
      data: props.data,
    });
    return {
      message: message as TChatMessage,
      notice: (notice ?? null) as TChatRoomNotice | null,
    };
  }

  /**
   * UBoardChatRoomNotice API
   * @description 메시지를 보드 채팅방 공지로 올리기 (보드 관리자·작성자)
   */
  async function UBoardChatRoomNotice(props: {
    params: { boardId: string; roomId: string };
    data: { messageId: string };
  }) {
    const { notice } = await database.U({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/notice`,
      data: props.data,
    });
    return { notice: notice as TChatRoomNotice };
  }

  /**
   * DBoardChatRoomNotice API
   * @description 보드 채팅방 공지 내리기 (보드 관리자·작성자)
   */
  async function DBoardChatRoomNotice(props: {
    params: { boardId: string; roomId: string };
  }) {
    return await database.D({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/notice`,
    });
  }

  /**
   * UBoardChatRoomMute API
   * @description 보드 채팅방 알림 끄기/켜기 (나만)
   */
  async function UBoardChatRoomMute(props: {
    params: { boardId: string; roomId: string };
    data: { muted: boolean };
  }) {
    const { isMuted } = await database.U({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/mute`,
      data: props.data,
    });
    return { isMuted: !!isMuted };
  }

  /**
   * DBoardChatMessage API
   * @description 보드 채팅 메시지 삭제 API
   */
  async function DBoardChatMessage(props: {
    params: { boardId: string; roomId: string; messageId: string };
  }) {
    return await database.D({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/messages/${props.params.messageId}`,
    });
  }

  /**
   * UBoardChatRead API
   * @description 보드 채팅 읽음 처리
   */
  async function UBoardChatRead(props: {
    params: { boardId: string; roomId: string };
  }) {
    return await database.U({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/read`,
      data: {},
    });
  }

  /**
   * CBoardChatFileUpload API
   * @description 보드 채팅 파일 업로드
   */
  async function CBoardChatFileUpload(props: {
    params: { boardId: string; roomId: string };
    data: FormData;
  }) {
    const { attachment } = await database.C({
      location: `boards/${props.params.boardId}/chat/rooms/${props.params.roomId}/upload`,
      data: props.data,
    });
    return {
      attachment: attachment as {
        url: string;
        fileName: string;
        fileSize: number;
        mimeType: string;
        key?: string;
      },
    };
  }

  /**
   * ##########################################################################
   * AI Chat API
   * ##########################################################################
   */

  /**
   * RAIChatSettings API
   * @description AI 채팅 설정 조회
   */
  async function RAIChatSettings(props: {
    params: { _id: string };
  }) {
    const { enabled } = await database.R({
      location: `boards/${props.params._id}/ai-chat/settings`,
    });
    return { enabled: enabled as boolean };
  }

  /**
   * RAIChatSessions API
   * @description AI 채팅 세션 목록 조회
   */
  async function RAIChatSessions(props: {
    params: { _id: string };
  }) {
    const { sessions } = await database.R({
      location: `boards/${props.params._id}/ai-chat/sessions`,
    });
    return { sessions: sessions as TAIChatSession[] };
  }

  /**
   * RAIChatMessages API
   * @description AI 채팅 메시지 목록 조회
   */
  async function RAIChatMessages(props: {
    params: { _id: string; sessionId: string };
    query?: { limit?: number; before?: string };
  }) {
    const { messages } = await database.R({
      location:
        `boards/${props.params._id}/ai-chat/sessions/${props.params.sessionId}/messages` +
        QUERY_BUILDER(props.query),
    });
    return { messages: messages as TAIChatMessage[] };
  }

  /**
   * CAIChatMessage API
   * @description AI 채팅 메시지 전송
   */
  async function CAIChatMessage(props: {
    params: { _id: string };
    data: {
      content: string;
      sessionId?: string;
      skill?: string;
      season?: string;
      context?: Record<string, any>;
      autoDetectSkill?: boolean;
    };
  }) {
    const result = await database.C({
      location: `boards/${props.params._id}/ai-chat/messages`,
      data: props.data,
    });
    return result as { messages: TAIChatMessage[] };
  }

  /**
   * ##########################################################################
   * AI API
   * ##########################################################################
   */

  /**
   * RMyAiUsage API
   * @description 로그인 사용자의 오늘 AI Alt 사용량·한도 (1 Alt = 10,000 토큰)
   * @auth user
   */
  async function RMyAiUsage() {
    const result = await database.R({
      location: `ai/usage/me`,
    });
    return result as {
      period: "day";
      usedTokens: number;
      usedAlts: number;
      requests: number;
      limitEnabled: boolean;
      limitAlts: number | null;
      remainingAlts: number | null;
      tokensPerAlt: number;
      limitTokens?: number | null;
      remainingTokens?: number | null;
    };
  }

  /**
   * GenerateGuidelinesTemplate API
   * @description 학기 AI 기본 지침 추천 템플릿을 AI로 생성
   * @auth admin|manager
   */
  async function GenerateGuidelinesTemplate(props: {
    data: { season: string };
  }) {
    const { guidelines } = await database.C({
      location: `ai/syllabus/guidelines-template`,
      data: props.data,
    });
    return { guidelines: guidelines as string };
  }

  /**
   * @auth owner|admin
   */
  async function TestAiApiKey(props: {
    data: {
      apiKey: string;
      aiModel?: string;
      provider?: string;
    };
  }) {
    const { valid, error, errorKind, suggestedModel, models } = await database.C({
      location: `ai/test`,
      data: props.data,
    });
    return {
      valid: valid as boolean,
      error: error as string | undefined,
      errorKind: errorKind as "auth" | "model" | "request" | "unknown" | undefined,
      suggestedModel: suggestedModel as string | undefined,
      models: (models || []) as { name: string; displayName: string }[],
    };
  }

  /**
   * ListAiModels API
   * @description 사용 가능한 AI 모델 목록 조회
   * @version 1.0.0
   * @auth owner|admin
   */
  async function ListAiModels(props: {
    data: {
      apiKey?: string;
      academyId?: string;
      provider?: string;
    };
  }) {
    const { models, error } = await database.C({
      location: `ai/models`,
      data: props.data,
    });
    return {
      models: models as { name: string; displayName: string }[],
      error: error as string | undefined,
    };
  }

  const aiLibraryQs = (query?: {
    school?: string;
    season?: string;
    kind?: string;
    visibility?: string;
  }) => {
    const q = new URLSearchParams();
    if (query?.school) q.set("school", query.school);
    if (query?.season) q.set("season", query.season);
    if (query?.kind) q.set("kind", query.kind);
    if (query?.visibility) q.set("visibility", query.visibility);
    const s = q.toString();
    return s ? `?${s}` : "";
  };

  async function RAiLibrary(props: {
    query: {
      school: string;
      season?: string;
      kind?: "instruction" | "learning";
      visibility?: "school" | "shared" | "personal";
    };
  }) {
    const { items } = await database.R({
      location: `ai/library${aiLibraryQs(props.query)}`,
    });
    return { items: items as TAiLibraryItem[] };
  }

  async function CAiLibraryItem(props: {
    data: {
      school: string;
      season?: string;
      kind?: "instruction" | "learning";
      visibility?: "school" | "shared" | "personal";
      title?: string;
      content?: string;
      skillTags?: string[];
    };
  }) {
    const { item, aiConfig } = await database.C({
      location: `ai/library`,
      data: props.data,
    });
    return {
      item: item as TAiLibraryItem,
      aiConfig: aiConfig as TSchoolAiConfig | undefined,
    };
  }

  async function UAiLibraryItem(props: {
    params: { itemId: string };
    data: {
      school: string;
      season?: string;
      kind?: "instruction" | "learning";
      visibility?: "school" | "shared" | "personal";
      title?: string;
      content?: string;
      skillTags?: string[];
    };
  }) {
    const { item, aiConfig } = await database.U({
      location: `ai/library/${props.params.itemId}`,
      data: props.data,
    });
    return {
      item: item as TAiLibraryItem,
      aiConfig: aiConfig as TSchoolAiConfig | undefined,
    };
  }

  async function DAiLibraryItem(props: {
    params: { itemId: string };
    query: { school: string; season?: string };
  }) {
    await database.D({
      location: `ai/library/${props.params.itemId}${aiLibraryQs(props.query)}`,
    });
    return { success: true as const };
  }

  /**
   * ##########################################################################
   * Alter 사용자 정의 스킬 API. 학교는 서버가 학기로 정한다.
   * ##########################################################################
   */
  async function RAlterSkills(props: { query: { season: string } }) {
    const data = await database.R({
      location: `ai/alter/skills?season=${encodeURIComponent(props.query.season)}`,
    });
    return data as {
      skills: TAlterCustomSkill[];
      tools: { name: string; label: string }[];
      limits: { perUser: number; name: number; when: number; prompt: number; tools: number };
      isStaff: boolean;
    };
  }

  async function CAlterSkill(props: {
    data: TAlterCustomSkillInput & { season: string; visibility: TAlterCustomSkillVisibility };
  }) {
    const { skill } = await database.C({ location: "ai/alter/skills", data: props.data });
    return { skill: skill as TAlterCustomSkill };
  }

  async function UAlterSkill(props: {
    params: { id: string };
    data: TAlterCustomSkillInput & { season: string };
  }) {
    const { skill } = await database.U({
      location: `ai/alter/skills/${props.params.id}`,
      data: props.data,
    });
    return { skill: skill as TAlterCustomSkill };
  }

  async function DAlterSkill(props: { params: { id: string }; query: { season: string } }) {
    await database.D({
      location: `ai/alter/skills/${props.params.id}?season=${encodeURIComponent(props.query.season)}`,
    });
    return { success: true as const };
  }

  async function CAlterSkillPromote(props: { params: { id: string }; data: { season: string } }) {
    const { skill } = await database.C({
      location: `ai/alter/skills/${props.params.id}/promote`,
      data: props.data,
    });
    return { skill: skill as TAlterCustomSkill };
  }

  /** 이전 판으로 되돌린다. 되돌리기 전 내용도 판으로 남는다. */
  async function CAlterSkillRevert(props: {
    params: { id: string };
    data: { season: string; version: string };
  }) {
    const { skill } = await database.C({
      location: `ai/alter/skills/${props.params.id}/revert`,
      data: props.data,
    });
    return { skill: skill as TAlterCustomSkill };
  }

  /** Alter 기억. 본인 것만 다룬다. */
  async function RAlterMemories() {
    const data = await database.R({ location: "ai/alter/memories" });
    return data as { memories: TAlterMemory[]; limits?: { perUser?: number } };
  }

  async function CAlterMemory(props: { data: { content: string; kind: TAlterMemoryKind } }) {
    const { memory } = await database.C({ location: "ai/alter/memories", data: props.data });
    return { memory: memory as TAlterMemory };
  }

  async function UAlterMemory(props: {
    params: { id: string };
    data: { content: string; kind: TAlterMemoryKind };
  }) {
    const { memory } = await database.U({
      location: `ai/alter/memories/${props.params.id}`,
      data: props.data,
    });
    return { memory: memory as TAlterMemory };
  }

  async function DAlterMemory(props: { params: { id: string } }) {
    await database.D({ location: `ai/alter/memories/${props.params.id}` });
    return { success: true as const };
  }

  async function DAlterMemories() {
    const { deleted } = await database.D({ location: "ai/alter/memories" });
    return { deleted: deleted as number };
  }

  /** Alter 예약 실행. 학교는 서버가 학기로 정한다. */
  async function RAlterSchedules(props: { query: { season: string } }) {
    const data = await database.R({ location: "ai/alter/schedules" + QUERY_BUILDER(props.query) });
    return data as { schedules: TAlterSchedule[]; limits?: TAlterScheduleLimits };
  }

  async function CAlterSchedule(props: { data: TAlterScheduleInput }) {
    const { schedule } = await database.C({ location: "ai/alter/schedules", data: props.data });
    return { schedule: schedule as TAlterSchedule };
  }

  async function UAlterSchedule(props: {
    params: { id: string };
    data: TAlterScheduleInput | { enabled: boolean };
  }) {
    const { schedule } = await database.U({
      location: `ai/alter/schedules/${props.params.id}`,
      data: props.data,
    });
    return { schedule: schedule as TAlterSchedule };
  }

  async function DAlterSchedule(props: { params: { id: string } }) {
    await database.D({ location: `ai/alter/schedules/${props.params.id}` });
    return { success: true as const };
  }

  async function CAlterScheduleRun(props: { params: { id: string }; data: { season: string } }) {
    const { schedule } = await database.C({
      location: `ai/alter/schedules/${props.params.id}/run`,
      data: props.data,
    });
    return { schedule: schedule as TAlterSchedule };
  }

  /** 외부 AI 연결(MCP)용 개인 접근 토큰 */
  async function RAlterAccessTokens() {
    const data = await database.R({ location: "ai/alter/access-tokens" });
    return data as {
      tokens: TAlterAccessToken[];
      mcpEnabled: boolean;
      limits: { perUser: number; name: number; days: number };
      tools: { name: string; label: string }[];
    };
  }

  async function CAlterAccessToken(props: { data: { season: string; name: string } }) {
    const { token, item } = await database.C({ location: "ai/alter/access-tokens", data: props.data });
    return { token: token as string, item: item as TAlterAccessToken };
  }

  async function DAlterAccessToken(props: { params: { id: string } }) {
    const { item } = await database.D({ location: `ai/alter/access-tokens/${props.params.id}` });
    return { item: item as TAlterAccessToken };
  }

  /** 학원 소유자가 관리하는 외부 MCP 서버 */
  async function RAlterMcpServers(props: { params: { academyId: string } }) {
    const data = await database.R({ location: `academies/${props.params.academyId}/ai/mcp-servers` });
    return data as { servers: TAlterMcpServer[] };
  }

  async function CAlterMcpServer(props: {
    params: { academyId: string };
    data: { name: string; url: string; token?: string };
  }) {
    const { server } = await database.C({
      location: `academies/${props.params.academyId}/ai/mcp-servers`,
      data: props.data,
    });
    return { server: server as TAlterMcpServer };
  }

  async function UAlterMcpServer(props: {
    params: { academyId: string; id: string };
    data: { enabled?: boolean; allowedTools?: string[]; allowedFields?: Record<string, string[]> };
  }) {
    const { server } = await database.U({
      location: `academies/${props.params.academyId}/ai/mcp-servers/${props.params.id}`,
      data: props.data,
    });
    return { server: server as TAlterMcpServer };
  }

  async function SyncAlterMcpServer(props: { params: { academyId: string; id: string } }) {
    const { server } = await database.C({
      location: `academies/${props.params.academyId}/ai/mcp-servers/${props.params.id}/sync`,
      data: {},
    });
    return { server: server as TAlterMcpServer };
  }

  async function DAlterMcpServer(props: { params: { academyId: string; id: string } }) {
    await database.D({ location: `academies/${props.params.academyId}/ai/mcp-servers/${props.params.id}` });
    return { success: true as const };
  }

  /** 사용자 본인의 외부 서비스 연결(구글 캘린더) */
  async function RAlterConnections() {
    const data = await database.R({ location: "ai/alter/connections" });
    return data as { google: TGoogleCalendarConnection; googleDrive: TGoogleDriveConnection };
  }

  async function CGoogleDriveConnectStart() {
    const { url } = await database.C({ location: "ai/alter/connections/google-drive/start", data: {} });
    return { url: url as string };
  }

  async function DGoogleDriveConnection() {
    await database.D({ location: "ai/alter/connections/google-drive" });
    return { success: true as const };
  }

  /** 구글 파일 고르기 창을 열 값. 토큰은 사용자 본인 것이고 한 시간 안쪽에 만료된다. */
  async function CGoogleDrivePicker() {
    const data = await database.C({ location: "ai/alter/connections/google-drive/picker", data: {} });
    return data as TGoogleDrivePicker;
  }

  async function CGoogleDriveFiles(props: { fileIds: string[] }) {
    const data = await database.C({
      location: "ai/alter/connections/google-drive/files",
      data: { fileIds: props.fileIds },
    });
    return data as { files: TGoogleDriveFile[]; added: number; skipped: number };
  }

  async function DGoogleDriveFile(props: { fileId: string }) {
    const data = await database.D({
      location: `ai/alter/connections/google-drive/files/${encodeURIComponent(props.fileId)}`,
    });
    return data as { files: TGoogleDriveFile[] };
  }

  async function CGoogleConnectStart() {
    const { url } = await database.C({ location: "ai/alter/connections/google/start", data: {} });
    return { url: url as string };
  }

  async function DGoogleConnection() {
    await database.D({ location: "ai/alter/connections/google" });
    return { success: true as const };
  }

  /** Alter 감사 로그. 소유자는 academyId로 학원을 고르고, 관리자는 자기 학원만 본다. */
  async function RAlterAudits(props: { query: { academyId?: string; from?: string; to?: string; traces?: "1" } }) {
    const data = await database.R({ location: "ai/alter/audits" + QUERY_BUILDER(props.query) });
    return data as TAlterAuditView;
  }

  async function CAiLibraryUpload(props: {
    query: { school: string; season?: string };
    data: FormData;
  }) {
    const { item, aiConfig, contentLength, extractWarning } = await database.C({
      location: `ai/library/upload${aiLibraryQs(props.query)}`,
      data: props.data,
    });
    return {
      item: item as TAiLibraryItem,
      aiConfig: aiConfig as TSchoolAiConfig | undefined,
      contentLength: contentLength as number | undefined,
      extractWarning: extractWarning as string | undefined,
    };
  }

  async function RAiLibraryDownload(props: {
    params: { itemId: string };
    query: { school: string; season?: string };
  }) {
    const { url } = await database.R({
      location: `ai/library/${props.params.itemId}/download${aiLibraryQs(
        props.query
      )}`,
    });
    return { url: url as string };
  }

  /**
   * CReminder API
   * @description 리마인더 생성 API
   */
  async function CReminder(props: {
    data: {
      title: string;
      memo?: string;
      reminderTime: string;
    };
  }) {
    const { reminder } = await database.C({
      location: "reminders",
      data: props.data,
    });
    return { reminder };
  }

  /**
   * RUpcomingReminders API
   * @description 다가오는 리마인더 조회 (24시간 이내). all이면 끝내지 않은 내 리마인더 전부(#1224).
   */
  async function RUpcomingReminders(props?: { all?: boolean; done?: boolean }) {
    const range = props?.done ? "?range=done" : props?.all ? "?range=all" : "";
    const { reminders } = await database.R({
      location: `reminders/upcoming${range}`,
    });
    return { reminders: reminders as any[] };
  }

  /**
   * UReminder API
   * @description 리마인더 수정 API
   */
  async function UReminder(props: {
    params: { _id: string };
    data: {
      title?: string;
      memo?: string;
      reminderTime?: string;
    };
  }) {
    const { reminder } = await database.U({
      location: `reminders/${props.params._id}`,
      data: props.data,
    });
    return { reminder };
  }

  /** 리마인더 완료 처리 */
  const UCompleteReminder = async (props: { params: { _id: string } }) =>
    ({ reminder: (await database.U({ location: `reminders/${props.params._id}/complete`, data: {} })).reminder });

  /** 리마인더 완료 되돌리기(#1224) */
  const UReopenReminder = async (props: { params: { _id: string } }) =>
    ({ reminder: (await database.U({ location: `reminders/${props.params._id}/reopen`, data: {} })).reminder });

  /** 리마인더 삭제 */
  const DReminder = async (props: { params: { _id: string } }) => await database.D({ location: `reminders/${props.params._id}` });

  /**
   * ##########################################################################
   * Alt Form API
   * ##########################################################################
   */

  async function CAltForm(props: {
    data: {
      board: string;
      title: string;
      description?: string;
      fields?: TAltFormField[];
      rubrics?: TAltForm["rubrics"];
      approvalGroups?: TAltForm["approvalGroups"];
      settings?: Partial<TAltFormSettings>;
      members?: TAltForm["members"];
      writers?: TAltForm["writers"];
      isDraft?: boolean;
      season?: string;
    };
  }) {
    const { form, sheet } = await database.C({
      location: "alt-forms",
      data: props.data,
    });
    return { form: form as TAltForm, sheet: sheet as TAltSheet };
  }

  async function RAltForms(props: { query: { board: string } }) {
    const { forms } = await database.R({
      location: "alt-forms" + QUERY_BUILDER(props.query),
    });
    return { forms: forms as TAltForm[] };
  }

  async function RAltForm(props: { params: { _id: string } }) {
    const { form } = await database.R({
      location: `alt-forms/${props.params._id}`,
    });
    return { form: form as TAltForm };
  }

  async function CFormAiChatMessage(props: {
    params: { _id: string };
    data: {
      fieldId: string;
      content: string;
      rowId?: string;
      season?: string;
      skill?: "assessment-grade";
      attachments?: Array<{
        kind: "text" | "image";
        name: string;
        key: string;
        mimeType?: string;
      }>;
    };
  }) {
    return (await database.C({
      location: `alt-forms/${props.params._id}/ai-chat/messages`,
      data: props.data,
    })) as {
      messages: TAIChatMessage[];
      session: TAIChatSession;
      summary: TFormAiChatSummary;
      row: TAltSheetRow;
    };
  }

  async function RFormAiChatSessions(props: {
    params: { _id: string };
    query?: { fieldId?: string; row?: string };
  }) {
    const { sessions } = await database.R({
      location:
        `alt-forms/${props.params._id}/ai-chat/sessions` +
        QUERY_BUILDER(props.query),
    });
    return { sessions: sessions as TAIChatSession[] };
  }

  async function RFormAiChatMessages(props: {
    params: { _id: string; sessionId: string };
    query?: { limit?: number };
  }) {
    const { session, messages } = await database.R({
      location:
        `alt-forms/${props.params._id}/ai-chat/sessions/${props.params.sessionId}/messages` +
        QUERY_BUILDER(props.query),
    });
    return {
      session: session as TAIChatSession,
      messages: messages as TAIChatMessage[],
    };
  }

  async function DFormAiChatSession(props: {
    params: { _id: string; sessionId: string };
  }) {
    return await database.D({
      location: `alt-forms/${props.params._id}/ai-chat/sessions/${props.params.sessionId}`,
    });
  }

  /**
   * ##########################################################################
   * Alt Form Favorite API
   * ##########################################################################
   */

  /**
   * CAltFormFavorite API
   * @description 활동(양식) 즐겨찾기 추가 API
   * @version 1.0.0
   * @auth user
   */
  async function CAltFormFavorite(props: {
    data: { form: string; board: string; school: string };
  }) {
    const { altFormFavorite } = await database.C({
      location: "alt-form-favorites",
      data: props.data,
    });
    return { altFormFavorite: altFormFavorite as TAltFormFavorite };
  }

  /**
   * DAltFormFavoriteByForm API
   * @description 활동 즐겨찾기 삭제 API (양식 ID로)
   * @version 1.0.0
   * @auth user
   */
  async function DAltFormFavoriteByForm(props: {
    params: { formId: string };
  }) {
    return await database.D({
      location: `alt-form-favorites/form/${props.params.formId}`,
    });
  }

  async function UAltForm(props: {
    params: { _id: string };
    data: {
      title?: string;
      description?: string;
      fields?: TAltFormField[];
      rubrics?: TAltForm["rubrics"];
      approvalGroups?: TAltForm["approvalGroups"];
      settings?: Partial<TAltFormSettings>;
      members?: TAltForm["members"];
      writers?: TAltForm["writers"];
      isDraft?: boolean;
      season?: string;
    };
  }) {
    const { form } = await database.U({
      location: `alt-forms/${props.params._id}`,
      data: props.data,
    });
    return { form: form as TAltForm };
  }

  async function UAltFormSheetOpened(props: { params: { _id: string } }) {
    const { form, lastOpenedAt } = await database.U({
      location: `alt-forms/${props.params._id}/sheet-opened`,
      data: {},
    });
    return {
      form: form as string,
      lastOpenedAt: lastOpenedAt as string,
    };
  }

  async function DAltForm(props: { params: { _id: string } }) {
    return await database.D({
      location: `alt-forms/${props.params._id}`,
    });
  }

  async function ExportAltForm(props: { params: { _id: string } }) {
    const { formData } = await database.R({
      location: `alt-forms/${props.params._id}/export`,
    });
    return { formData };
  }

  async function ImportAltForm(props: {
    data: { board: string; formData: any; season?: string };
  }) {
    const { form, sheet } = await database.C({
      location: "alt-forms/import",
      data: props.data,
    });
    return { form: form as TAltForm, sheet: sheet as TAltSheet };
  }

  async function DuplicateAltForm(props: {
    params: { _id: string };
    data?: { season?: string };
  }) {
    const { form, sheet } = await database.C({
      location: `alt-forms/${props.params._id}/duplicate`,
      data: props.data || {},
    });
    return { form: form as TAltForm, sheet: sheet as TAltSheet };
  }

  /**
   * ##########################################################################
   * Alt Sheet Row API
   * ##########################################################################
   */

  async function CAltSheetRow(props: { data: TAltSheetRowSaveData }) {
    const { row } = await database.C({
      location: "alt-sheet-rows",
      data: props.data,
    });
    return { row: row as TAltSheetRow };
  }

  async function CAltSheetRowDraft(props: { data: TAltSheetRowSaveData }) {
    const { row } = await database.C({
      location: "alt-sheet-rows/draft",
      data: props.data,
    });
    return { row: row as TAltSheetRow };
  }

  async function RAltSheetRow(props: { params: { _id: string } }) {
    const { row, boardId, formId, formTitle } = await database.R({
      location: `alt-sheet-rows/${props.params._id}`,
    });
    return {
      row: row as TAltSheetRow,
      boardId: boardId as string,
      formId: formId as string | undefined,
      formTitle: formTitle as string | undefined,
    };
  }

  /** ids를 주면 그 행만 (본문 포함) 돌려준다 */
  async function RAltSheetRows(props: {
    query: { form: string; ids?: string; fields?: string };
  }) {
    const { rows } = await database.R({
      location: "alt-sheet-rows" + QUERY_BUILDER(props.query),
    });
    return { rows: rows as TAltSheetRow[] };
  }

  /** 결재 보기 목록 한 쪽 (서버에서 칩 집계·검색·정렬·쪽 나누기) */
  async function RAltSheetRowApprovalList(props: {
    query: {
      form: string;
      inbox: string;
      sort: string;
      skip: number;
      limit: number;
      q?: string;
      textFilters?: string;
      dateFilters?: string;
    };
  }): Promise<TApprovalListPage> {
    const res = await database.R({
      location: "alt-sheet-rows/approval-list" + QUERY_BUILDER(props.query),
    });
    return res as TApprovalListPage;
  }

  async function RAltSheetRowMy(props: { query: { form: string } }) {
    const { rows } = await database.R({
      location: "alt-sheet-rows/my" + QUERY_BUILDER(props.query),
    });
    return { rows: (rows || []) as TAltSheetRow[] };
  }

  async function UAltSheetRow(props: {
    params: { _id: string };
    data: { data: Record<string, any> };
  }) {
    const { row } = await database.U({
      location: `alt-sheet-rows/${props.params._id}`,
      data: props.data,
    });
    return { row: row as TAltSheetRow };
  }

  async function UAltSheetRowAssessment(props: {
    params: { _id: string };
    data: {
      byField?: Record<
        string,
        {
          score?: number | null;
          levelId?: string | null;
          comment?: string | null;
          byRubric?: Record<
            string,
            { levelId?: string | null; comment?: string | null }
          >;
        }
      >;
      final?: {
        comment?: string | null;
      };
      finalize?: boolean;
      unfinalize?: boolean;
    };
  }) {
    const { row, assessment } = await database.U({
      location: `alt-sheet-rows/${props.params._id}/assessment`,
      data: props.data,
    });
    return { row: row as TAltSheetRow, assessment };
  }

  async function DAltSheetRow(props: { params: { _id: string } }) {
    return await database.D({
      location: `alt-sheet-rows/${props.params._id}`,
    });
  }

  async function CAltSheetRowsBulk(props: {
    data: {
      form: string;
      rows: {
        _respondent?: string;
        _respondentId?: string;
        _respondentName?: string;
        data: Record<string, any>;
      }[];
    };
  }) {
    const { rows, created } = await database.C({
      location: "alt-sheet-rows/bulk",
      data: props.data,
    });
    return { rows: rows as TAltSheetRow[], created: created as number };
  }

  async function UAltSheetRowsBulkApprove(props: {
    data: {
      form: string;
      items: { rowId: string; fieldId: string }[];
      status: "approved" | "rejected";
      reason?: string;
    };
  }) {
    const { succeeded, failed } = await database.C({
      location: "alt-sheet-rows/bulk-approve",
      data: props.data,
    });
    return {
      succeeded: (succeeded || []) as {
        rowId: string;
        row: TAltSheetRow;
      }[],
      failed: (failed || []) as { rowId: string; message: string }[],
    };
  }

  async function RAltSheetRowSubmissionStatus(props: {
    query: { form: string };
  }) {
    return await database.R({
      location:
        "alt-sheet-rows/submission-status" + QUERY_BUILDER(props.query),
    });
  }

  async function CAltSheetRowSendReminder(props: {
    data: { form: string; userIds: string[] };
  }) {
    return await database.C({
      location: "alt-sheet-rows/send-reminder",
      data: props.data,
    });
  }

  async function RAltSheetRowCount(props: { query: { form: string } }) {
    const { count } = await database.R({
      location: "alt-sheet-rows/count" + QUERY_BUILDER(props.query),
    });
    return { count: count as number };
  }

  async function RAltSheetRowAvailableCombinations(props: {
    query: { form: string; filters?: Record<string, any> };
  }) {
    const { combinations } = await database.R({
      location:
        "alt-sheet-rows/available-combinations" +
        QUERY_BUILDER(props.query),
    });
    return { combinations };
  }

  async function RAltSheetRowAvailableOptions(props: {
    query: {
      form: string;
      field: string;
      values?: string;
      excludeRow?: string;
    };
  }) {
    const { ready, options } = await database.R({
      location:
        "alt-sheet-rows/available-options" + QUERY_BUILDER(props.query),
    });
    return {
      ready: !!ready,
      options: (Array.isArray(options) ? options : []) as string[],
    };
  }

  async function CAltSheetRowImportCsv(props: {
    data: { form: string; rows: Record<string, any>[] };
  }) {
    const { rows, created } = await database.C({
      location: "alt-sheet-rows/import-csv",
      data: props.data,
    });
    return { rows: rows as TAltSheetRow[], created: created as number };
  }

  async function RAltSheetRowPendingApprovals(props: {
    query: { board: string };
  }) {
    const { items, outgoing, count } = await database.R({
      location:
        "alt-sheet-rows/pending-approvals" + QUERY_BUILDER(props.query),
    });
    type PendingApprovalItem = {
      rowId: string;
      formId: string;
      formTitle: string;
      fieldId: string;
      fieldLabel: string;
      stepLabel?: string;
      respondentName?: string;
      respondentId?: string;
      currentApproverName?: string;
      currentApproverId?: string;
      currentStep?: number;
      totalSteps?: number;
      submittedAt?: string;
      approval?: any;
      rowData?: Record<string, any>;
      fields?: TAltFormField[];
    };
    return {
      items: (items || []) as PendingApprovalItem[],
      outgoing: (outgoing || []) as PendingApprovalItem[],
      count: (count as number) || 0,
    };
  }

  async function RAltSheetRowSchoolTodos(props: {
    query: { school: string; season?: string };
  }) {
    const { items, count } = await database.R({
      location: "alt-sheet-rows/school-todos" + QUERY_BUILDER(props.query),
    });
    return {
      items: (items || []) as {
        kind: "approve" | "grade" | "outgoing" | "unsubmitted";
        boardId: string;
        boardTitle: string;
        formId: string;
        formTitle: string;
        rowId?: string;
        fieldId?: string;
        fieldLabel?: string;
        stepLabel?: string;
        respondentName?: string;
        respondentId?: string;
        currentApproverName?: string;
        currentApproverId?: string;
        currentStep?: number;
        totalSteps?: number;
        progress?: string;
        pendingCount?: number;
        myResponseCount?: number;
        requiredResponseCount?: number | null;
        submittedAt?: string;
        quizMode?: boolean;
        assessmentMode?: boolean;
        closeAt?: string | null;
      }[],
      count: (count as number) || 0,
    };
  }

  /**
   * ##########################################################################
   * Site API (academy public static site)
   * ##########################################################################
   */

  async function RSiteMeta(props: { params: { academyId: string } }) {
    return await database.R({
      location: `sites/${props.params.academyId}/meta`,
    });
  }

  async function USitePublished(props: {
    params: { academyId: string };
    data: { sitePublished: boolean };
  }) {
    return await database.U({
      location: `sites/${props.params.academyId}/published`,
      data: props.data,
    });
  }

  async function RSiteFiles(props: {
    params: { academyId: string };
    query?: { prefix?: string };
  }) {
    return await database.R({
      location:
        `sites/${props.params.academyId}/files` +
        QUERY_BUILDER(props.query || {}),
    });
  }

  async function CSiteMkdir(props: {
    params: { academyId: string };
    data: { path: string };
  }) {
    return await database.C({
      location: `sites/${props.params.academyId}/mkdir`,
      data: props.data,
    });
  }

  async function CSiteUpload(props: {
    params: { academyId: string };
    query: { path: string };
    data: FormData;
  }) {
    return await database.C({
      location:
        `sites/${props.params.academyId}/upload` +
        QUERY_BUILDER(props.query),
      data: props.data,
    });
  }

  async function RSiteContent(props: {
    params: { academyId: string };
    query: { path: string };
  }) {
    return await database.R({
      location:
        `sites/${props.params.academyId}/content` +
        QUERY_BUILDER(props.query),
    });
  }

  async function USiteContent(props: {
    params: { academyId: string };
    data: { path: string; content: string };
  }) {
    return await database.U({
      location: `sites/${props.params.academyId}/content`,
      data: props.data,
    });
  }

  async function USiteMove(props: {
    params: { academyId: string };
    data: { from: string; to: string };
  }) {
    return await database.U({
      location: `sites/${props.params.academyId}/move`,
      data: props.data,
    });
  }

  async function DSiteFiles(props: {
    params: { academyId: string };
    query: { path: string; recursive?: boolean };
  }) {
    return await database.D({
      location:
        `sites/${props.params.academyId}/files` +
        QUERY_BUILDER(props.query),
    });
  }

  async function CSiteImportZip(props: {
    params: { academyId: string };
    data: FormData;
  }) {
    return await database.C({
      location: `sites/${props.params.academyId}/import-zip`,
      data: props.data,
    });
  }

  /**
   * ##########################################################################
   * Platform API (소유자 기본 설정)
   * ##########################################################################
   */

  /**
   * RPlatformSettings API
   * @description 소유자 기본 AI·메일 설정 (비밀값 마스킹)
   * @auth owner
   */
  async function RPlatformSettings() {
    return (await database.R({
      location: `platform/settings`,
    })) as TPlatformSettings;
  }

  /**
   * UPlatformAi API
   * @description 소유자 기본 AI 제공자·키·모델 저장 (`clear: true`면 키 삭제)
   * @auth owner
   */
  async function UPlatformAi(props: {
    data: {
      provider?: "openai" | "anthropic" | "gemini";
      apiKey?: string;
      model?: string;
      clear?: boolean;
    };
  }) {
    const result = await database.U({
      location: `platform/ai`,
      data: props.data,
    });
    return {
      settings: { ai: result.ai, email: result.email } as TPlatformSettings,
      models: (result.models || []) as { name: string; displayName: string }[],
      modelAdjusted: !!result.modelAdjusted,
    };
  }

  /**
   * RPlatformAiModels API
   * @description 저장된 기본 키로 사용 가능한 모델 목록
   * @auth owner
   */
  async function RPlatformAiModels() {
    const { models, error } = await database.R({
      location: `platform/ai/models`,
    });
    return {
      models: (models || []) as { name: string; displayName: string }[],
      error: error as string | undefined,
    };
  }

  /**
   * UPlatformEmailSmtp API
   * @description 소유자 기본 메일 서버 저장 (`clear: true`면 삭제). 비워 둔 항목은 유지
   * @auth owner
   */
  async function UPlatformEmailSmtp(props: {
    data: {
      host?: string;
      port?: number;
      secure?: boolean;
      user?: string;
      pass?: string;
      from?: string;
      clear?: boolean;
    };
  }) {
    return (await database.U({
      location: `platform/email-smtp`,
      data: props.data,
    })) as TPlatformSettings;
  }

  /**
   * CPlatformEmailSmtpTest API
   * @description 소유자 메일로 기본 메일 서버 테스트 1통
   * @auth owner
   */
  async function CPlatformEmailSmtpTest() {
    const { to } = await database.C({
      location: `platform/email-smtp/test`,
      data: {},
    });
    return { to: to as string };
  }

  return {
    PlatformAPI: {
      RPlatformSettings,
      UPlatformAi,
      RPlatformAiModels,
      UPlatformEmailSmtp,
      CPlatformEmailSmtpTest,
    },
    AcademyAPI: {
      CAcademy,
      RAcademy,
      RAcademies,
      UAcademyEmail,
      UAcademyTel,
      UAcademyChatEnabled,
      UAcademyBoardEnabled,
      UAcademySitePublishEnabled,
      UAcademyEmailNotifyEnabled,
      RAcademyEmailSmtp,
      UAcademyEmailSmtpSource,
      UAcademyEmailSmtp,
      UAcademyEmailNotifyTypes,
      CAcademyEmailSmtpTest,
      UAcademyAiEnabled,
      UAcademyAiApiKey,
      RAcademyAiApiKey,
      UAcademyAiKeySource,
      UAcademyAiModel,
      UAcademyAiUsageLimits,
      RAcademyPlans,
      UAcademyPlans,
      UActivateAcademy,
      UInactivateAcademy,
      CAcademyBackup,
      URestoreAcademy,
      RAcademyBackupList,
      RAcademyBackup,
      DAcademyBackup,
      RAcademyDocuments,
      RAcademyDocument,
      DAcademy,
    },
    UserAPI: {
      LoginLocal,
      CPasswordReset,
      UPasswordReset,
      LoginGoogle,
      Logout,
      CUser,
      RUsers,
      RUser,
      RMySelf,
      RUserProfile,
      UUserProfile,
      UUserPassword,
      UUserEmail,
      UUserTel,
      UUserName,
      UUserAuth,
      UUsersActive,
      CGoogleAuth,
      DGoogleAuth,
      CUserSchool,
      UUserSchool,
      DUserSchool,
      DUser,
    },
    SchoolAPI: {
      CSchool,
      RSchools,
      RSchool,
      RSchoolDashboard,
      USchoolFormArchive,
      USchoolLinks,
      USchoolGoalDisplay,
      USchoolFeatureFlags,
      USchoolBoardCreationPermission,
      USchoolBoardNotificationEvents,
      RSchoolAiConfig,
      USchoolAiConfig,
      RSchoolAiLibrary,
      CSchoolAiLibraryItem,
      USchoolAiLibraryItem,
      DSchoolAiLibraryItem,
      CSchoolAiLibraryUpload,
      RSchoolAiLibraryDownload,
      RestoreFormArchive,
      RemoveFormArchive,
      DSchool,
    },
    GoalAPI: {
      RGoalMe,
    },
    CalendarEventAPI: {
      CCalendarEvent,
      RCalendarEvents,
      UCalendarEvent,
      DCalendarEvent,
      SyncCalendarEvents,
    },
    UserCalendarAPI: {
      CUserCalendar,
      RUserCalendars,
      UUserCalendar,
      DUserCalendar,
    },
    SeasonAPI: {
      CSeason,
      RSeasons,
      RSeason,
      RSeasonFormUsage,
      UActivateSeason,
      UInactivateSeason,
      USeasonBasic,
      USeasonPeriod,
      USeasonCredits,
      USeasonClassrooms,
      USeasonSubjects,
      USeasonFormTimetable,
      USeasonFormSyllabus,
      USeasonFormEvaluation,
      USeasonAiSettings,
      CSeasonAiReferenceUpload,
      RSeasonAiReferenceDownload,
      DSeasonAiReference,
      USeasonPermission,
      CSeasonPermissionException,
      DSeasonPermissionException,
      DSeason,
    },
    RegistrationAPI: {
      CRegistration,
      CCopyRegistrations,
      RRegistrations,
      RRegistration,
      URegistration,
      DRegistration,
    },
    SyllabusAPI: {
      CSyllabus,
      RSyllabuses,
      RSyllabusCourseTodos,
      RSyllabus,
      UConfirmSyllabus,
      UCancleConfirmSyllabus,
      USyllabus,
      USyllabusSubject,
      UHideSyllabusFromCalendar,
      UShowSyllabusOnCalendar,
      USyllabusCoverImage,
      DSyllabusCoverImage,
      DSyllabus,
      CSyllabusAltBoard,
      RSyllabusAltBoard,
      USyllabusAltBoardSync,
      LinkSyllabusAltBoard,
      ImportEvaluationFromBoard,
      ImportEvaluationFromCsv,
    },
    EnrollmentAPI: {
      CEnrollment,
      REnrollments,
      REnrollment,
      REnrollmentsWithEvaluation,
      UEvaluation,
      UEnrollmentMemo,
      UHideEnrollmentFromCalendar,
      UShowEnrollmentOnCalendar,
      DEnrollment,
    },
    ArchiveAPI: {
      RArchiveByRegistration,
      UArchiveByRegistration,
      RArchiveBulkLock,
      CArchiveBulkLock,
      UArchiveBulkLock,
      DArchiveBulkLock,
    },
    FormAPI: {
      CForm,
      CCopyForm,
      RForms,
      RForm,
      UForm,
      UArchiveForm,
      URestoreForm,
      DForm,
      UFormPermission,
      CFormPermissionException,
      DFormPermissionException,
    },
    FileAPI: {
      CUploadFileArchive,
      CUploadFileForm,
      RSignedUrlArchive,
      RSignedUrlDocument,
      RSignedUrlBackup,
    },
    NotificationAPI: {
      RNotifications,
      RNotification,
      UCheckNotification,
      DNotification,
      RNotificationSettings,
      UNotificationSettings,
      UBulkCheckNotifications,
      RVapidPublicKey,
      CPushSubscription,
      DPushSubscription,
      CTestPush,
      CTestEmail,
    },
    ReminderAPI: {
      CReminder,
      RUpcomingReminders,
      UReminder,
      UCompleteReminder,
      UReopenReminder,
      DReminder,
    },
    CalendarSettingAPI: {
      RCalendarSettings,
      UCalendarSettings,
    },
    ThemeSettingsAPI: {
      RThemeSettings,
      UThemeSettings,
    },
    BoardAPI: {
      CBoard,
      DuplicateBoard,
      RBoards,
      RBoard,
      UBoard,
      CBoardMemberUser,
      DBoardMemberUser,
      CBoardWriterUser,
      DBoardWriterUser,
      DBoardLeave,
      RBoardMemberList,
      DBoard,
      UBoardCoverImage,
      DBoardCoverImage,
    },
    BoardFavoriteAPI: {
      RBoardFavorites,
      CBoardFavorite,
      DBoardFavoriteByBoard,
    },
    PostAPI: {
      CPost,
      RPosts,
      RPostUnreadCount,
      RPost,
      UPost,
      UPostPin,
      RPostReaders,
      DPost,
      CUploadPostFile,
      RSignedUrlPostFile,
      RPostOgMeta,
      DuplicatePost,
      SearchPosts,
    },
    SurveyResponseAPI: {
      CSurveyResponse,
      RSurveyResponseMy,
      RSurveyResponses,
      RSurveyStats,
      USurveyResponse,
      ExportSurveyJSON,
      CSurveyFileUpload,
      RSurveyFileSignedUrl,
    },
    CommentAPI: {
      CComment,
      RComments,
      RCommentCounts,
      UComment,
      DComment,
    },
    ChatAPI: {
      RChatRooms,
      RChatBoardRooms,
      RChatRoom,
      CChatRoom,
      UChatRoom,
      DChatRoom,
      CChatRoomParticipants,
      DChatRoomParticipant,
      RChatMessages,
      CChatMessage,
      UChatMessageReaction,
      DChatMessage,
      UChatRoomRead,
      UChatRoomPin,
      UChatRoomArchive,
      RChatUsers,
      CChatFileUpload,
      RChatFiles,
      DChatFile,
      RChatFileSignedUrl,
    },
    BoardChatAPI: {
      RBoardChatRoom,
      RBoardChatRooms,
      CBoardChatRoom,
      UBoardChatRoom,
      DBoardChatRoom,
      CBoardChatRoomParticipants,
      DBoardChatRoomParticipant,
      RBoardChatMessages,
      CBoardChatMessage,
      UBoardChatMessageReaction,
      UBoardChatMessage,
      DBoardChatMessage,
      UBoardChatRoomNotice,
      DBoardChatRoomNotice,
      UBoardChatRoomMute,
      UBoardChatRead,
      CBoardChatFileUpload,
    },
    AIChatAPI: {
      RAIChatSettings,
      RAIChatSessions,
      RAIChatMessages,
      CAIChatMessage,
    },
    AIAPI: {
      RMyAiUsage,
      GenerateGuidelinesTemplate,
      TestAiApiKey,
      ListAiModels,
      RAiLibrary,
      CAiLibraryItem,
      UAiLibraryItem,
      DAiLibraryItem,
      CAiLibraryUpload,
      RAiLibraryDownload,
    },
    AlterSkillAPI: {
      RAlterSkills,
      CAlterSkill,
      UAlterSkill,
      DAlterSkill,
      CAlterSkillPromote,
      CAlterSkillRevert,
    },
    AlterAuditAPI: {
      RAlterAudits,
    },
    AlterMemoryAPI: {
      RAlterMemories,
      CAlterMemory,
      UAlterMemory,
      DAlterMemory,
      DAlterMemories,
    },
    AlterScheduleAPI: {
      RAlterSchedules,
      CAlterSchedule,
      UAlterSchedule,
      DAlterSchedule,
      CAlterScheduleRun,
    },

    AlterAccessTokenAPI: {
      RAlterAccessTokens,
      CAlterAccessToken,
      DAlterAccessToken,
    },

    AlterMcpServerAPI: {
      RAlterMcpServers,
      CAlterMcpServer,
      UAlterMcpServer,
      SyncAlterMcpServer,
      DAlterMcpServer,
    },

    AlterConnectionAPI: {
      RAlterConnections,
      CGoogleConnectStart,
      DGoogleConnection,
      CGoogleDriveConnectStart,
      DGoogleDriveConnection,
      CGoogleDrivePicker,
      CGoogleDriveFiles,
      DGoogleDriveFile,
    },

    AltFormAPI: {
      CAltForm,
      RAltForms,
      RAltForm,
      UAltForm,
      UAltFormSheetOpened,
      DAltForm,
      ExportAltForm,
      ImportAltForm,
      DuplicateAltForm,
      CFormAiChatMessage,
      RFormAiChatSessions,
      RFormAiChatMessages,
      DFormAiChatSession,
    },
    AltFormFavoriteAPI: {
      CAltFormFavorite,
      DAltFormFavoriteByForm,
    },
    AltSheetRowAPI: {
      CAltSheetRow,
      CAltSheetRowDraft,
      RAltSheetRow,
      RAltSheetRows,
      RAltSheetRowMy,
      UAltSheetRow,
      UAltSheetRowAssessment,
      DAltSheetRow,
      CAltSheetRowsBulk,
      UAltSheetRowsBulkApprove,
      RAltSheetRowSubmissionStatus,
      CAltSheetRowSendReminder,
      RAltSheetRowCount,
      RAltSheetRowAvailableCombinations,
      RAltSheetRowAvailableOptions,
      CAltSheetRowImportCsv,
      RAltSheetRowPendingApprovals,
      RAltSheetRowApprovalList,
      RAltSheetRowSchoolTodos,
    },
    SiteAPI: {
      RSiteMeta,
      USitePublished,
      RSiteFiles,
      CSiteMkdir,
      CSiteUpload,
      RSiteContent,
      USiteContent,
      USiteMove,
      DSiteFiles,
      CSiteImportZip,
    },
  };
}
