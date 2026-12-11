/** 구글이 돌려보낸 뒤 주소의 google=… 값(과 드라이브면 service=drive)을 사용자에게 보일 문구로. */
export function googleReturnMessage(
  value: string | null | undefined,
  service?: string | null,
): { kind: "notice" | "error"; text: string } | null {
  const drive = service === "drive";
  // 어느 서비스인지 모를 때(만료된 요청 등)는 서비스 이름 없이 말한다.
  const label = drive ? "구글 드라이브" : service === "calendar" ? "구글 캘린더" : "구글";
  const labelObj = label === "구글" ? "구글 계정을" : `${label}를`;
  switch (value) {
    case null:
    case undefined:
    case "":
      return null;
    case "connected":
      return {
        kind: "notice",
        text: drive
          ? "구글 드라이브를 연결했습니다. 「파일 고르기」로 Alter가 읽을 파일을 골라 주세요."
          : "구글 캘린더를 연결했습니다.",
      };
    case "denied":
      return { kind: "error", text: "구글에서 연결을 허락하지 않아 연결하지 않았습니다." };
    case "scope":
      return {
        kind: "error",
        text: drive
          ? "고른 파일 권한에 동의하지 않아 연결하지 않았습니다. 다시 연결하면서 드라이브 권한을 체크해 주세요."
          : "캘린더 일정 권한에 동의하지 않아 연결하지 않았습니다. 다시 연결하면서 일정 권한을 체크해 주세요.",
      };
    case "state":
      return {
        kind: "error",
        text: "연결 요청이 만료되었거나 이미 쓰였습니다. 다시 연결해 주세요.",
      };
    case "browser":
      return {
        kind: "error",
        text: "연결을 시작한 브라우저에서 돌아오지 않아 연결하지 않았습니다. 이 브라우저에서 다시 연결해 주세요.",
      };
    case "disabled":
      return { kind: "error", text: `이 학원은 ${label} 연결이 꺼져 있습니다.` };
    default:
      return { kind: "error", text: `${labelObj} 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.` };
  }
}

type TGoogleReturnStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const GOOGLE_RETURN_KEY = "alter:googleReturn";
/** 돌아온 직후 화면이 다시 그려지는 동안만 살아 있으면 된다. */
export const GOOGLE_RETURN_TTL_MS = 10_000;

const sessionStore = (): TGoogleReturnStore | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/**
 * 구글에서 돌아온 결과 문구. 주소에 값이 있으면 그 값으로 만들고 잠깐 보관한다.
 * 첫 로드에서 설정 화면이 두 번 그려지는데, 첫 화면이 주소에서 값을 지우면 다시 그려진 화면에는
 * 값이 없어 문구가 사라진다. 보관해 둔 값이 방금 것이면 그 문구를 다시 돌려준다.
 * 보관하는 것은 주소의 값(google, service)뿐이고, 문구는 매번 googleReturnMessage 로 만든다.
 */
export function takeGoogleReturn(
  value: string | null | undefined,
  service?: string | null,
  now: number = Date.now(),
  store: TGoogleReturnStore | null = sessionStore(),
): { kind: "notice" | "error"; text: string } | null {
  const fromUrl = googleReturnMessage(value, service);
  try {
    if (fromUrl) {
      store?.setItem(
        GOOGLE_RETURN_KEY,
        JSON.stringify({ value, service: service || "", at: now }),
      );
      return fromUrl;
    }
    const raw = store?.getItem(GOOGLE_RETURN_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    const age = now - Number(saved?.at);
    if (!(age >= 0 && age <= GOOGLE_RETURN_TTL_MS)) {
      store?.removeItem(GOOGLE_RETURN_KEY);
      return null;
    }
    return googleReturnMessage(
      typeof saved.value === "string" ? saved.value : "",
      typeof saved.service === "string" ? saved.service : "",
    );
  } catch {
    // 저장소를 못 쓰는 브라우저에서도 주소로 온 문구는 보여 준다.
    return fromUrl;
  }
}

/** 파일 형식을 사람이 읽는 이름으로. */
export function driveFileKind(mimeType: string): string {
  switch (mimeType) {
    case "application/vnd.google-apps.document":
      return "구글 문서";
    case "application/vnd.google-apps.spreadsheet":
      return "구글 시트";
    case "application/vnd.google-apps.presentation":
      return "구글 프레젠테이션";
    default:
      if (mimeType.startsWith("text/")) return "텍스트";
      if (mimeType === "application/pdf") return "PDF";
      return "기타";
  }
}

/** 연결 카드 아래 한 줄. */
export function connectionDetail(input: {
  accountEmail?: string;
  connectedAt?: string | null;
  lastUsedAt?: string | null;
}): string {
  const day = (value?: string | null) =>
    value ? new Date(value).toLocaleDateString("ko-KR") : "";
  const parts = [
    input.accountEmail ? `계정 ${input.accountEmail}` : "",
    input.connectedAt ? `연결 ${day(input.connectedAt)}` : "",
    input.lastUsedAt ? `마지막 사용 ${day(input.lastUsedAt)}` : "",
  ].filter(Boolean);
  return parts.join(" · ");
}
