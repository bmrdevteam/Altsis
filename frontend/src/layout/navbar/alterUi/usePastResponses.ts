/**
 * 응답 초안이 참고할 「내가 전에 낸 응답」 건수와 켜고 끄기(2026-12-22 선생님: 기안은 지난 응답을 참고해야 말투·형식이 맞는다).
 * 서버(backend services/formResponseExamples.js)가 같은 양식(복제본 포함)에 이 사용자가 낸 제출본만 센다.
 * 계획 카드 한 줄에 「지난 응답 N건」으로 보이고, 설정에서 끄면 초안 요청에 noPastResponses를 붙인다.
 */
import i18n from "i18n";
import axios from "axios";
import { useEffect, useState } from "react";

export type TPastResponses = { count: number; use: boolean; setUse: (use: boolean) => void };

/** 계획 카드 한 줄과 설정의 이름. */
export const pastResponsesLabel = (count: number) => i18n.t(count === 1 ? "alter:response.pastOne" : "alter:response.pastMany", { n: count });

export const usePastResponses = (formId: string): TPastResponses => {
  const [count, setCount] = useState(0);
  const [use, setUse] = useState(true);
  useEffect(() => {
    setCount(0);
    setUse(true);
    if (!formId) return undefined;
    let alive = true;
    axios
      .get(`${process.env.REACT_APP_SERVER_URL}/api/ai/alter/form-response/examples`, { params: { formId }, withCredentials: true })
      .then((res) => {
        if (alive) setCount(Number(res.data?.count) || 0);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [formId]);
  return { count, use, setUse };
};

/** 초안 요청 문맥에 붙일 값: 참고할 응답이 있는데 끈 때만. */
export const pastResponsesContext = (past: TPastResponses): { noPastResponses?: true } => (past.count > 0 && !past.use ? { noPastResponses: true } : {});

/** 계획 카드 한 줄에 넣을 건수(끄거나 없으면 0). */
export const pastResponsesShown = (past: TPastResponses) => (past.use ? past.count : 0);
