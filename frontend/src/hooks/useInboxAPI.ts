/**
 * @file Alter 요청함 API(개인 AI에 초안 맡기기). useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";
import {
  TInboxOverview,
  TInboxPreview,
  TInboxRequest,
  TInboxRequestPage,
  TInboxSetting,
} from "types/alterInbox";

export default function useInboxAPI() {
  const database = useDatabase();

  /** 요청함 상태·내 설정·최근 요청(이 학기) */
  async function RInbox(season?: string) {
    const query = season ? `?season=${encodeURIComponent(season)}` : "";
    return (await database.R({ location: `ai/alter/inbox${query}` })) as TInboxOverview;
  }

  /** 켜기·웹훅 주소와 키(키는 새로 넣을 때만) */
  async function UInboxSetting(data: {
    enabled?: boolean;
    emailNotify?: boolean;
    webhookUrl?: string;
    webhookKey?: string;
    clearWebhook?: boolean;
  }) {
    const result = await database.U({ location: "ai/alter/inbox/setting", data });
    return result.setting as TInboxSetting;
  }

  /** 밖으로 나갈 요청 글 미리보기 */
  async function RHandoffPreview(messageId: string) {
    return (await database.R({
      location: `ai/alter/inbox/handoff/${encodeURIComponent(messageId)}`,
    })) as TInboxPreview;
  }

  /** 미리 본 요청을 요청함에 넣기 */
  async function CHandoff(messageId: string, fingerprint: string) {
    const result = await database.C({
      location: `ai/alter/inbox/handoff/${encodeURIComponent(messageId)}`,
      data: { fingerprint },
    });
    return result as { request: TInboxRequest; version: number };
  }

  /** 맡긴 요청 거두기 */
  async function CCancelInbox(requestId: string) {
    const result = await database.C({
      location: `ai/alter/inbox/requests/${encodeURIComponent(requestId)}/cancel`,
      data: {},
    });
    return result.request as TInboxRequest;
  }

  /** 요청 한 건 페이지(로그인 없음): 가린 요청 글 */
  async function RInboxPage(token: string) {
    return (await database.R({
      location: `ai/inbox-page/${encodeURIComponent(token)}`,
    })) as TInboxRequestPage;
  }

  /** 요청 한 건 페이지에서 초안 돌려주기 */
  async function CInboxPage(
    token: string,
    data: { title?: string; content?: string; json?: string; from?: string; idempotencyKey: string },
  ) {
    return (await database.C({
      location: `ai/inbox-page/${encodeURIComponent(token)}`,
      data,
    })) as { summary: string; duplicate?: boolean };
  }

  return { RInbox, UInboxSetting, RHandoffPreview, CHandoff, CCancelInbox, RInboxPage, CInboxPage };
}
