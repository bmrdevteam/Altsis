/**
 * 아카데미 Alter 기능 스위치 목록. 화면에는 아이콘·이름·스위치만 두고, 긴 설명은 안내 아이콘에 넣는다.
 * 켜고 끌 때의 확인 문구는 동작을 바꾸므로 그대로 유지한다.
 */
import i18n from "i18n";

export type TAlterFeatureField =
  | "alterSchedulesEnabled"
  | "alterEventTriggersEnabled"
  | "alterMcpEnabled"
  | "alterStudentModeEnabled"
  | "alterDmEnabled"
  | "alterGoogleCalendarEnabled"
  | "alterGoogleDriveEnabled"
  | "alterExternalMcpEnabled"
  | "webSearchEnabled"
  | "imageGenEnabled";

export type TAlterFeature = {
  field: TAlterFeatureField;
  label: string;
  /** assets/svg 아이콘 이름 */
  icon: string;
  /** 안내 아이콘에 들어갈 설명 */
  hint: string;
  confirmOn: string;
  confirmOff: string;
  /** 소유자 화면에서만 보인다(외부 MCP 서버 관리와 함께). */
  ownerOnly?: boolean;
};

type TFeatureKey =
  | "schedules"
  | "events"
  | "mcp"
  | "student"
  | "dm"
  | "gcal"
  | "gdrive"
  | "externalMcp"
  | "webSearch"
  | "imageGen";

/** 글은 키만 두고 읽을 때 사전에서 찾는다(파일을 읽을 때 언어가 굳지 않게). */
const feature = (
  field: TAlterFeatureField,
  key: TFeatureKey,
  icon: string,
  ownerOnly?: boolean,
): TAlterFeature => ({
  field,
  icon,
  ownerOnly,
  get label() {
    return i18n.t(`owner:ai.feature.${key}.label` as const);
  },
  get hint() {
    return i18n.t(`owner:ai.feature.${key}.hint` as const);
  },
  get confirmOn() {
    return i18n.t(`owner:ai.feature.${key}.confirmOn` as const);
  },
  get confirmOff() {
    return i18n.t(`owner:ai.feature.${key}.confirmOff` as const);
  },
});

export const ALTER_FEATURES: TAlterFeature[] = [
  feature("alterSchedulesEnabled", "schedules", "time"),
  feature("alterEventTriggersEnabled", "events", "notification"),
  feature("alterMcpEnabled", "mcp", "link"),
  feature("alterStudentModeEnabled", "student", "user"),
  feature("alterDmEnabled", "dm", "send"),
  feature("alterGoogleCalendarEnabled", "gcal", "calender"),
  feature("alterGoogleDriveEnabled", "gdrive", "file"),
  feature("alterExternalMcpEnabled", "externalMcp", "app", true),
  feature("webSearchEnabled", "webSearch", "search"),
  feature("imageGenEnabled", "imageGen", "image"),
];

/** 화면에 보일 기능. 외부 MCP 서버는 소유자 화면에서만. */
export const visibleAlterFeatures = (showOwnerOnly: boolean) =>
  ALTER_FEATURES.filter((feature) => showOwnerOnly || !feature.ownerOnly);

/** 켜진 기능 수(요약 배지용). */
export const countEnabledFeatures = (
  academy: Partial<Record<TAlterFeatureField, unknown>> | null | undefined,
  features: TAlterFeature[],
) => features.filter((feature) => academy?.[feature.field] === true).length;
