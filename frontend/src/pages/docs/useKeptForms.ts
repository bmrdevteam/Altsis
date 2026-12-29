/**
 * 보관하거나 지운 양식 가운데 이 학생에게 발급본이 남아 있는 것.
 * 고르는 칸은 쓰는 양식만 읽으므로, 이것이 없으면 양식을 보관하는 순간 이미 발급한 문서를 볼 길이 없다.
 * 이런 양식은 발급본만 보인다(새로 발급하거나 신청하지 않는다).
 */
import { useEffect, useMemo, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDocIssueAPI from "hooks/useDocIssueAPI";
import { TDocIssue } from "types/docIssues";

export type TKeptForm = { _id: string; title: string; kept: true };

export const keptFormsOf = (issues: Pick<TDocIssue, "form" | "formTitle">[], forms: { _id: string }[]): TKeptForm[] => {
  const known = new Set(forms.map((form) => form._id));
  const kept = new Map<string, TKeptForm>();
  for (const { form, formTitle } of issues) {
    // 발급본은 최신순이라 처음 만난 이름이 마지막 이름이다.
    if (!known.has(form) && !kept.has(form)) kept.set(form, { _id: form, title: formTitle, kept: true });
  }
  return Array.from(kept.values());
};

export default function useKeptForms(registration: string, forms: { _id: string }[], ready: boolean) {
  const api = useDocIssueAPI();
  const [issues, setIssues] = useState<TDocIssue[]>([]);

  useEffect(() => {
    setIssues([]);
    if (!registration || !ready) return;
    let cancelled = false;
    api
      .RDocIssues({ registration })
      .then((list) => !cancelled && setIssues(list))
      .catch(ALERT_ERROR);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registration, ready]);

  return useMemo(() => keptFormsOf(issues, forms), [issues, forms]);
}
