/** 활동의 「학생」 질문의 답 한 사람. 고른 때의 학년과 반이 함께 남는다 */
export type TPickedStudent = { user: string; userId: string; userName: string; grade?: string; group?: string };

/** 이어 쓸 다음 활동(AltForm.settings.next). 번호로 찾고, 없으면 이름으로 찾는다 */
export type TNextActivity = {
  form?: string;
  title: string;
  label?: string;
  when: "submitted" | "approved";
  map: { from: string; to?: string; toLabel: string }[];
};

/** 낸 응답에서 이어 쓸 활동 */
export type TNextOfRow = { form: string; title: string; label: string; ready: boolean; made: string | null; madeIsDraft: boolean };

/** 이 활동을 쓸 때 가져올 수 있는, 앞 활동에 낸 내 응답 */
export type TCarryItem = { row: string; form: string; formTitle: string; title: string; at: string; made: boolean; data: Record<string, unknown> };

/** 쓰는 응답이 이어 쓴 앞 응답 */
export type TCarriedFrom = { row: string; form: string; formTitle: string; title: string };
