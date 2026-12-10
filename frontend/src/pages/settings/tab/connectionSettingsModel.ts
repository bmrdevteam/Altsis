/** 구글이 돌려보낸 뒤 주소의 google=… 값을 사용자에게 보일 문구로. */
export function googleReturnMessage(
  value: string | null | undefined,
): { kind: "notice" | "error"; text: string } | null {
  switch (value) {
    case null:
    case undefined:
    case "":
      return null;
    case "connected":
      return { kind: "notice", text: "구글 캘린더를 연결했습니다." };
    case "denied":
      return { kind: "error", text: "구글에서 연결을 허락하지 않아 연결하지 않았습니다." };
    case "scope":
      return {
        kind: "error",
        text: "캘린더 일정 권한에 동의하지 않아 연결하지 않았습니다. 다시 연결하면서 일정 권한을 체크해 주세요.",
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
      return { kind: "error", text: "이 학원은 구글 캘린더 연결이 꺼져 있습니다." };
    default:
      return { kind: "error", text: "구글 캘린더를 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." };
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
