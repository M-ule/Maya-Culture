// Heroes of History Wiki → Allied Cultures → Quests. Step numbers follow the wiki.
const RESOURCE_QUEST_GROUPS = [
  ["이벤트 시작",[["raw-1-1","개별 퀘스트 1",{"카카오":30}],["raw-1-2","개별 퀘스트 2",{"카카오":50}],["raw-1-3","개별 퀘스트 3",{"카카오":100}],["raw-1-complete","묶음 완료",{"카카오":250}]]],
  ["신들의 돌",[["raw-2-1","개별 퀘스트 1",{"카카오":100}],["raw-2-2","개별 퀘스트 2",{"카카오":200}],["raw-2-3","개별 퀘스트 3",{"카카오":350}],["raw-2-complete","묶음 완료",{"카카오":1500}]]],
  ["노동력",[["raw-3-1","개별 퀘스트 1",{"카카오":500}],["raw-3-2","개별 퀘스트 2",{"카카오":1000}],["raw-3-3","개별 퀘스트 3",{"카카오":900}],["raw-3-4","개별 퀘스트 4",{"카카오":870}],["raw-3-complete","묶음 완료",{"옥":300,"흑요석":250}]]],
  ["신성한 작업장의 기초",[["raw-4-1","개별 퀘스트 1",{"카카오":750}],["raw-4-2","개별 퀘스트 2",{"옥":20}],["raw-4-3","개별 퀘스트 3",{"카카오":800}],["raw-4-4","개별 퀘스트 4",{"흑요석":15}],["raw-4-5","개별 퀘스트 5",{"카카오":900}],["raw-4-complete","묶음 완료",{"카카오":2500}]]],
  ["잊힌 신전",[["raw-5-1","개별 퀘스트 1",{"옥":1000}],["raw-5-2","개별 퀘스트 2",{"흑요석":750}],["raw-5-3","개별 퀘스트 3",{"카카오":300}],["raw-5-complete","묶음 완료",{"카카오":2500}]]],
  ["신성한 힘을 향한 길",[["raw-6-1","개별 퀘스트 1",{"카카오":1500}],["raw-6-2","개별 퀘스트 2",{"옥":1000}],["raw-6-3","개별 퀘스트 3",{"흑요석":800}],["raw-6-4","개별 퀘스트 4",{"흑요석":1500}],["raw-6-5","개별 퀘스트 5",{"옥":2000}],["raw-6-6","개별 퀘스트 6",{"카카오":4000}],["raw-6-7","개별 퀘스트 7",{"카카오":5000}],["raw-6-8","개별 퀘스트 8",{"카카오":8000}]]],
  ["마지막 고비",[["raw-7-1","개별 퀘스트 1",{"카카오":15000}],["raw-7-2","개별 퀘스트 2",{"카카오":20000}],["raw-7-3","개별 퀘스트 3",{"깃털":3000}],["raw-7-4","개별 퀘스트 4",{"옥":20000}],["raw-7-5","개별 퀘스트 5",{"흑요석":15000}],["raw-7-6","개별 퀘스트 6",{"카카오":50000}],["raw-7-7","개별 퀘스트 7",{"카카오":90000}],["raw-7-8","개별 퀘스트 8",{"카카오":120000}],["raw-7-9","개별 퀘스트 9",{"카카오":150000}]]],
  ["불가사의 1단계",[["raw-10-1","개별 퀘스트 1",{"카카오":150}],["raw-10-2","개별 퀘스트 2",{"카카오":380}],["raw-10-3","개별 퀘스트 3",{"카카오":1500}],["raw-10-4","개별 퀘스트 4",{"카카오":3000}]]],
  ["불가사의 2단계",[["raw-11-1","개별 퀘스트 1",{"카카오":5250}],["raw-11-2","개별 퀘스트 2",{"카카오":7500}],["raw-11-4","개별 퀘스트 4",{"카카오":12000}]]],
  ["불가사의 3단계",[["raw-12-1","개별 퀘스트 1",{"카카오":115000}]]]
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

function renderResourceQuests(selected, available = true, sharedCurrency = []) {
  const totals = resourceQuestTotals(selected);
  const entries = RESOURCE_QUEST_GROUPS.flatMap(([group, rows]) => rows.map(([id, step, items]) => [
    id, step === '묶음 완료' ? group + ' 보상' : group + ' · ' + step, items, selected?.[id] === true,
  ]));
  const panels = [
    ['resourceQuestPanel', entries, Object.entries(totals).filter(([name]) => name !== RESOURCE_QUEST_CURRENCY),
      name => name !== RESOURCE_QUEST_CURRENCY],
    ['currencyQuestPanel', entries.concat(sharedCurrency.map(([id, title, items, checked]) => [id, title+' 보상', items, checked])),
      [[RESOURCE_QUEST_CURRENCY, (totals[RESOURCE_QUEST_CURRENCY] || 0) + sharedCurrency.reduce((sum, [, , items, checked]) =>
        sum + (checked ? items[RESOURCE_QUEST_CURRENCY] : 0), 0)]].filter(([, amount]) => amount > 0),
      name => name === RESOURCE_QUEST_CURRENCY],
  ];
  for (const [panelId, candidates, selectedItems, includes] of panels) {
    const panel = document.getElementById(panelId);
    panel.hidden = !available;
    if (!available) continue;
    const options = panel.querySelector('.quest-reward-options');
    const rows = candidates.flatMap(([id, title, items, checked]) => {
      const amounts = Object.entries(items).filter(([name]) => includes(name));
      return amounts.length ? [[id, title, amounts, checked]] : [];
    });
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
    status.textContent = selectedItems.length ? '선택한 보상 · ' + formatResourceQuestItems(selectedItems) : '';
    status.hidden = !selectedItems.length;
  }
}

function formatResourceQuestItems(items) {
  return items.map(([name, amount]) =>
    (RESOURCE_QUEST_LABELS[name] || name) + ' +' + amount.toLocaleString('ko-KR')
  ).join(' · ');
}

function bindResourceQuests(onChange, onSharedChange = onChange) {
  for (const panelId of ['resourceQuestPanel', 'currencyQuestPanel']) {
    document.getElementById(panelId).addEventListener('change', event => {
      const id = event.target.dataset.resourceQuest;
      if (!id) return;
      if (Object.hasOwn(RESOURCE_QUEST_ITEMS, id)) onChange(id, event.target.checked);
      else if (panelId === 'currencyQuestPanel') onSharedChange(id, event.target.checked);
    });
  }
}
