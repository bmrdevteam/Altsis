/**
 * 반려된 응답의 자리 비우기.
 *
 * 반려된 응답은 기록으로 남지만 자리는 잡지 않는다. 비운 응답에는 `_seatFreed`를 적고, 자리를 세거나 놓는 곳은
 * 그 표시를 보고 건너뛴다(seatHolderFilter). 두 번 놓지 않으려면 「반려되었나」가 아니라 「비웠나」를 보아야 한다.
 * 반려는 취소할 수 없으므로(utils/approvalLine.js cancellableStepIndex) 비운 자리를 다시 잡는 일은 없다.
 */
import { logger } from "../log/logger.js";
import { freeDupSetup, releaseCounterKeys, rowCounterKeys, rowDupKeys } from "./dupCounters.js";
import { getDuplicateCheckFields } from "./altForms.js";
import { keepSlotOpen } from "./preRegSlots.js";

const plainData = (data) => (data instanceof Map ? Object.fromEntries(data) : data || {});

/**
 * 방금 반려한 응답을 저장하고 잡고 있던 자리를 비운다. 「사전 등록」은 같은 자리의 새 빈 줄을 남긴다.
 * 저장하지 못하면 자리는 그대로다.
 * @param {{ models: { Counter: object, Row: object }, form: object, row: object }} params
 */
export const saveRejected = async ({ models, form, row }) => {
  if (row._seatFreed || !getDuplicateCheckFields(form).length) return void (await row.save());
  const respondentFields = form.fields.filter((f) => f.permission === "respondent");
  const openSlot = await keepSlotOpen({ Rows: models.Row, form, row, respondentFields });
  row._seatFreed = true;
  try {
    await row.save();
  } catch (err) {
    await openSlot?.deleteOne();
    throw err;
  }
  const setup = freeDupSetup(form);
  if (!setup) return;
  try {
    await releaseCounterKeys(models, form._id, rowCounterKeys(rowDupKeys(setup, plainData(row.data)), row._respondent));
  } catch (err) {
    logger.error(`rejected row ${row._id}: could not free the seat: ${err.message}`); // 반려는 이미 저장됐다
  }
};
