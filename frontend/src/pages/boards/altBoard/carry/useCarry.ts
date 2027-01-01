import { useEffect, useState } from "react";
import useActivityLinkAPI from "hooks/useActivityLinkAPI";
import type { TCarriedFrom, TCarryItem } from "types/activityLink";

/** 쓰는 답에 함께 두는 「이어 쓴 앞 응답」. 밑줄로 시작하는 칸은 문항의 답이 아니다 */
export const FROM_KEY = "_from";

export const carriedFrom = ({ row, form, formTitle, title }: TCarryItem): TCarriedFrom => ({ row, form, formTitle, title });

/** 저장할 때: 문항의 답과 이어 쓴 응답의 번호를 가른다 */
export const splitCarried = (data: Record<string, any>) => {
  const { [FROM_KEY]: from, ...answers } = data;
  return { data: answers, ...(from?.row ? { from: from.row as string } : {}) };
};

/** 이 활동에 이어 쓸 수 있는 내 응답. 이어 쓰는 활동이 아니면 sources가 비어 있다 */
const useCarry = (formId: string | undefined, enabled: boolean) => {
  const { RActivityCarry } = useActivityLinkAPI();
  const [carry, setCarry] = useState<{ sources: string[]; items: TCarryItem[] } | null>(null);
  useEffect(() => {
    if (!enabled || !formId) return;
    let alive = true;
    RActivityCarry({ query: { form: formId } })
      .then((result) => alive && setCarry(result))
      .catch(() => undefined); // 못 읽으면 처음부터 쓴다
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 활동을 열 때 한 번
  }, [formId, enabled]);
  return carry;
};

export default useCarry;
