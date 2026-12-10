// Heroes of History Wiki → Allied Cultures → Quests. Step numbers follow the wiki.
const RESOURCE_QUEST_GROUPS = [
  ["마지막 고비",[["raw-7-3",3,{"깃털":3000}],["raw-7-4",4,{"옥":20000}],["raw-7-5",5,{"흑요석":15000}]]]
];
const RESOURCE_QUEST_LABELS = {};
const RESOURCE_QUEST_CURRENCY = "카카오";

// Completion requirements paraphrased from https://heroesofhistory.wiki/allied-cultures#quests
const QUEST_CONDITIONS = {
  "raw-7-3": "Lv.3 새장 2개 보유 및 ‘머리장식 제작’ 연구 완료.",
  "raw-7-4": "Lv.3 머리장식 작업장 1개 또는 Lv.4 호화 작업장 1개 보유.",
  "raw-7-5": "마야 기술 23개 연구 완료 및 Lv.4 건물 8개 보유.",
  "sacred": "전체 8단계 완료. 마지막 단계 조건은 마야 기술 18개 연구 완료 및 지정된 행복도 이상인 건물 10개 보유. 위키에서 행복도 수치 확인 불가.",
  "final": "전체 9단계 완료. 마지막 단계 조건은 마야 기술 44개 연구 완료 및 Lv.6 건물 20개 보유.",
};

function questRewardOption(id, title, amounts, checkboxMarkup) {
  const condition = QUEST_CONDITIONS[id];
  const escape = value => value.replace(/[&"<>]/g, char => ({'&':'&amp;', '"':'&quot;', '<':'&lt;', '>':'&gt;'}[char]));
  const help = condition
    ? '<button type="button" class="info-tip" aria-label="' + escape(title + ' 완료 조건') +
      '" data-tip="' + escape(condition) + '">i</button>'
    : '';
  return '<div class="quest-reward-option"><label>' + checkboxMarkup + '<span><strong>' +
    escape(title) + '</strong><small>' + escape(amounts) + '</small></span></label>' + help + '</div>';
}

const RESOURCE_QUEST_ITEMS = Object.fromEntries(
  RESOURCE_QUEST_GROUPS.flatMap(([, entries]) => entries.map(([id, , items]) => [id, items]))
);

function normalizeResourceQuests(saved) {
  return Object.fromEntries(Object.keys(RESOURCE_QUEST_ITEMS)
    .filter(id => saved?.[id] === true).map(id => [id, true]));
}

function resourceQuestTotals(selected) {
  const totals = {};
  for (const [id, checked] of Object.entries(selected || {})) {
    if (checked !== true || !Object.hasOwn(RESOURCE_QUEST_ITEMS, id)) continue;
    for (const [name, amount] of Object.entries(RESOURCE_QUEST_ITEMS[id])) {
      totals[name] = (totals[name] || 0) + amount;
    }
  }
  return totals;
}

const RESOURCE_QUEST_AREAS = {"base":["옥","흑요석","깃털"]};

function renderResourceQuests(selected, available = true, sharedRewards = []) {
  const entries = RESOURCE_QUEST_GROUPS.flatMap(([group, rows]) => rows.map(([id, step, items]) => [
    id, step === null ? group : group + ' · ' + step, items, selected?.[id] === true,
  ])).concat(sharedRewards);
  for (const panel of document.querySelectorAll('[data-resource-quest-area]')) {
    const area = panel.dataset.resourceQuestArea;
    const names = area === 'currency' ? [RESOURCE_QUEST_CURRENCY] : RESOURCE_QUEST_AREAS[area];
    const rows = entries.flatMap(([id, title, items, checked]) => {
      const amounts = Object.entries(items).filter(([name]) => names.includes(name));
      return amounts.length ? [[id, title, amounts, checked]] : [];
    });
    panel.hidden = !available || rows.length === 0;
    if (panel.hidden) continue;

    const options = panel.querySelector('.quest-reward-options');
    if (!options.hasChildNodes()) {
      options.innerHTML = rows.map(([id, title, amounts]) =>
        questRewardOption(id, title, formatResourceQuestItems(amounts),
          '<input type="checkbox" data-resource-quest="' + id + '">')
      ).join('');
    }
    const selections = new Map(rows.map(([id, , , checked]) => [id, checked]));
    for (const input of options.querySelectorAll('input')) {
      input.checked = selections.get(input.dataset.resourceQuest) === true;
    }
    const status = panel.querySelector('.resource-quest-totals');
    if (status) {
      const total = rows.reduce((sum, [, , amounts, checked]) => sum + (checked ? amounts[0][1] : 0), 0);
      status.textContent = total ? '선택 합계 · ' + formatResourceQuestItems([[RESOURCE_QUEST_CURRENCY, total]]) : '';
      status.hidden = !total;
    }
  }
}

function formatResourceQuestItems(items) {
  return items.map(([name, amount]) =>
    (RESOURCE_QUEST_LABELS[name] || name) + ' +' + amount.toLocaleString('ko-KR')
  ).join(' · ');
}

function bindResourceQuests(onChange, onSharedChange = onChange) {
  for (const panel of document.querySelectorAll('[data-resource-quest-area]')) {
    panel.addEventListener('change', event => {
      const id = event.target.dataset.resourceQuest;
      if (!id) return;
      if (Object.hasOwn(RESOURCE_QUEST_ITEMS, id)) onChange(id, event.target.checked);
      else onSharedChange(id, event.target.checked);
    });
  }
}

// Heroes of History Wiki → Allied Cultures → Quests, in displayed order.
const CITY_QUEST_EVENT_TITLES = {"티칼": "신성한 만남", "치첸이트사": "차크의 쇠락하는 세노테", "사일 궁전": "문턱에 선 경쟁자들"};

function cityQuestlines(wonder) {
  if (!Object.hasOwn(CITY_QUEST_EVENT_TITLES, wonder)) return [];

  const wonderStage = level => wonder + " Lv." + level + " 달성.";
  return [
    [CITY_QUEST_EVENT_TITLES[wonder], [
      ["‘마야의 부상’ 연구 완료.", {"카카오": 30}],
      ["Lv.1 일꾼 주택 4채 보유 및 Lv.1 사제 주택 2채 보유.", {"카카오": 50}],
      ["카카오 15 수집.", {"카카오": 100}],
    ], {"카카오": 250}],
    ["신들의 돌", [
      ["‘지속 가능한 채굴’ 연구 완료.", {"카카오": 100}],
      ["Lv.1 옥 채석장 1개 보유 및 Lv.1 흑요석 채석장 1개 보유.", {"카카오": 200}],
      ["옥 10개 수집 및 흑요석 5개 수집.", {"카카오": 350}],
    ], {"카카오": 1500}],
    ["노동력", [
      ["‘쇼콜라틀’ 연구 완료 및 영토 4칸 확보.", {"카카오": 500}],
      ["Lv.2 일꾼 주택 3채 보유 또는 Lv.2 호화 주택 2채 보유.", {"카카오": 1000}],
      ["Lv.2 사제 주택 2채 보유 또는 Lv.2 호화 주택 2채 보유.", {"카카오": 900}],
      ["카카오 125 수집.", {"카카오": 870}],
    ], {"옥": 300, "흑요석": 250}],
    ["신성한 작업장 기반", [
      ["‘석조 조각’ 연구 완료.", {"카카오": 750}],
      ["Lv.1 마스크 작업장 1개 보유 또는 Lv.1 호화 작업장 1개 보유.", {"옥": 20}],
      ["마스크 10개 수집.", {"카카오": 800}],
      ["Lv.1 달력돌 작업장 1개 보유 또는 Lv.1 호화 작업장 1개 보유.", {"흑요석": 15}],
      ["달력돌 8개 수집.", {"카카오": 900}],
    ], {"카카오": 2500}],
    ["잊힌 힘의 성소", [
      ["‘의식 장소’ 연구 완료.", {"옥": 1000}],
      ["Lv.2 수정 샘 1개 보유 또는 Lv.2 마그마 사원 1개 보유.", {"흑요석": 750}],
      ["지정된 행복도 이상인 건물 4개 보유(요구 수치 미확인).", {"카카오": 300}],
    ], {"카카오": 2500}],
    ["신성한 힘으로 가는 길", [
      ["마야 기술 9개 연구 완료 및 Lv.2 건물 8개 보유.", {"카카오": 1500}],
      ["Lv.2 의식 장소 2개 보유 및 지정된 행복도 이상인 건물 8개 보유(요구 수치 미확인).", {"옥": 1000}],
      ["Lv.2 채석장 4개 보유.", {"흑요석": 800}],
      ["Lv.2 마스크 작업장 1개 보유 및 Lv.2 달력돌 작업장 1개 보유.", {"흑요석": 1500}],
      ["마야 기술 10개 연구 완료 및 Lv.3 일꾼 주택 3채 보유.", {"옥": 2000}],
      ["‘의식용 단검’ 연구 완료 및 Lv.2 단검 작업장 1개 보유.", {"카카오": 4000}],
      ["마야 기술 15개 연구 완료 및 Lv.3 건물 10개 보유.", {"카카오": 5000}],
      ["마야 기술 18개 연구 완료 및 지정된 행복도 이상인 건물 10개 보유(요구 수치 미확인).", {"카카오": 8000}],
    ], {"카카오": 100000, "마스크": 5000, "달력돌": 4000, "단검": 3000}],
    ["마지막 고비", [
      ["Lv.3 작업장 3개 보유.", {"카카오": 15000}],
      ["‘새 기르기’ 연구 완료 및 영토 15칸 확보.", {"카카오": 20000}],
      ["Lv.3 새장 2개 보유 및 ‘머리장식 제작’ 연구 완료.", {"깃털": 3000}],
      ["Lv.3 머리장식 작업장 1개 보유 또는 Lv.4 호화 작업장 1개 보유.", {"옥": 20000}],
      ["마야 기술 23개 연구 완료 및 Lv.4 건물 8개 보유.", {"흑요석": 15000}],
      ["마야 기술 28개 연구 완료 및 Lv.5 의식 장소 3개 보유.", {"카카오": 50000}],
      ["지정된 행복도 이상인 건물 15개 보유(요구 수치 미확인).", {"카카오": 90000}],
      ["마야 기술 34개 연구 완료 및 Lv.5 건물 15개 보유.", {"카카오": 120000}],
      ["마야 기술 44개 연구 완료 및 Lv.6 건물 20개 보유.", {"카카오": 150000}],
    ], {"마스크": 10000, "달력돌": 8000, "단검": 10000, "머리장식": 3500}],
    ["불가사의 1단계", [
      [wonderStage(1), {"카카오": 150}],
      [wonderStage(3), {"카카오": 380}],
      [wonderStage(5), {"카카오": 1500}],
      [wonderStage(10), {"카카오": 3000}],
    ], {"마야 균열 토큰": 2}],
    ["불가사의 2단계", [
      [wonderStage(15), {"카카오": 5250}],
      [wonderStage(20), {"카카오": 7500}],
      [wonderStage(24), {"마야 균열 토큰": 1}],
      [wonderStage(25), {"카카오": 12000}],
    ], {"마야 균열 토큰": 2}],
    ["불가사의 3단계", [
      [wonderStage(30), {"카카오": 115000}],
      [wonderStage(35), {"전설 반물질 조각": 1}],
      [wonderStage(40), {"마야 균열 토큰": 3}],
      [wonderStage(45), {"마야 균열 토큰": 5}],
      [wonderStage(50), {"전설 반물질 조각": 1}],
    ], {"마야 균열 토큰": 15}],
  ];
}

function renderCityQuestlines(wonder, onToggle) {
  const groups = document.getElementById('cityQuestGroups');
  if (groups.dataset.wonder === wonder) return;
  groups.dataset.wonder = wonder;

  const questlines = cityQuestlines(wonder);
  document.getElementById('cityQuestContext').textContent = questlines.length
    ? wonder + ' · 위키 순서. 묶음 완료 보상은 해당 묶음의 모든 퀘스트 완료 시 지급.'
    : wonder + ' · 위키에서 완료 조건과 보상 미확인.';
  const format = reward => formatResourceQuestItems(Object.entries(reward));
  const escape = value => value.replace(/[&<>]/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;'}[char]));

  groups.replaceChildren();
  for (const [index, [title, steps, completion]] of questlines.entries()) {
    const group = document.createElement('details');
    group.className = 'city-quest-group';
    const rows = steps.map(([condition, reward]) =>
      '<li><div class="city-quest-step"><span>' + escape(condition) +
      '</span><strong>' + escape(format(reward)) + '</strong></div></li>'
    ).join('');
    group.innerHTML = '<summary>' + (index + 1) + '. ' + escape(title) + '</summary>' +
      '<ol class="city-quest-steps">' + rows + '</ol>' +
      '<p class="city-quest-completion"><span>묶음 완료 보상</span><strong>' +
      (completion ? escape(format(completion)) : '위키에서 미확인') + '</strong></p>';
    if (onToggle) group.addEventListener('toggle', onToggle);
    groups.append(group);
  }
}
