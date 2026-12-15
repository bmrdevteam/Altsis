/**
 * 한 확인 카드에 담긴 여러 쓰기의 지문(pin) 잇기(#1196).
 *
 * 쓰기 도구는 카드를 만들 때 대상의 지금 상태 지문을 남기고, 누를 때 다시 읽어 다르면 멈춘다(남의 수정을 덮지 않게).
 * 한 카드에 같은 대상을 바꾸는 쓰기가 둘 이상이면 모두 카드를 만들 때의 같은 상태를 본다. 그래서 앞 항목을 저장하면
 * 뒤 항목은 늘 "카드를 만든 뒤 바뀌었다"로 멈췄다(기록 양식에 칸 더하기 + 학생 권한 바꾸기 → 둘째만 실패).
 * 앞 항목이 같은 지문을 확인하고 저장했다면 그 사이 바뀐 것은 이 카드 자신의 저장뿐이다. 남의 수정은 앞 항목의 확인에서
 * 이미 걸렀으니, 뒤 항목은 지문 대조를 건너뛰고 지금 상태로 다시 계획해 저장한다(도구의 commit은 저장 직전에 다시 읽는다).
 * 앞 항목이 실패했으면 상태가 그대로이므로 뒤 항목은 제 지문으로 그대로 대조한다.
 */

const keyOf = (item) => `${item?.toolName || ""}|${item?.pin || ""}`;

export const chainedPins = () => {
  const confirmed = new Set();
  return {
    /** 이 항목을 저장할 때 대조할 지문. 앞 항목이 같은 지문을 확인하고 저장했으면 없음. */
    of: (item) => (item?.pin && confirmed.has(keyOf(item)) ? undefined : item?.pin),
    /** 저장 결과를 받아 적고 그대로 돌려준다. */
    after: (item, result) => {
      if (result?.ok && item?.pin) confirmed.add(keyOf(item));
      return result;
    },
  };
};
