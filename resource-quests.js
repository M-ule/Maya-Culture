// Heroes of History Wiki → Allied Cultures → Quests. Step numbers follow the wiki.
const RESOURCE_QUEST_GROUPS = [
  ["신들의 돌",[["raw-2-complete",null,{"카카오":1500}]]],
  ["노동력",[["raw-3-2",2,{"카카오":1000}],["raw-3-complete",null,{"옥":300,"흑요석":250}]]],
  ["신성한 작업장의 기초",[["raw-4-complete",null,{"카카오":2500}]]],
  ["잊힌 신전",[["raw-5-1",1,{"옥":1000}],["raw-5-2",2,{"흑요석":750}],["raw-5-complete",null,{"카카오":2500}]]],
  ["신성한 힘을 향한 길",[["raw-6-1",1,{"카카오":1500}],["raw-6-2",2,{"옥":1000}],["raw-6-3",3,{"흑요석":800}],["raw-6-4",4,{"흑요석":1500}],["raw-6-5",5,{"옥":2000}],["raw-6-6",6,{"카카오":4000}],["raw-6-7",7,{"카카오":5000}],["raw-6-8",8,{"카카오":8000}]]],
  ["마지막 고비",[["raw-7-1",1,{"카카오":15000}],["raw-7-2",2,{"카카오":20000}],["raw-7-3",3,{"깃털":3000}],["raw-7-4",4,{"옥":20000}],["raw-7-5",5,{"흑요석":15000}],["raw-7-6",6,{"카카오":50000}],["raw-7-7",7,{"카카오":90000}],["raw-7-8",8,{"카카오":120000}],["raw-7-9",9,{"카카오":150000}]]],
  ["불가사의 1단계",[["raw-10-3",3,{"카카오":1500}],["raw-10-4",4,{"카카오":3000}]]],
  ["불가사의 2단계",[["raw-11-1",1,{"카카오":5250}],["raw-11-2",2,{"카카오":7500}],["raw-11-4",4,{"카카오":12000}]]],
  ["불가사의 3단계",[["raw-12-1",1,{"카카오":115000}]]]
];
const RESOURCE_QUEST_LABELS = {};
const RESOURCE_QUEST_CURRENCY = "카카오";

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
        '<label><input type="checkbox" data-resource-quest="' + id + '">' +
        '<span><strong>' + title + '</strong><small>' + formatResourceQuestItems(amounts) + '</small></span></label>'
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
