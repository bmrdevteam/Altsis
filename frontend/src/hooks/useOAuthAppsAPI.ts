/**
 * @file 외부 AI 앱 로그인(MCP OAuth)의 동의와 연결된 앱 API.
 * useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";
import { TAlterOAuthApp, TOAuthConsentInfo } from "types/alterOAuthApps";

export default function useOAuthAppsAPI() {
  const database = useDatabase();

  /** 동의 화면 정보. request는 앱이 보낸 서명된 요청(10분). */
  async function RConsent(request: string) {
    const data = await database.R({
      location: `oauth/consent?request=${encodeURIComponent(request)}`,
    });
    return data as TOAuthConsentInfo;
  }

  /** 허용·거절. 돌아갈 앱 주소를 받는다. */
  async function CConsent(data: {
    request: string;
    season?: string;
    approve: boolean;
  }) {
    const result = await database.C({ location: "oauth/consent", data });
    return result as { redirect: string };
  }

  /** 내가 연결한 AI 앱 */
  async function ROAuthApps() {
    const data = await database.R({ location: "ai/alter/oauth-apps" });
    return {
      apps: (data?.apps || []) as TAlterOAuthApp[],
      limits: data?.limits as
        | { perUser: number; grantDays: number; refreshDays: number }
        | undefined,
    };
  }

  /** 연결 끊기 */
  async function DOAuthApp(id: string) {
    const data = await database.D({ location: `ai/alter/oauth-apps/${id}` });
    return data as { item: TAlterOAuthApp };
  }

  return { RConsent, CConsent, ROAuthApps, DOAuthApp };
}
