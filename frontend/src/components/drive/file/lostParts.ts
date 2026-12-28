/** 편집기로 저장하면 이 파일에서 사라지는 것. 미리 알려 주고, 저장할 때 버전 기록에 적는다(「종류:개수」). */
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import { openHwp } from "components/hwp/hwpPages";
import { LOST_KINDS, lostInXlsx } from "components/sheetBook/xlsxLost";
import type { TFileMode } from "../driveKinds";

const DOCUMENT_KINDS = ["header", "comment", "footnote"] as const;
const KINDS = [...LOST_KINDS, ...DOCUMENT_KINDS, "tracked"] as const;
type TKind = (typeof KINDS)[number];
export type TLostPart = { kind: TKind; count: number };

/** 몇 개인지가 뜻이 없는 것은 이름만 적는다 */
const UNCOUNTED = new Set<TKind>(["style", "print", "protection", "outline", "macro", "header", "tracked", "other"]);

const lostInDocument = (text: string): TLostPart[] => {
  // 코드 안에 적은 것은 글이라 그대로 남는다
  const own = text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "").replace(/`[^`\n]*`/g, "");
  const counts: Record<(typeof DOCUMENT_KINDS)[number], number> = {
    header: /^---\r?\n[\s\S]*?\r?\n---\r?\n/.test(text) ? 1 : 0,
    comment: own.match(/<!--[\s\S]*?-->/g)?.length ?? 0,
    footnote: own.match(/^\[\^[^\]]+\]:/gm)?.length ?? 0,
  };
  return DOCUMENT_KINDS.flatMap((kind) => (counts[kind] ? [{ kind, count: counts[kind] }] : []));
};

/** 한글은 변경 추적의 기록만 사라진다. 글은 지금 내용으로 남는다. */
const lostInHwp = async (bytes: ArrayBuffer): Promise<TLostPart[]> => {
  const { tracked, close } = await openHwp(bytes);
  close();
  return tracked ? [{ kind: "tracked", count: 1 }] : [];
};

/**
 * 발표는 원본 파일에서 고친 곳만 바꿔 적고, 홈페이지는 문서 글을 그대로 고쳐 사라지는 것이 없다.
 * 읽지 못하는 파일이면 확인하지 못했다고 한다.
 */
export const findLost = async (mode: TFileMode, bytes: ArrayBuffer): Promise<TLostPart[]> => {
  if (mode === "document") return lostInDocument(new TextDecoder().decode(bytes));
  if (mode !== "sheet" && mode !== "hwp") return [];
  return (mode === "hwp" ? lostInHwp(bytes) : lostInXlsx(new Uint8Array(bytes))).catch((error) => {
    console.error(error);
    return [{ kind: "other" as const, count: 1 }];
  });
};

const MAX_COUNT = 99999;
export const lostCodes = (parts: TLostPart[]): string[] => parts.map(({ kind, count }) => `${kind}:${Math.min(count, MAX_COUNT)}`);

/** 버전 기록에 적힌 것을 되읽는다. 모르는 종류는 버린다. */
export const lostOfCodes = (codes: string[]): TLostPart[] =>
  codes.flatMap((code) => {
    const [name, count] = code.split(":");
    const kind = KINDS.find((one) => one === name);
    return kind ? [{ kind, count: Number(count) }] : [];
  });

export const lostName = ({ kind }: TLostPart): string => i18n.t(`boards:drive.lost.${kind}`);
export const lostAmount = ({ kind, count }: TLostPart): string =>
  UNCOUNTED.has(kind) ? "" : i18n.t(`boards:${countKey("drive.count", count)}`, { n: count });
export const lostText = (part: TLostPart): string => [lostName(part), lostAmount(part)].filter(Boolean).join(" ");
