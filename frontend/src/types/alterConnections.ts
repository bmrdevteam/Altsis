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

/** 사용자가 파일 고르기 창에서 고른 구글 드라이브 파일. Alter는 이것만 읽는다. */
export type TGoogleDriveFile = {
  fileId: string;
  name: string;
  mimeType: string;
  /** Alter가 글을 읽을 수 있는 형식인가(구글 문서·시트·프레젠테이션, 텍스트) */
  readable: boolean;
  addedAt?: string | null;
};

/** 사용자 본인의 구글 드라이브 연결 상태. */
export type TGoogleDriveConnection = {
  provider: "google_drive";
  enabled: boolean;
  /** 서버에 구글 연결 설정, 암호화 키, 파일 고르기 창 설정이 있는가 */
  configured: boolean;
  connected: boolean;
  accountEmail?: string;
  connectedAt?: string | null;
  lastUsedAt?: string | null;
  files: TGoogleDriveFile[];
  fileLimit: number;
};

/** 파일 고르기 창을 열 값. */
export type TGoogleDrivePicker = {
  accessToken: string;
  apiKey: string;
  appId: string;
  expiresAt?: string;
};
