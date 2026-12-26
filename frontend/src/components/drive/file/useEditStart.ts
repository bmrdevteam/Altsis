/**
 * 고치기 전에 확인하는 것 둘: 지난번에 저장하지 못한 내용이 있는지, 편집하면 사라지는 것이 있는지.
 * 확인이 끝나면 start에 고칠 내용이 담긴다.
 */
import { useCallback, useEffect, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import type { TFileMode } from "../driveKinds";
import { dropDraft, readDraft, TDraft } from "./drafts";
import { readContent, TContent } from "./fileContent";
import { findLost, lostCodes, TLostPart } from "./lostParts";
import type { TFileContent } from "./useFileContent";

export type TEditStart = {
  content: TContent;
  /** 무엇 위에 고치는지 */
  base: string;
  lost: string[];
  /** 되살린 내용이라 아직 저장되지 않았다 */
  dirty: boolean;
};
export type TEditAsk = { kind: "draft"; draft: TDraft } | { kind: "loss"; parts: TLostPart[] };

/** 사라져도 된다고 답한 버전. 사본을 만들어 고칠 때 같은 것을 두 번 묻지 않는다. */
const accepted = new Set<string>();
export const acceptLoss = (version: string) => accepted.add(version);

type Args = { active: boolean; userId: string; itemId: string; mode: TFileMode | null; file: TFileContent };

const useEditStart = ({ active, userId, itemId, mode, file }: Args) => {
  const [start, setStart] = useState<TEditStart | null>(null);
  const [ask, setAsk] = useState<TEditAsk | null>(null);
  const ready = file.status === "ready" ? file : null;

  const begin = useCallback(
    (parts: TLostPart[]) => ready && setStart({ content: ready.content, base: ready.version, lost: lostCodes(parts), dirty: false }),
    [ready],
  );
  const checkLoss = useCallback(async () => {
    if (!ready || !mode) return undefined;
    const parts = await findLost(mode, ready.bytes);
    return () => (parts.length && !accepted.has(ready.version) ? setAsk({ kind: "loss", parts }) : begin(parts));
  }, [ready, mode, begin]);

  useEffect(() => {
    setStart(null);
    setAsk(null);
    if (!active || !ready) return undefined;
    let live = true;
    const check = async () => {
      const draft = await readDraft(userId, itemId);
      const next = draft ? () => setAsk({ kind: "draft", draft }) : await checkLoss();
      if (live) next?.();
    };
    check();
    return () => {
      live = false;
    };
  }, [active, ready, userId, itemId, checkLoss]);

  return {
    start,
    ask,
    accept: () => {
      if (ask?.kind !== "loss" || !ready) return;
      acceptLoss(ready.version);
      begin(ask.parts);
      setAsk(null);
    },
    resume: async () => {
      if (ask?.kind !== "draft" || !mode) return;
      const { bytes, version, lost } = ask.draft;
      try {
        const content = await readContent(mode, bytes);
        setStart({ content, base: version, lost, dirty: true });
        setAsk(null);
      } catch (err) {
        ALERT_ERROR(err);
      }
    },
    discard: async () => {
      await dropDraft(userId, itemId);
      setAsk(null);
      (await checkLoss())?.();
    },
  };
};

export default useEditStart;
