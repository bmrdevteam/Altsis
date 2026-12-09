/** 사용자 본인의 외부 서비스 연결(구글 캘린더) 상태. 토큰은 서버에만 있다. */
export type TGoogleCalendarConnection = {
  provider: "google_calendar";
  /** 학원 소유자가 켰는가 */
  enabled: boolean;
  /** 서버에 구글 연결 설정과 암호화 키가 있는가 */
  configured: boolean;
  connected: boolean;
  accountEmail?: string;
  connectedAt?: string | null;
  lastUsedAt?: string | null;
};
