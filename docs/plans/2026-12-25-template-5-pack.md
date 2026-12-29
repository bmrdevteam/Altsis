# 템플릿 5단계: 꾸러미

이슈 #2791. 기록 양식·평가 항목·시간표·강의계획서·출력 양식을 한 묶음(꾸러미)으로 저장하고, 다른 학교에 순서대로 적용한다. 변환기와 저장소는 2단계(`2026-12-25-template-2-converter.md`)의 것을 넓혀 썼다.

## 변환기에 더한 종류

`backend/src/services/templateConverter/`. DB를 읽거나 쓰지 않는다.

| 종류 | 원본 | 파일 | 싣는 것 | 싣지 않는 것 |
| :--- | :--- | :--- | :--- | :--- |
| `formArchive` | `School.formArchive[]` | `schoolForms.js` | 이름, 데이터 형식, 칸(이름·종류·선택지·합산), 권한 넷 | 학생 값, 휴지통, 삭제 시각 |
| `formEvaluation` | `Season.formEvaluation[]` | `schoolForms.js` | 이름, 종류, 선택지, 묶는 단위, `authOption` | `auth`(받을 때 `authOption`에서 다시 만든다), 평가 값, 등록마다의 사본 |
| `pack` | 위 둘과 관리자 양식을 고른 묶음 | `pack.js` | 낱개 변환기가 내보낸 것 그대로 | 낱개 변환기가 빼는 것 전부 |

- 칸 종류와 권한 값은 모델의 허용값으로 검사한다. 목록은 `constants/schoolForms.js`, `utils/archiveAccessLevels.js` 한 곳이고 모델의 enum도 같은 목록을 쓴다(어긋나면 `tests/services/templatePackDb.test.js`가 떨어진다).
- 화면의 저장 API는 이 값을 검사하지 않으므로(1단계 문서 R1), 내보낼 때와 받을 때 모두 검사한다. 틀린 값은 400이다(`FORMARCHIVE_INVALID` · `FORMEVALUATION_INVALID` · `PACK_INVALID`).
- 이름은 비었거나 경로 구분자(`//`)가 들면 받지 않는다. 데이터 형식마다 쓸 수 있는 칸 종류를 좁히는 화면의 규칙은 넣지 않았다 — 이슈가 준 파일(한 벌 항목 안의 선택 칸)이 그 규칙에 걸린다.
- 종류가 빈 평가 항목은 글 칸(`input`)으로 내보낸다(모델의 기본값 오타, 1단계 문서 E1).
- 평가 항목의 `auth`를 만드는 셈은 `utils/evaluationForm.js`의 `evaluationAuthOf` 하나다(Alter의 학기 설정이 쓰던 것을 옮겼다).

## 꾸러미 본문

```json
{
  "pack": "프로젝트 학교 방식 (고등)",
  "language": "ko",
  "version": 1,
  "formArchive": [{ "label": "학적 등록", "dataType": "array", "fields": [{ "label": "학년", "type": "select", "options": ["1학년"] }], "authTeacher": "undefined", "authStudent": "view", "authParent": "undefined", "authManager": "undefined" }],
  "formEvaluation": [{ "label": "자기평가", "type": "input", "combineBy": "term", "authOption": "editByStudent" }],
  "forms": [{ "type": "print", "title": "생활기록부", "data": [] }]
}
```

이슈가 준 모양에 `forms`를 더했다. 관리자 양식은 템플릿의 번호가 아니라 **본문**(「템플릿」 쓰임으로 내보낸 `type`·`title`·`data`, 출력 양식 경로의 학교 아이디는 자리표시)을 담는다. 낱개 템플릿을 지워도 꾸러미가 깨지지 않고, 뒤 단계에서 꾸러미 하나만 학원 밖으로 건넬 수 있다. `Template.kind`에 `pack`을 더했고 저장소(`Template`, `visibleTemplateFilter`)는 그대로다.

## API

| 메서드 | 경로 | 하는 일 | 권한 |
| :--- | :--- | :--- | :--- |
| POST | `/api/templates` (`kind: "pack"`) | 지금 학교의 설정에서 고른 것을 꾸러미로 저장. `title`, `scope?`, `school`, `season?`, `formArchive?`(이름), `formEvaluation?`(이름), `forms?`(`_id`) | `school`의 학교 관리자 |
| GET | `/api/templates?kind=pack`, `/api/templates/:_id` | 목록, 담긴 것 | 학교 관리자 |
| POST | `/api/templates/:_id/apply/preview` | **미리 보기**: 들어갈 것과 건너뛸 것. 아무것도 쓰지 않는다. `school`, `season?`, `parts?` | `school`의 학교 관리자 |
| POST | `/api/templates/:_id/apply` | 적용. 같은 값을 받는다 | `school`의 학교 관리자 |

`parts`는 적용할 갈래(`formArchive` · `formEvaluation` · `timetable` · `syllabus` · `print`)이고 없으면 전부다. `season`은 `school`의 학기여야 한다(아니면 404).

## 적용

`services/templatePackPlan.js`가 계획을 세우고(순수한 셈), `services/templatePack.js`가 계획대로 쓴다. 미리 보기와 적용이 같은 계획을 쓴다. 쓰기 전에 본문 전체를 변환기로 검사한다.

순서: 기록 양식 → 평가 항목 → 시간표(양식, 학기에 지정) → 강의계획서(양식, 학기에 지정) → 출력 양식.

| 대상 | 들어가는 경우 | 건너뛰는 경우(까닭) |
| :--- | :--- | :--- |
| 기록 양식 | 같은 이름이 없다 | 같은 이름이 있다(`exists`), 휴지통에 같은 이름이 있다(`inTrash`) |
| 평가 항목 | 고른 학기에 같은 이름이 없고 평가 값이 없다 | 학기를 고르지 않았다(`noSeason`), 같은 이름이 있다(`exists`), 그 학기에 평가 값이 있다(`hasData`) |
| 양식 | 같은 이름이 없다. 같은 이름에 내용이 다르면 「이름 (학교 이름)」으로 만든다 | 같은 이름에 내용이 같다(`exists`), 「이름 (학교 이름)」도 이미 있다(`exists`) |
| 학기에 지정 | 그 종류의 첫 양식을, 학기에 지정된 양식과 값이 없을 때 | 학기를 고르지 않았다(`noSeason`), 양식을 쓸 수 없다(`notCreated`), 그 학기에 값이 있다(`hasData`), 이미 지정되어 있다(`assigned`) |

덮어쓰지 않는 방법:

- 쓰기는 **덧붙이기**뿐이다. 이미 있는 항목·칸·양식은 어떤 경우에도 고치지 않는다. 학생 값이 든 기록 양식의 칸을 바꾸는 길이 없다.
- 기록 양식 저장 API(`PUT /schools/:_id/formArchive`)는 목록 전체를 바꿔서, 읽고 쓰는 사이에 누가 더한 항목이 휴지통으로 갈 수 있다. 그래서 그 API를 거치지 않고 「같은 이름이 목록과 휴지통에 없을 때만 끝에 더하는」 갱신 하나를 쓴다. 그 사이에 같은 이름이 생겼으면 아무것도 쓰지 않고 실패로 알린다. 평가 항목도 같은 방식이고, 화면의 저장과 같이 등록마다의 사본을 맞춘다(`syncRegistrationFormEvaluation`).
- 값이 든 학기는 화면의 저장(409)과 같은 기준(`services/seasonFormValidation.js`)으로 잠긴 것으로 본다.
- 양식은 학원 공용(`Form`에 학교 칸이 없다)이라 같은 학원의 다른 학교에 적용하면 이름이 늘 겹친다. 내용이 같은 시간표·강의계획서는 다시 만들지 않고 그 양식을 학기에 지정한다. 출력 양식은 경로의 학교 아이디가 달라 내용이 다르므로 「생활기록부 (새봄학교)」처럼 따로 만든다. 다시 적용해도 또 생기지 않는다.

실패: 도중에 실패하면 거기서 멈추고 500으로 답하되, 본문의 `result`에 항목마다의 상태(`done` · `skipped` · `failed` · `pending`)와 실패한 갈래(`failed.part`)를 남긴다. 다시 적용하면 들어간 것은 건너뛰고 나머지가 들어간다.

## 화면

양식 관리 화면의 「템플릿」 창(`pages/admin/forms/FormTemplatePicker.tsx`)에 종류 「꾸러미」를 더했다. 공용 창(`components/template/TemplatePicker`)은 미리 보기 자리를 바꿔 끼울 수 있게 했을 뿐이다(`renderPreview` · `canApply` · `reloadKey`).

- 목록에서 꾸러미를 고르면 `PackPreview`가 담긴 것을 갈래마다 보여 주고, 지금 학교와 고른 학기로 미리 보기를 불러 줄마다 「넣기」 「건너뛰기 · 이미 있음」을 적는다. 갈래는 꺼서 뺄 수 있다.
- 「적용」은 창을 닫지 않고 같은 자리에 결과(「넣음」 「건너뜀」 「실패」 「남음」)를 보여 준다. 들어갈 것이 없으면 누를 수 없다.
- 「꾸러미 만들기」(`PackCreateDialog`)는 지금 학교의 기록 양식, 고른 학기의 평가 항목, 보관되지 않은 양식에서 고른다.
- 문구는 `common` 사전의 `template.pack` 갈래(한국어·영어).

## 남은 것

- 학원 사이를 잇는 길이 아직 없다. 템플릿은 만든 학원에만 보이므로, 다른 학원의 빈 학교에 적용하는 일은 시험이 본문을 복사해 대신한다(학원 추가 화면·갤러리는 다음 이슈).
- 맞추기(교과·학년·학기 이름)는 9단계(`2026-12-25-template-9-match.md`, #2808)에서 했다. 고르지 않으면 출력 양식 경로의 학기 이름(`1학기/성취도`)은 그대로라, 대상 학교의 학기 이름이 다르면 그 칸은 빈다.
- 꾸러미에 같은 종류의 양식이 여럿이면 학기에는 첫 양식만 지정한다.
- 평가 항목을 넣은 뒤 등록마다의 사본을 맞추다 실패하면 항목은 들어간 채로 실패를 알린다. 그 학기의 평가 양식을 화면에서 한 번 저장하면 맞춰진다.
