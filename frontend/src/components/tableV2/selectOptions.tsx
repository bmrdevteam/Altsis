/**
 * 표(tableV2)의 고르기(select) 칸에 넣는 선택지.
 *
 * 글자 하나(`"A"`)는 값과 이름이 같은 선택지고, `{ value, label }`은 값(저장·비교하는 키)과
 * 이름(화면에 보이는 글)이 따로인 선택지다. 줄(row)에는 늘 값이 담긴다.
 */
export type TSelectOption = string | { value: string; label: string };

export const selectOptionValue = (option: TSelectOption): string =>
  typeof option === "string" ? option : option.value;

export const selectOptionLabel = (option: TSelectOption): string =>
  typeof option === "string" ? option : option.label;

/** 고르기 칸의 `<option>`들: 맨 앞에 빈 선택지 하나, 그 뒤로 받은 선택지. */
export const renderSelectOptions = (options?: TSelectOption[]) => (
  <>
    <option key="nothing" value=""></option>
    {options?.map((option, index) => {
      const value = selectOptionValue(option);
      return (
        <option key={`${value}-${index}`} value={value}>
          {selectOptionLabel(option)}
        </option>
      );
    })}
  </>
);
