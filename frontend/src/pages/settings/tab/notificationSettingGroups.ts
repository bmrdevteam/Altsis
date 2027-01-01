/** 개인 알림 설정(설정 > 알림)의 유형 묶음. 이름·설명은 그릴 때 사전(settings:notification.*)에서 찾는다. */
import i18n from "i18n";
import { isParentAccount, TDutyUser } from "utils/duty";

/** 켜고 끄는 알림 유형(TNotificationSettings의 키 가운데 토글 줄로 보이는 것) */
export type SettingKey =
  | "soundEnabled"
  | "classInvitation"
  | "classCancellation"
  | "classApproval"
  | "classApprovalCancel"
  | "scheduleStart"
  | "reminder"
  | "newPost"
  | "boardInvitation"
  | "altFormApprovalRequest"
  | "altFormApprovalResult"
  | "formDeadline"
  | "chatMessage";

export type SettingItem = { key: SettingKey };

type GroupId = "class" | "schedule" | "board" | "altForm" | "chat";

export const settingLabel = (key: SettingKey) => i18n.t(`settings:notification.item.${key}.label` as const);
export const settingDescription = (key: SettingKey) =>
  i18n.t(`settings:notification.item.${key}.description` as const);
export const groupTitle = (id: GroupId) => i18n.t(`settings:notification.group.${id}` as const);

const group = (id: GroupId, keys: SettingKey[]) => ({ id, items: keys.map((key): SettingItem => ({ key })) });

const TYPE_GROUPS = [
  group("class", ["classInvitation", "classCancellation", "classApproval", "classApprovalCancel"]),
  group("schedule", ["scheduleStart", "reminder"]),
  group("board", ["newPost", "boardInvitation"]),
  group("altForm", ["altFormApprovalRequest", "altFormApprovalResult", "formDeadline"]),
  group("chat", ["chatMessage"]),
];

/** 이 계정에 보일 묶음. 학부모 전용 계정은 수업을 맡거나 듣지 않아 수업 알림이 가지 않는다. */
export const typeGroupsFor = (user: TDutyUser) =>
  isParentAccount(user) ? TYPE_GROUPS.filter(({ id }) => id !== "class") : TYPE_GROUPS;
