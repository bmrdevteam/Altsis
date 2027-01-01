/** 메일 머지의 자리: 문서 탭(backend/tests/utils/mergeValue.test.js)과 같은 견본 */
import { partOf, sharedPipe, splitMergeName } from "./mergeValue";
import samples from "./mergeValueCases.json";

const answers = samples.answers as Record<string, unknown>;

test.each(samples.cases as [string, unknown][])("%s → %p", (text, expected) => {
  const [name, ...pipes] = text.split("|");
  const found = splitMergeName(name, (label) => label in answers);
  const value = found && pipes.reduce((now, pipe) => sharedPipe(now, pipe), partOf(answers[found.label], found.part));
  expect(value).toEqual(expected);
});
