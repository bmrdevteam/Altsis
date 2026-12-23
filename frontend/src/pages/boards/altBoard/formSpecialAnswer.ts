import i18n from "i18n";
import type {
  TFormImageAnswer,
  TFormLocationAnswer,
} from "types/altForm";

/** 서명·손그림 응답값으로 쓸 수 있는 모양인지 (키와 파일 이름이 있어야 함) */
export const isFormImageAnswer = (value: unknown): value is TFormImageAnswer =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  typeof (value as TFormImageAnswer).key === "string" &&
  !!(value as TFormImageAnswer).key.trim() &&
  typeof (value as TFormImageAnswer).originalName === "string";

const LAT_LIMIT = 90;
const LNG_LIMIT = 180;

/** 위치 응답값으로 쓸 수 있는 모양인지 (위도·경도가 범위 안의 수) */
export const isFormLocationAnswer = (
  value: unknown
): value is TFormLocationAnswer => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const { lat, lng } = value as TFormLocationAnswer;
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= LAT_LIMIT &&
    Math.abs(lng) <= LNG_LIMIT
  );
};

/** 지도 좌표를 소수 5자리(약 1m)로 줄인다 */
export const roundCoord = (n: number): number => Math.round(n * 1e5) / 1e5;

export const formatCoords = ({ lat, lng }: TFormLocationAnswer): string =>
  `${roundCoord(lat).toFixed(5)}, ${roundCoord(lng).toFixed(5)}`;

/** 시트·목록 한 줄 표시: "장소 이름 (위도, 경도)" 또는 좌표만 */
export const formatLocationAnswer = (value: unknown): string => {
  if (!isFormLocationAnswer(value)) return "";
  const label = String(value.label ?? "").trim();
  const coords = formatCoords(value);
  return label ? `${label} (${coords})` : coords;
};

/** 응답자가 새 탭에서 확인할 OpenStreetMap 주소 */
export const osmViewUrl = (value: TFormLocationAnswer, zoom = 17): string => {
  const lat = roundCoord(value.lat);
  const lng = roundCoord(value.lng);
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=${zoom}/${lat}/${lng}`;
};

const formatKoDateTime = (iso?: string): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/** 시트·목록 한 줄 표시: 서명은 "서명함 · 시각", 손그림은 "그림 제출" */
export const formatImageAnswer = (
  type: string | undefined,
  value: unknown
): string => {
  if (!isFormImageAnswer(value)) return "";
  if (type === "signature") {
    const when = formatKoDateTime(value.signedAt);
    return when ? i18n.t("forms:image.signedAt", { when }) : i18n.t("forms:image.signed");
  }
  return i18n.t("forms:image.drawingSubmitted");
};

/** 서명·손그림·위치 항목의 한 줄 표시. 해당 유형이 아니면 null */
export const formatSpecialAnswer = (
  type: string | undefined,
  value: unknown
): string | null => {
  if (type === "signature" || type === "drawing") {
    return formatImageAnswer(type, value);
  }
  if (type === "location") return formatLocationAnswer(value);
  return null;
};

/** 서명·손그림·위치 항목에 답했는지. 해당 유형이 아니면 null */
export const isSpecialAnswerFilled = (
  type: string | undefined,
  value: unknown
): boolean | null => {
  if (type === "signature" || type === "drawing") {
    return isFormImageAnswer(value);
  }
  if (type === "location") return isFormLocationAnswer(value);
  return null;
};
