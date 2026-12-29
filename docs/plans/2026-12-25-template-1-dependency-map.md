# 템플릿 1단계: 양식 종류별 학원 종속 항목 표

이슈 #2777. 양식을 다른 학원·학교로 옮길 때 깨지는 지점을 모은 표다. 뒤 단계(변환기, 꾸러미, 갤러리)가 이 표를 근거로 삼는다.

- 기준 코드: `399-feature-altsis-next-project-update-to-v20` 의 `313dfdcf`. 파일 뒤 숫자는 그 시점의 줄 번호다.
- 확인 방법: 보드 활동은 **자동 시험으로 실행해** 확인했다(`backend/tests/services/altFormRoundTripDb.test.js`). 관리자 양식·기록 양식·평가 항목은 **코드를 읽어** 확인했고 실행하지 않았다. 실제 학원 자료는 보지 않았다.
- 이 문서는 조사 결과만 적는다. 동작은 바꾸지 않았다.

## 처리 방법 세 가지

| 말 | 뜻 |
| :--- | :--- |
| 빼기 | 파일에 싣지 않는다. 받는 쪽에서 비어 있거나 기본값이 된다. |
| 바꿔 쓰기 | 변환기가 규칙대로 값을 바꾼다. 사람이 고르지 않아도 된다. |
| 맞추기 | 받는 학교에 있는 것과 짝을 지어야 한다. 짝이 없으면 사람이 고른다. |

## 한눈에 보기

| 양식 | 저장 위치 | 지금 있는 옮기기 수단 | 가장 크게 깨지는 곳 |
| :--- | :--- | :--- | :--- |
| 보드 활동 | `AltForm` | 내려받기·올리기(서버), 복제 | 결재자·회람 대상 계정, 첨부 파일 키(다른 학원이면 올리기 자체가 400), 조건부 표시 |
| 출력 양식 | `Form` (type `print`) | 내려받기·올리기(화면에서 JSON), 복제 | 자료 연결 경로의 학교 아이디, 기록·평가 항목 이름, 학기 이름 |
| 시간표·강의계획서 양식 | `Form` → 학기에 사본(`Season.formTimetable`·`formSyllabus`) | 위와 같음 + 학기 JSON | 칸 id·칸 이름(수업 자료와 이어짐), 선택지의 학교 말 |
| 기록 양식 | `School.formArchive` | **없음** | 항목·칸 이름(학생 값, 출력 양식, 목표가 이름으로 가리킴) |
| 평가 항목 | `Season.formEvaluation` | 학기 JSON 통째로만(새 학기를 만들 때) | 항목 이름, 학기 이름, `auth` 누락 |

이슈 본문의 「기록 양식과 평가 항목은 내려받기·올리기 형식이 없다」는 기록 양식에는 맞고, 평가 항목에는 절반만 맞다. 학기 목록의 「다운로드」가 학기 전체를 JSON으로 내려 주고(`frontend/src/pages/admin/schools/tab/seasons/Season.tsx` 182-192), 새 학기 창에서 그 파일을 올리면 `copyFromData`로 평가 항목까지 들어간다(`backend/src/controllers/seasons.js` 153-212). 평가 항목만 따로, 이미 있는 학기에 넣는 길은 없다.

---

## 1. 보드 활동 (AltForm)

### 1.1 항목 목록을 손으로 옮겨 적는 세 곳

| 곳 | 파일 | 칸(fields)에서 옮기는 키 | 활동 수준에서 옮기는 것 |
| :--- | :--- | :--- | :--- |
| 복제 | `backend/src/services/altFormClone.js` 41-76, 96-128 | 20개 | 제목, 설명, 종류(kind), 채점 기준표, 결재 그룹, 비공개 여부, 멤버 제한, 설정 15개, 웹앱(AltApp) 본문과 모음 |
| 내려받기 | `backend/src/controllers/altForms.js` 621-680 | 같은 20개 | 제목, 설명, 채점 기준표, 결재 그룹, 설정 15개 |
| 올리기 | `backend/src/controllers/altForms.js` 687-771 | 파일에 든 것 전부(스키마에 없는 키만 버려짐) | 제목, 설명, 채점 기준표, 결재 그룹, 설정 |

칸의 20개 키: `label` `type` `permission` `visibleToRespondent` `required` `options` `validation` `content` `order` `displayCondition` `correctAnswer` `points` `gradingMethod` `rubricId` `rubricIds` `duplicateCheck` `approvalLine` `circulation` `attachments` `links`.

지금은 세 목록의 칸 키가 같다. 다만 따로 적혀 있어서, 모델에 칸 키를 더하고 한 곳을 빠뜨리면 조용히 어긋난다. 복제는 칸 id를 새로 붙이면서 조건부 표시를 고쳐 주는데(#2582), 내려받기·올리기는 그러지 않는다(1.3).

### 1.2 종속 항목 표

| 항목 | 무엇에 묶이는가 | 옮길 때 |
| :--- | :--- | :--- |
| `fields[].approvalLine.steps[].approver` (`mode: "fixed"`) | 사람: 계정 번호(`user`), 아이디, 이름 | 빼기. 단계는 남기고 `mode`를 `pick`(제출할 때 고르기)으로 바꿔 쓰거나, 받는 쪽에서 맞추기 |
| `fields[].approvalLine.circulation.users`, `fields[].circulation.users` (`mode: "fixed"`) | 사람 | 빼기. `mode`를 `pick` 또는 `off`로 바꿔 쓰기 |
| `approvalGroups[].members[].user` | 사람 | 빼기. 그룹 이름·종류와 구성원 직함(`label`)만 남기고 받는 쪽에서 맞추기 |
| `fields[].attachments[].key` | 파일: `<학원 아이디>/forms/…` | 다른 학원이면 올리기가 400으로 거절한다(`ensureFieldIds`, altForms.js 55-65). 빼기, 또는 꾸러미에 파일을 함께 담아 받는 학원에 다시 올리고 키를 바꿔 쓰기 |
| `fields[].links[]` (`url`, `og…`) | 바깥 주소. 학교 안 주소면 학교에 묶인다 | 그대로. 미리 보기에서 확인 |
| `settings.openAt`, `closeAt` | 날짜(그 학교의 그 학기) | 빼기. 요일마다 설정이 있으면 함께 빼거나 받는 쪽에서 날짜를 맞추기(1.4) |
| `fields[].validation.minDate`, `maxDate` | 날짜 | 빼기 |
| `fields[].validation.allowedDays`, `availableFrom`·`availableUntil`(·`…Days`), `min`·`max`, `maxCount`, `maxLength` | 없음(규칙) | 그대로 |
| `settings.weekdaySchedule` | `openAt`·`closeAt`가 있어야 켜진다. 없으면 서버가 지운다 | 날짜를 빼면 함께 빠진다는 것을 알리기 |
| `settings.requiredResponseCount` | 요일마다 설정이면 서버가 기간과 **받는 학원의 시간대**로 다시 센다 | 그대로(다시 세어짐) |
| `fields[].options` | 학교 말(강의실·교시·기자재 이름) | 그대로. 미리 보기에서 맞추기 |
| `fields[].content` (content·docResponse·aiChat) | 글 속 학교 이름·사람 이름·그림 주소 | 그대로. 사람이 확인 |
| `fields[].displayCondition.conditions[].fieldId` | 같은 활동의 다른 칸 id | 파일에 칸 id를 싣거나, 칸 순서로 바꿔 쓰기(1.3) |
| `fields[].displayCondition.conditions[].value` | 선택지 글자 | 선택지를 바꾸면 함께 바꿔 쓰기 |
| `fields[].rubricIds`, `rubricId` ↔ `rubrics[].id` | 같은 파일 안의 참조 | 그대로(왕복에서 유지됨) |
| `fields[].duplicateCheck` (겹침 방지) | 설정은 묶이지 않음. 센 값(`AltFormDupCounter`)과 「사전 등록」 자리(`AltSheetRow`)는 응답 자료 | 설정은 그대로. `mode: "preRegistration"`이면 자리가 따라가지 않으니 알리기 |
| `fields[].permission: "owner"`, `visibleToRespondent` (관리자 입력 칸) | 없음 | 그대로 |
| `type: "aiChat"` | 받는 학원의 AI 설정과 학기 권한. 없으면 올리기가 403 | 맞추기(받는 쪽에서 AI를 쓸 수 있는지 먼저 확인) |
| `fields[]._id` | 응답 자료(`AltSheetRow.data.<칸 id>`)의 키 | 양식만 옮기면 새로 붙여도 된다. 조건부 표시는 예외(1.3) |
| `isDraft`, `members`, `writers` | 사람·역할. 파일에 실리지 않는다 | 빼기가 맞다. 다만 올리면 **공개**로 만들어지는 것은 고칠 것(1.3) |
| `kind: "app"`, `AltApp`(본문), `AltAppCollection`, 공개 링크 | 파일에 실리지 않는다 | 웹앱 활동은 지금 형식으로 옮길 수 없다. 별도 형식 필요 |
| `board`, `school`, `creator…`, `sheet`, 즐겨찾기, 캘린더 일정, 열람 시각 | 학원·학교·사람 | 빼기(지금도 실리지 않고 올릴 때 새로 붙는다) |
| 목록 안 문서의 `_id` (`rubrics[]._id`, `attachments[]._id`, `weekdaySchedule._id` …) | 원본 DB의 번호 | 빼기. 지금은 내려받은 파일에 실린다 |

### 1.3 왕복 시험이 확인한 것

`backend/tests/services/altFormRoundTripDb.test.js`가 손으로 쓴 파일을 올리고 → 내려받고 → 다시 올리고 → 내려받아 본다. 자료는 `backend/tests/fixtures/templateRoundTripForms.js`의 지어낸 활동 셋이다.

같은 것으로 확인된 것:

- #2775 템플릿 20종에 쓰인 항목 종류 17가지, 채점 기준표, 겹침 방지, 허용 요일, 관리자 입력 칸, 결재선·회람·결재 그룹, 첨부·링크, 평가·퀴즈 설정, 요일마다 설정.
- 올린 파일과 내려받은 파일의 차이는 서버가 채운 기본값뿐이다. 기본값 목록은 시험 파일의 `SERVER_FILLED` 표에 있다.

왕복하면 달라지는 것(시험의 「알려진 차이」가 지금 동작 그대로 적어 둔다):

1. **조건부 표시가 끊긴다.** 파일에 칸 id가 없고 올릴 때 새 id가 붙는데, 조건은 옛 id를 그대로 가리킨다.
2. **비공개 활동을 올리면 공개 활동이 된다.** 멤버 제한과 작성 권한도 사라진다. 복제는 비공개로 만든다(#2582).
3. **사람 정보가 파일에 실린다.** 결재자, 회람 대상, 결재 그룹 구성원의 계정 번호·아이디·이름.
4. **다른 학원의 첨부 파일 키가 든 파일은 400이다.** 첨부가 하나라도 있으면 활동 전체를 다른 학원에 올릴 수 없다.

### 1.4 변환기가 정해야 할 것

- 날짜를 빼면 요일마다 설정도 함께 꺼진다. 템플릿에는 「요일·시각」만 남기고, 받는 쪽이 기간을 넣을 때 다시 켜는 방식이 필요하다.
- 결재선은 단계 이름(`label`)과 순서만 남기는 형태가 기본값으로 알맞다.
- 올리기는 결재자 계정이 받는 학원에 있는지 보지 않는다(없는 계정도 200). 변환기에서 확인해야 한다.

---

## 2. 관리자 양식 (Form: timetable · syllabus · print)

`backend/src/models/Form.js`. `data`는 편집기 블록 배열(`{ id, type, data }`)이고 스키마가 `Array`라 안쪽을 검사하지 않는다. `Form`에는 학교 칸이 없어 학원 공용이다.

### 2.1 세 종류 공통

| 항목 | 무엇에 묶이는가 | 옮길 때 |
| :--- | :--- | :--- |
| `_id`, `createdAt`, `updatedAt` | 학원 DB | 빼기 |
| `userId`, `userName` | 사람(작성자) | 빼기(올린 사람으로 채워짐) |
| `title` | 같은 학원·같은 종류 안에서 겹치면 안 된다(만들 때만 검사, `controllers/forms.js` 72-81) | 맞추기(겹치면 새 이름) |
| `archived` | 상태 | 빼기 |
| `permissionView.exceptions[]` | 사람. 비교를 `userId` 글자로 한다(`services/printForms.js` 49-53) | **빼기**. 다른 학원에 같은 아이디의 다른 사람이 있으면 그 사람에게 열린다 |
| `permissionView.teacher`·`student`·`parent` | 없음(정책) | 그대로 또는 기본값 |
| `data[].id` | 앞부분이 원본 양식의 `_id` | 그대로 둬도 동작한다 |
| 이미지 블록 `data.src`, 표·칸의 `backgroundImage` | 파일. 고른 파일은 base64로 본문에 들어가고, 주소 입력은 바깥 주소 | base64는 그대로 간다. 학교 로고·직인은 빼기 확인. 주소는 맞추기 |
| 글(`data.text`, 칸 글, `placeholder`, `caption`) | 학교 이름·학교장 이름·주소 | 사람이 확인해 바꿔 쓰기 |
| 스키마에 없는 키(`__reactFiber$…` 등) | 쓰레기 | 블록·칸 종류별 허용 키만 남기기 |

### 2.2 시간표 양식 (timetable)

| 항목 | 무엇에 묶이는가 | 옮길 때 |
| :--- | :--- | :--- |
| checkbox 칸의 `name`(없으면 `id`) | 수업 시간의 식별자. `Syllabus.time[].label`로 저장되고, 강의실 겹침 검사가 이 글자를 본다(`controllers/syllabuses.js` 65-81) | 그대로. 양식 안에서 겹치면 안 된다 |
| 첫 행 같은 열의 글 | 요일(`time[].day`) | 그대로. 한 글자 `월`~`일`이어야 정렬된다 |
| `timeRangeStart`·`End`, `timeRangeDisplayText`, 행 이름 | 학교 일과 시각과 이름(「방과후」 등) | 맞추기 |

강의실 이름은 양식에 없고 `Season.classrooms`에 있다.

### 2.3 강의계획서 양식 (syllabus)

| 항목 | 무엇에 묶이는가 | 옮길 때 |
| :--- | :--- | :--- |
| 입력 칸의 `id` | `Syllabus.info`의 키(`frontend/src/editor/parser/blocks/ParsedTableBlock.tsx` 26-47) | 그대로. 새로 붙이면 기존 수업의 값이 보이지 않는다 |
| 칸의 `name` | 보이는 이름, Alter가 읽는 이름, 옛 자료의 키 | 그대로 |
| `options[].value` | 저장되는 값. 학년·수강 대상·등급 기준 같은 학교 말 | 맞추기 |

### 2.4 출력 양식 (print)

자료 연결 경로는 `frontend/src/editor/layout/sidebar/DataConnPopup.tsx` 357-519가 만들고, `ParsedTableBlock.tsx` 66-69, 260-275가 `//`로 잘라 읽는다. 서버(`backend/src/utils/docData.js` 96-140)는 `{ [학교 아이디]: { archive, evaluation, … } }`를 만들어 줄 뿐 경로를 풀지 않는다. 경로의 첫 조각이 학생의 학교 아이디(`School.schoolId`, 사람이 정한 글자)와 다르면 전부 빈칸이 된다. 같은 학원의 다른 학교에서도 그렇다.

| 항목 | 무엇에 묶이는가 | 옮길 때 |
| :--- | :--- | :--- |
| `table[][].dataText[].location` 첫 조각 | 학교 아이디 | 바꿔 쓰기(원본 → 받는 학교) |
| 같은 값 `…//archive//<기록 양식>//<칸>` | 기록 양식 이름, 칸 이름 | 맞추기 |
| 끝의 `[누계합산]`·`[합산]` | 그 칸의 `runningTotal`·`total` 설정 | 맞추기(받는 쪽 칸에도 같은 설정) |
| `…//evaluation//<학기 이름>/<항목>`, `<학기 이름>/단위수` | **학기 이름**(`Season.term`)과 평가 항목 이름 | 맞추기(「1학기」 ↔ 「1쿼터」) |
| `…//evaluation//연도별/<항목>` | 평가 항목(`combineBy: "year"`) | 맞추기 |
| `…//evaluation//<교과 머리>` | `Season.subjects.label`(「교과」「과목」 등) | 맞추기 |
| `data.dataRepeat.by` | 학교 아이디 + 기록 양식 이름 | 바꿔 쓰기 + 맞추기 |
| `dataFilter[]`·`dataOrFilter[]`·`dataCellFilter[]`의 `by` | 항목 이름(학교 아이디 없음) | 맞추기 |
| 같은 조건의 `value` | 자유 글: 교과 이름, 학년, 학년도 | 맞추기. 못 맞추면 사람에게 보이기 |
| `dataOrder[].by`, `.priority` | 항목 이름, `/`로 이은 값 목록(교과 순서 등) | 맞추기 |
| 그래프 블록 `source` | 학교 아이디 + 기록 양식 이름 | 바꿔 쓰기 + 맞추기 |
| 그래프 `categoryField`, `series[].field`, `filters[]` | 항목 이름·값 | 맞추기 |
| `issue.approvalLine.steps[].approver`, `circulation.users` | 사람 | 빼기. 저장 API가 계정을 다시 찾고 없으면 400이라(`controllers/formIssue.js` 33-47) 그대로 보내면 실패한다 |
| `issue.view`·`request`·`direct`, 단계 이름 | 없음(정책) | 그대로 |

경로 표기에서 주의할 것:

- **`/`를 `//`로 통째로 바꾸면 안 된다.** 새 표기에서도 `1학기/성취도`, `연도별/세특`처럼 `/` 하나가 항목 이름의 일부다. 옛 표기는 앞의 두 구분자만 바꾼다: `s/evaluation/1학기/점수` → `s//evaluation//1학기/점수`.
- 옛 `/` 표기를 `//`로 바꿔 주는 코드는 없다. `/`로 자르는 곳은 편집기에 이름을 보여 주는 두 곳뿐이다(`frontend/src/editor/blocks/table/DataCell.tsx` 26, `frontend/src/utils/alterFormBlocks.ts` 22).
- 이름만 가리키는 조건(`dataFilter` 등)은 학교 아이디가 없어 앞부분 바꿔 쓰기로 잡히지 않는다. 따로 훑어야 한다.

### 2.5 지금 있는 옮기기 수단

| 수단 | 옮기는 것 | 근거 |
| :--- | :--- | :--- |
| 내려받기(화면) | `Form` 문서 **전체**: `_id`, 작성자, 열람 예외의 사람, 결재자까지 | `frontend/src/pages/admin/forms/Index.tsx` 357-364 |
| 올리기(화면) | `title`·`type`·`data`만 읽어 새로 만든다. 블록에 `id`만 있으면 통과 | `frontend/src/utils/formImport.ts` 19-48 |
| 복제 | `type`·`title`·`data` | `backend/src/controllers/forms.js` 117-139 |
| 학기에 지정 | `title`·`data`의 사본. 원본을 고쳐도 학기에는 반영되지 않는다 | `backend/src/controllers/seasons.js` 855-950 |
| 학기 JSON(`copyFromData`) | 시간표·강의계획서 양식 사본 포함 | `seasons.js` 153-212 |

올리기가 권한·발급 설정·작성자를 읽지 않으므로 받는 쪽에는 사람 정보가 들어가지 않는다. 그러나 **내려받은 파일에는 실려 있어** 파일을 밖에 건네면 이름과 아이디가 함께 나간다. 내보낼 때 빼야 한다. 학교 아이디 바꿔 쓰기와 `data` 안쪽 검사는 어디에도 없다.

### 2.6 `__reactFiber$…` 키

원인을 찾지 못했다. 지금 편집기에서 블록에 값을 쓰는 곳을 모두 읽었지만 DOM 요소나 이벤트를 통째로 넣는 경로가 없다. 저장소 이력이 2024-11-29에서 잘려 그 이전 코드는 볼 수 없다. 가장 그럴듯한 설명은 그 이전의 자료 연결 창이 글자 대신 DOM 노드를 `dataText`에 넣었다는 것이나, 확인하지 못한 추측이다. 실제 자료에서 그 키가 든 문서의 위치(`dataText[]` 원소 안인지)와 `updatedAt`을 보면 가릴 수 있다.

확인된 것은 **지금도 그대로 퍼진다**는 점이다. 수정(`controllers/forms.js` 262-264), 복제, 올리기, 학기에 지정, 발급본 모두 `data`를 걸러 내지 않는다.

---

## 3. 기록 양식 (School.formArchive)

`backend/src/models/School.js` 49-111. 항목과 칸에 id가 없고 **이름이 곧 키**다. 양식 정의 안에는 사람·학교 아이디·파일 키가 없다. 깨지는 곳은 이 정의를 이름으로 가리키는 바깥 자료다.

| 항목 | 무엇에 묶이는가 | 옮길 때 |
| :--- | :--- | :--- |
| `formArchive[].label` | 이름 참조: 학생 값(`Archive.data[항목]`), 출력 양식 경로, 목표 표시(`archive:<항목>`), 기록 화면 주소 | 그대로. 받는 학교의 목록·휴지통과 겹치면 맞추기. 이름을 바꾸면 함께 옮기는 출력 양식도 바꿔 쓰기 |
| `[].dataType` | 학생 값의 모양(목록/한 벌) | 그대로. 같은 이름이 있고 모양이 다르면 덮지 말고 막기 |
| `[].fields[].label` | 이름 참조: 학생 값의 칸, 출력 양식 경로, 파일 서명 | 그대로. 빈 이름·중복·`//`·`.`·`$` 검사 |
| `[].fields[].type` | `dataType`에 따라 쓸 수 있는 종류가 다르다(목록: 글·선택·숫자, 한 벌: 글·파일·사진) | 그대로 + 허용 값 검사 |
| `type: "file"`·`"file-image"` | 정의에는 종류만 있다. 파일 키(`<학원 아이디>/archive/…`)는 학생 값에 있다 | 정의는 그대로. 학생 값은 빼기 |
| `[].fields[].options` | 학교 말(학년·반·사람 이름) | 그대로. 미리 보기에서 맞추기 |
| `total`, `runningTotal` | 출력 양식 경로의 `[합산]`·`[누계합산]` | 그대로 |
| `authTeacher` | 「담당 학생」 값은 담임·부담임 등록(`Registration.teacher`·`subTeacher`)에 기댄다. 값 자체에는 사람이 없다 | 그대로. 받는 학교가 담임을 등록하지 않으면 아무 교사도 못 본다는 것을 알리기 |
| `authStudent`, `authParent`, `authManager` | 역할 | 그대로 |
| `deletedFormArchive`(휴지통) | 그 학교의 삭제 이력 | 빼기. 받는 학교의 휴지통은 이름 겹침 검사에만 쓴다 |
| 학생 값(`Archive.data`) | 사람·파일 | 빼기 |

옮길 때의 제약:

- 저장 API(`PUT /schools/:_id/formArchive`, `controllers/schools.js` 365-443)는 **목록 전체를 바꾼다.** 보낸 목록에 없는 기존 항목은 휴지통으로 간다. 옮겨 넣을 때는 지금 목록에 합쳐서 보내야 한다.
- 휴지통에 있는 이름은 새로 쓸 수 없다(`FORM_LABEL_IN_TRASH`).
- 이름 바꾸기라는 개념이 서버에 없다. 「옛 항목 휴지통 + 새 항목」이 되어 학생 값이 옛 이름에 남는다.
- Alter의 `manage_record_form`은 이름 길이·금지 글자·종류 제한을 보는데(`alter/tools/lib/recordFormPlan.js`), 화면이 쓰는 저장 API에는 그 검사가 없다. 변환기는 Alter 쪽 검사를 따르는 편이 안전하다.

---

## 4. 평가 항목 (Season.formEvaluation)

`backend/src/models/Season.js` 133-159. 기록 양식처럼 id가 없고 이름이 키다.

| 항목 | 무엇에 묶이는가 | 옮길 때 |
| :--- | :--- | :--- |
| `formEvaluation[].label` | 이름 참조: 평가 값(`Enrollment.evaluation[항목]`), 등록마다의 사본(`Registration.formEvaluation`), 출력 양식 경로, 목표 표시(`enrolled:eval:<항목>`·`mentoring:eval:<항목>`) | 그대로. 같은 학년도 다른 학기와 이름 맞추기 |
| `[].type` | 없음. 비어 있으면 기본값이 채워지지 않는다(스키마 오타, 5절) | 비면 `"input"`으로 바꿔 쓰기 |
| `[].options` | 학교 말(성취 등급 등) | 그대로. 미리 보기에서 맞추기 |
| `[].combineBy` | `"year"`는 같은 학교·같은 학년도 글자·**교과 배열이 똑같은** 수업끼리 값을 함께 쓴다(`services/evaluationSiblings.js` 20-45) | 그대로. `year`면 같은 학년도 학기에 같은 항목이 있는지 알려 맞추기 |
| `[].authOption` | 역할 | 그대로 + 허용 값 검사 |
| `[].auth` | `authOption`에서 나오는 값인데 **화면이 계산해 보낸다.** 서버는 만들지도 견주지도 않고, 읽을 때는 `auth`가 먼저다 | 빼고, 받는 쪽에서 `authOption`으로 다시 계산해 바꿔 쓰기 |
| 받는 학기의 기존 평가 값 | 하나라도 있으면 평가 항목 저장이 409 | 넣기 전에 확인 |
| `Registration.formEvaluation` | 등록마다의 사본 | 옮기지 않는다. 저장 API를 거치면 맞춰진다 |
| 평가 값(`Enrollment.evaluation`) | 사람·수업 | 빼기 |
| (딸린 것) `Season.term` | 출력 양식 경로의 `<학기 이름>/<항목>` | 출력 양식을 함께 옮기면 맞추기 |
| (딸린 것) `Season.subjects.label`·`data` | `combineBy` 묶음, 출력 양식의 교과 열 | 선택으로 함께 옮기기 |
| (딸린 것) `permission…V2.exceptions`, `aiSettings`의 파일 | 사람·파일 | 빼기(`copyFromData`가 올릴 때 비운다) |

학기 JSON은 권한 예외의 이름·아이디와 AI 참고 파일 키를 실은 채 내려간다. 서버가 올릴 때 버릴 뿐이다. 새 형식은 내보낼 때 빼야 한다.

---

## 5. 조사 중 찾은 버그

고치지 않았다. 「실행」은 자동 시험이나 임시 시험으로 직접 돌려 본 것, 「코드」는 읽어서 확인한 것이다.

### 보드 활동

| # | 내용 | 근거 | 확인 |
| :--- | :--- | :--- | :--- |
| A1 | 내려받아 다시 올리면 조건부 표시가 없는 칸을 가리킨다 | `altForms.js` 632-653, `ensureFieldIds` | 실행 |
| A2 | 비공개·멤버 제한 활동을 올리면 보드 전체에 공개되고 「새 활동」 알림 사건이 난다 | `altForms.js` 738-768 | 실행(공개), 코드(알림) |
| A3 | 내려받은 파일에 결재자·회람 대상·결재 그룹 구성원의 계정 번호·아이디·이름이 실린다 | `altForms.js` 648-655 | 실행 |
| A4 | 첨부 파일이 든 활동은 다른 학원에 올릴 수 없다(400). 화면에 까닭이 드러나는지는 보지 않았다 | `altForms.js` 55-65 | 실행 |
| A5 | 잘못된 파일(모르는 칸 종류, `formData: null`)을 올리면 400이 아니라 500이다 | `altForms.js` 703, 738 | 실행 |
| A6 | 올리기가 결재자 계정이 그 학원에 있는지 보지 않는다. 같은 칸 id가 둘인 파일도 받는다 | `altForms.js` 715-749 | 실행 |
| A7 | 웹앱 활동(`kind: "app"`)을 내려받으면 본문 없는 보통 활동 파일이 나온다 | `altForms.js` 629-676 | 코드 |
| A8 | 내려받은 파일에 Mongoose가 붙인 안쪽 `_id`가 실린다 | 같은 곳 | 실행 |

### 관리자 양식

| # | 내용 | 근거 | 확인 |
| :--- | :--- | :--- | :--- |
| F1 | 옛 `/` 표기 자료 연결은 문서에서 빈칸인데 편집기에는 정상으로 보인다 | `DataCell.tsx` 26 대 `ParsedTableBlock.tsx` 68, 260 | 코드 |
| F2 | 편집기 칸이 `1학기/성취도`를 `성취도`로만 보여, 학기가 다른 두 칸이 똑같이 보인다 | `DataCell.tsx` 26, 33 | 코드 |
| F3 | 출력 양식 내려받기가 작성자·열람 예외·결재자를 함께 내보낸다 | `pages/admin/forms/Index.tsx` 357-364 | 코드 |
| F4 | `__reactFiber$…` 같은 쓰레기 키를 수정·복제·올리기·학기 지정·발급이 걸러 내지 않는다(원인은 못 찾음, 2.6) | `forms.js` 127-133, 262-264 | 코드 |
| F5 | 올리기가 `data` 안쪽을 보지 않아, `dataRepeat.by`나 `location`이 빠진 파일은 문서 화면을 죽인다 | `formImport.ts` 29, `ParsedTableBlock.tsx` 68, 260 | 코드 |
| F6 | 복제와 수정이 이름 겹침을 보지 않는다(만들 때만 본다) | `forms.js` 72-81, 127-133, 262 | 코드 |
| F7 | 기록 항목 이름을 바꿔도 출력 양식의 경로가 따라가지 않아 빈칸이 된다 | `schools.js` 404-436 | 코드 |
| F8 | 표 글 칸은 서식을 HTML로 저장하는데 문서는 글자로 그린다. 요일 칸에 서식이 있으면 `time.day`에 HTML이 들어간다 | `RichTextField.tsx` 101-110, `ParsedTableBlock.tsx` 240-248, 413 | 코드. 화면 확인 필요 |
| F9 | Alter 수정안의 행 추가가 `dataRepeat.index`를 옮기지 않는다(편집기는 #2495에서 고침) | `frontend/src/utils/formDraftApply.ts` 98-109 | 코드 |
| F10 | `Form`에 학교 칸이 없는데 권한 검사가 `form.school`을 읽어, 학교별 제한이 작동하지 않는다 | `middleware/schoolManagerAuth.js` 92-102, `printForms.js` 38 | 코드. 의도일 수 있음 |

### 기록 양식 · 평가 항목 · 학기

| # | 내용 | 근거 | 확인 |
| :--- | :--- | :--- | :--- |
| R1 | 기록 양식 저장이 칸 종류·권한 값을 검사하지 않는다(`runValidators` 없음) | `schools.js` 429-437 | 코드 |
| R2 | 화면에서 기록 항목·칸 이름을 바꾸면 경고 없이 학생 값이 보이지 않고, 옛 이름으로 되돌리기는 휴지통에 막힌다 | `schools.js` 408-433 | 코드 |
| R3 | 이름에 `%`가 든 기록 항목은 복원·완전 삭제가 500일 수 있다(이미 푼 값을 다시 `decodeURIComponent`) | `schools.js` 626, 691 | 코드 |
| R4 | 기록 항목 이름에 `/`·`?`·`#`가 있으면 기록 화면 주소가, `//`가 있으면 출력 양식 경로가 깨진다 | `layout/sidebar/SidebarData.tsx` 131-172 | 코드(추정) |
| R5 | (보안 의심) 기록 파일 서명이 키의 둘째 조각이 `archive`인지만 보고 학원 접두어를 보지 않는다. 기록에 저장하는 키 값도 검사하지 않는다 | `controllers/files.js` 133-155 | 코드. 실행 안 함 |
| E1 | `Season.formEvaluation[].type`의 기본값이 `defualt` 오타라 채워지지 않는다. `type` 없이 들어온 항목은 AI 평가 초안 대상에서 빠진다 | `models/Season.js` 139, `services/aiSkills.js` 1303-1318 | 코드 |
| E2 | `auth`가 없는 평가 항목이면 학생 쪽에서 오류가 난다(`item.auth.view.student`) | `controllers/enrollments.js` 433-436 | 코드 |
| E3 | 학기 JSON 올리기(`copyFromData`)가 평가 항목 이름 중복을 보지 않고, 잘못된 값은 500이다 | `seasons.js` 189-211 | 코드 |
| E4 | 학기 복사(`copyFrom`)가 원본 학기의 학교를 확인하지 않는다. 권한과 중복 검사는 요청의 학교로, 저장은 원본의 학교로 한다 | `seasons.js` 133-235 | 코드. 실행 안 함 |
| E5 | `combineBy: "year"` 항목을 저장하면 그 항목이 없는 같은 학년도 다른 학기에도 값이 쓰여, 그 학기 평가 양식이 잠긴다 | `enrollments.js` 614-621 | 코드 |
| E6 | 학기 복사로 AI 참고 파일 키가 두 학기에 공유되고, 한쪽에서 지우면 원본 파일이 지워진다 | `seasons.js` 226, 1470-1479 | 코드 |
| E7 | 안내 문서는 등록 복사가 「선택」이라 하지만 `copyFrom`은 늘 등록을 복사한다 | `documentation/admin-guide/season-management.md` 82, 93 | 코드 |

R5와 E4는 권한에 걸린 것이라 따로 이슈로 다루는 편이 좋다.

---

## 6. 다음 단계(변환기)에 넘기는 것

1. 보드 활동의 칸 목록을 한 곳에 두고 복제·내려받기·올리기가 함께 쓴다. 왕복 시험의 「알려진 차이」 기대값을 그때 바꾼다.
2. 내보낼 때 사람 정보와 안쪽 `_id`를 뺀다. 올릴 때 버리는 지금 방식으로는 파일에 남는다.
3. 출력 양식은 학교 아이디를 자리표시로 바꿔 쓰고, 필요한 이름 목록(기록 양식·칸·합산 여부, 학기 이름, 평가 항목, 교과 머리, 조건값)을 파일에 함께 실어 받는 쪽에서 맞춘다. 견줄 목록을 만드는 함수는 이미 있다(`backend/src/services/formDraft.js`의 `buildFormDraftDataCatalog`).
4. 기록 양식과 평가 항목은 새 저장 경로를 만들지 말고 지금의 저장 API를 거친다. 그 앞에 검사(빈 이름, 허용 값, 종류 제한, `auth` 다시 계산)를 둔다.
5. 옛 `/` 표기와 쓰레기 키가 실제 자료에 얼마나 있는지는 시험 서버 자료로 세어 봐야 한다. 이 조사에서는 보지 않았다.
