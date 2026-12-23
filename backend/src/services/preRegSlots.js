/**
 * 「사전 등록」 자리 되돌리기(#2662). 복수 날짜 예약은 날짜마다 자리를 하나씩 잡는데, 뒤 날짜 자리가 없으면 거절하면서
 * 앞에서 잡은 자리를 풀지 않아, 응답자는 거절된 줄 알고 그 자리는 다른 사람도 못 썼다. 거절할 때 잡은 자리를 비운 자리로 되돌린다.
 */

/** 잡은 자리를 응답 전으로: 응답자 칸을 비우고, 응답자가 채운 칸(예약 칸 말고)을 지운다. */
export const releaseSlots = async (Rows, slots, respondentFields) => {
  if (!slots?.length) return 0;
  const unset = Object.fromEntries(
    (respondentFields || []).filter((f) => !f.duplicateCheck?.enabled).map((f) => [`data.${f._id.toString()}`, ""])
  );
  await Rows.updateMany(
    { _id: { $in: slots.map((slot) => slot._id) } },
    {
      $set: { _respondent: null, _respondentId: null, _respondentName: null, _submittedAt: null, _updatedAt: new Date() },
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    }
  );
  return slots.length;
};
