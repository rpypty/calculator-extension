const HISTORY_KEY = "conversionHistory";
const RATE_KEY = "savedRate";

const rateInput = document.querySelector("#rate");
const amountInput = document.querySelector("#amount");
const resultEl = document.querySelector("#result");
const formulaEl = document.querySelector("#formula");
const saveButton = document.querySelector("#save");
const messageEl = document.querySelector("#message");
const historyListEl = document.querySelector("#history-list");
const emptyHistoryEl = document.querySelector("#empty-history");
const tabButtons = document.querySelectorAll(".tab");
const tabPanels = document.querySelectorAll(".tab-panel");

let historyItems = [];
let saveResetTimer = null;

document.addEventListener("DOMContentLoaded", init);

function init() {
  rateInput.addEventListener("input", () => {
    saveRate(rateInput.value);
    updateResult();
  });
  amountInput.addEventListener("input", updateResult);
  saveButton.addEventListener("click", saveConversion);

  tabButtons.forEach((button) => {
    button.addEventListener("click", () => switchTab(button.dataset.tab));
  });

  loadSavedRate().then(updateResult);
  loadHistory();
}

function parseNumber(value) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");

  if (normalized === "") {
    return null;
  }

  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

function formatNumber(value) {
  const safeValue = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(safeValue);
}

function calculateResult(amount, rate) {
  if (!Number.isFinite(amount) || !Number.isFinite(rate) || rate <= 0 || amount < 0) {
    return 0;
  }

  return amount * rate;
}

async function saveConversion() {
  const rate = parseNumber(rateInput.value);
  const amount = parseNumber(amountInput.value);

  if (!isValidConversion(rate, amount)) {
    showMessage("Введите корректные курс и сумму");
    return;
  }

  const result = calculateResult(amount, rate);
  const item = {
    id: crypto.randomUUID(),
    rate,
    rateText: normalizeRateText(rateInput.value, rate),
    amount,
    result,
    createdAt: new Date().toISOString()
  };

  historyItems = [item, ...historyItems].sort(sortByCreatedAtDesc);
  await chrome.storage.local.set({
    [HISTORY_KEY]: historyItems,
    [RATE_KEY]: rateInput.value
  });
  renderHistory(historyItems);
  showSavedState();
}

async function saveRate(value) {
  await chrome.storage.local.set({ [RATE_KEY]: value });
}

async function loadSavedRate() {
  const data = await chrome.storage.local.get(RATE_KEY);

  if (typeof data[RATE_KEY] === "string") {
    rateInput.value = data[RATE_KEY];
  }
}

async function loadHistory() {
  const data = await chrome.storage.local.get(HISTORY_KEY);
  const storedItems = Array.isArray(data[HISTORY_KEY]) ? data[HISTORY_KEY] : [];

  historyItems = storedItems.sort(sortByCreatedAtDesc);
  renderHistory(historyItems);
}

function renderHistory(items) {
  historyListEl.innerHTML = "";

  if (!items.length) {
    historyListEl.hidden = true;
    emptyHistoryEl.hidden = false;
    return;
  }

  historyListEl.hidden = false;
  emptyHistoryEl.hidden = true;

  const fragment = document.createDocumentFragment();

  items.forEach((item) => {
    const card = document.createElement("article");
    card.className = "history-item";

    const grid = document.createElement("div");
    grid.className = "history-grid";
    grid.append(
      createHistoryColumn("Сумма", formatNumber(item.amount), "history-amount"),
      createHistoryColumn("Курс", getHistoryRateText(item), "history-rate"),
      createHistoryColumn("Результат", formatNumber(item.result), "history-result")
    );

    const time = document.createElement("time");
    time.className = "history-time";
    time.dateTime = item.createdAt;
    time.textContent = formatHistoryTime(item.createdAt);

    card.append(grid, time);
    fragment.append(card);
  });

  historyListEl.append(fragment);
}

function switchTab(tabName) {
  tabButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.tab === tabName);
  });

  tabPanels.forEach((panel) => {
    panel.classList.toggle("is-active", panel.id === `${tabName}-panel`);
  });
}

function updateResult() {
  const rate = parseNumber(rateInput.value);
  const amount = parseNumber(amountInput.value);
  const result = calculateResult(amount, rate);
  const displayRate = rate === null ? "0" : normalizeRateText(rateInput.value, rate);
  const displayAmount = amount === null ? 0 : amount;

  resultEl.textContent = formatNumber(result);
  formulaEl.textContent = `${formatNumber(displayAmount)} при курсе ${displayRate} = ${formatNumber(result)}`;
  clearMessage();
}

function isValidConversion(rate, amount) {
  return Number.isFinite(rate) && Number.isFinite(amount) && rate > 0 && amount >= 0;
}

function normalizeRateText(rawValue, fallbackValue = 0) {
  if (typeof rawValue === "string" && rawValue.trim() !== "") {
    return rawValue.trim().replace(/\s/g, "").replace(".", ",");
  }

  return String(fallbackValue).replace(".", ",");
}

function getHistoryRateText(item) {
  return normalizeRateText(item.rateText, item.rate);
}

function createHistoryColumn(label, value, valueClassName) {
  const column = document.createElement("div");
  column.className = "history-column";

  const labelElement = document.createElement("span");
  labelElement.className = "history-label";
  labelElement.textContent = label;

  const valueElement = document.createElement("span");
  valueElement.className = `history-value ${valueClassName}`;
  valueElement.textContent = value;

  column.append(labelElement, valueElement);
  return column;
}

function formatHistoryTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const now = new Date();
  const todayStart = startOfDay(now);
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(todayStart.getDate() - 1);

  const time = new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);

  if (date >= todayStart) {
    return `Сегодня ${time}`;
  }

  if (date >= yesterdayStart && date < todayStart) {
    return `Вчера ${time}`;
  }

  const dayMonth = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long"
  }).format(date);

  return `${dayMonth} ${time}`;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function sortByCreatedAtDesc(a, b) {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

function showSavedState() {
  clearTimeout(saveResetTimer);
  messageEl.textContent = "";
  saveButton.textContent = "Сохранено";
  saveButton.disabled = true;

  saveResetTimer = setTimeout(() => {
    saveButton.textContent = "Сохранить";
    saveButton.disabled = false;
  }, 900);
}

function showMessage(message) {
  clearTimeout(saveResetTimer);
  saveButton.textContent = "Сохранить";
  saveButton.disabled = false;
  messageEl.textContent = message;
}

function clearMessage() {
  messageEl.textContent = "";
}
