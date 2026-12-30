/**
 * 「새로 만들기」로 막 만들어 아직 아무것도 하지 않은 빈 파일. 이름을 묻지 않고 만들어서, 잘못 눌렀을 때
 * 취소할 자리가 없다. 그래서 그대로 나가면 휴지통에 넣는다(OpenFile). 이름을 바꾸거나 쓴 것이 있으면 남긴다.
 * 새로 고침하면 잊는다. 그때는 파일이 남는다.
 */
const untouched = new Set<string>();

export const markUntouched = (id: string) => {
  untouched.add(id);
};
export const isUntouched = (id: string): boolean => untouched.has(id);
/** 손을 댄 파일로 친다. @returns 그때까지 손대지 않은 파일이었는지 */
export const touch = (id: string): boolean => untouched.delete(id);
