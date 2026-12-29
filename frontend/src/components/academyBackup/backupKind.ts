import i18n from "i18n";
import { BACKUP_MODELS } from "utils/backupModels";

export type TBackupKind = (typeof BACKUP_MODELS)[number];

export const isBackupKind = (value: string): value is TBackupKind => BACKUP_MODELS.some((kind) => kind === value);

/** 데이터 종류의 이름(「사용자」 등). 모르는 종류는 적힌 그대로 보인다. */
export const backupKindName = (kind: string): string => (isBackupKind(kind) ? i18n.t(`admin:backup.desc.${kind}`) : kind);

/** 백업 파일의 이름(「users.json」, 「users (1).json」)에서 읽은 종류. 알 수 없으면 null. */
export const kindOfFileName = (name: string): TBackupKind | null => {
  const kind = /^([a-z]+)\b.*\.json$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  return isBackupKind(kind) ? kind : null;
};
