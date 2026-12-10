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
