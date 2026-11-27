"use strict";
const VERSION = "1.0.0";
const HAS_FILTER = false;
const STORAGE_KEY = "tourcompanion-data-v1";
const demoMode = new URLSearchParams(location.search).get("demo") === "1";

function initialData() {
  return {
    version: 1,
    trips: [
      { id: "P01", name: "Белые ночи", city: "Санкт-Петербург", budget: 18000 },
      { id: "P02", name: "Выходные на Волге", city: "Казань", budget: 12000 },
      { id: "P03", name: "Музеи и прогулки", city: "Москва", budget: 15000 }
    ],
    stops: [
      { id: "M01", trip: "P01", place: "Эрмитаж", date: "2026-12-01", status: "Посещён" },
      { id: "M02", trip: "P02", place: "Казанский Кремль", date: "2026-12-03", status: "Запланирован" }
    ]
  };
}

const byId = id => document.getElementById(id);
const copy = value => JSON.parse(JSON.stringify(value));

function checkText(value) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 80) {
    throw new Error("Заполните текстовые поля (не более 80 символов).");
  }
  return value.trim();
}

function checkBudget(value) {
  if (typeof value !== "number" && typeof value !== "string") {
    throw new Error("Введите числовой бюджет.");
  }
  const source = String(value).trim().replace(",", ".");
  const number = Number(source);
  if (!/^\d+(\.\d{1,2})?$/.test(source) || !Number.isFinite(number) || number < 0 || number > 100000000) {
    throw new Error("Бюджет должен быть больше нуля и не превышать 100 000 000 руб.");
  }
  return number;
}

function checkDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function nextId(rows, prefix) {
  let number = 1;
  while (rows.some(row => row.id === prefix + String(number).padStart(2, "0"))) number++;
  return prefix + String(number).padStart(2, "0");
}

function addTrip(current, name, city, budget) {
  const updated = copy(current);
  updated.trips.push({
    id: nextId(updated.trips, "P"),
    name: checkText(name),
    city: checkText(city),
    budget: checkBudget(budget)
  });
  return updated;
}

function addStop(current, tripId, place, date) {
  if (!current.trips.some(trip => trip.id === tripId)) throw new Error("Выбранная поездка не найдена.");
  if (!checkDate(date)) throw new Error("Укажите правильную дату.");
  const updated = copy(current);
  updated.stops.push({
    id: nextId(updated.stops, "M"),
    trip: tripId,
    place: checkText(place),
    date,
    status: "Запланирован"
  });
  return updated;
}

function markVisited(current, stopId) {
  const updated = copy(current);
  const stop = updated.stops.find(item => item.id === stopId);
  if (!stop) throw new Error("Пункт маршрута не найден.");
  stop.status = "Посещён";
  return updated;
}

function validateBackup(source) {
  const backup = JSON.parse(source);
  if (!backup || backup.version !== 1 || !Array.isArray(backup.trips) || !Array.isArray(backup.stops)) {
    throw new Error("Неверный формат резервной копии.");
  }
  const identifiers = new Set();
  function checkId(value, prefix) {
    if (typeof value !== "string" || !new RegExp("^" + prefix + "[0-9]{2,}$").test(value) || identifiers.has(value)) {
      throw new Error("В файле обнаружен неправильный или повторяющийся код.");
    }
    identifiers.add(value);
    return value;
  }
  const trips = backup.trips.map(item => ({
    id: checkId(item.id, "P"),
    name: checkText(item.name),
    city: checkText(item.city),
    budget: checkBudget(item.budget)
  }));
  const stops = backup.stops.map(item => {
    const id = checkId(item.id, "M");
    if (!trips.some(trip => trip.id === item.trip)) throw new Error("В маршруте указана отсутствующая поездка.");
    if (!checkDate(item.date) || !["Запланирован", "Посещён"].includes(item.status)) {
      throw new Error("В файле обнаружена неправильная дата или статус.");
    }
    return { id, trip: item.trip, place: checkText(item.place), date: item.date, status: item.status };
  });
  return { version: 1, trips, stops };
}

let data = initialData();
let startMessage = "";
if (!demoMode) {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) data = validateBackup(saved);
  } catch (error) {
    startMessage = "Не удалось прочитать сохранённые данные. Проверьте резервную копию.";
  }
}

function showMessage(id, message, success = true) {
  const element = byId(id);
  element.textContent = message;
  element.className = success ? "ok" : "error";
}

function addTableRow(body, values) {
  const row = document.createElement("tr");
  values.forEach(value => {
    const cell = document.createElement("td");
    if (value instanceof Node) cell.append(value);
    else cell.textContent = value;
    row.append(cell);
  });
  body.append(row);
}

function render() {
  const total = data.trips.reduce((sum, trip) => sum + trip.budget, 0);
  const planned = data.stops.filter(stop => stop.status === "Запланирован").length;
  byId("count").textContent = data.trips.length;
  byId("budget").textContent = total.toLocaleString("ru-RU") + " руб.";
  byId("planned").textContent = planned;

  ["summary", "tripRows"].forEach(id => {
    const body = byId(id);
    body.replaceChildren();
    data.trips.forEach(trip => addTableRow(body, [
      trip.id, trip.name, trip.city, trip.budget.toLocaleString("ru-RU")
    ]));
  });

  const tripSelect = byId("tripSelect");
  const previousTrip = tripSelect.value;
  tripSelect.replaceChildren();
  data.trips.forEach(trip => {
    const option = document.createElement("option");
    option.value = trip.id;
    option.textContent = trip.id + " — " + trip.name;
    tripSelect.append(option);
  });
  if (data.trips.some(trip => trip.id === previousTrip)) tripSelect.value = previousTrip;

  const stopRows = byId("stopRows");
  stopRows.replaceChildren();
  const selectedStatus = HAS_FILTER ? byId("filter").value : "";
  const visibleStops = data.stops.filter(stop => !selectedStatus || stop.status === selectedStatus);
  visibleStops.forEach(stop => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Отметить посещённым";
    button.disabled = stop.status === "Посещён";
    button.addEventListener("click", () => {
      try {
        save(markVisited(data, stop.id));
        showMessage("stopMsg", "Статус изменён.");
      } catch (error) {
        showMessage("stopMsg", error.message, false);
      }
    });
    addTableRow(stopRows, [stop.id, stop.trip, stop.place, stop.date, stop.status, button]);
  });
  byId("backupCount").textContent = "Сейчас в списке: поездок — " + data.trips.length + ", пунктов маршрута — " + data.stops.length + ".";
}

function save(updated) {
  try {
    if (!demoMode) localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    data = updated;
    render();
  } catch (error) {
    throw new Error("Не удалось сохранить данные в браузере.");
  }
}

function openTab(tabId) {
  document.querySelectorAll("main section").forEach(section => {
    section.hidden = section.id !== tabId;
  });
  document.querySelectorAll("nav button").forEach(button => {
    button.classList.toggle("active", button.dataset.tab === tabId);
  });
}

document.querySelectorAll("nav button").forEach(button => {
  button.addEventListener("click", () => openTab(button.dataset.tab));
});

byId("tripForm").addEventListener("submit", event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    save(addTrip(data, form.get("name"), form.get("city"), form.get("budget")));
    event.currentTarget.reset();
    showMessage("tripMsg", "Поездка добавлена.");
  } catch (error) {
    showMessage("tripMsg", error.message, false);
  }
});

byId("stopForm").addEventListener("submit", event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    save(addStop(data, form.get("trip"), form.get("place"), form.get("date")));
    event.currentTarget.reset();
    if (HAS_FILTER) byId("filter").value = "";
    render();
    showMessage("stopMsg", "Пункт маршрута добавлен.");
  } catch (error) {
    showMessage("stopMsg", error.message, false);
  }
});

if (HAS_FILTER) byId("filter").addEventListener("change", render);

byId("export").addEventListener("click", () => {
  const file = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "tourcompanion-backup.json";
  link.click();
  URL.revokeObjectURL(url);
  showMessage("backupMsg", "Резервная копия подготовлена.");
});

byId("import").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const restored = validateBackup(await file.text());
    save(restored);
    showMessage("backupMsg", "Данные восстановлены из резервной копии.");
  } catch (error) {
    showMessage("backupMsg", "Файл не загружен. " + error.message, false);
  } finally {
    event.target.value = "";
  }
});

byId("version").textContent = "Версия " + VERSION;
byId("mode").textContent = demoMode
  ? "Демонстрационный режим. После обновления страницы снова появятся исходные данные."
  : "Данные сохраняются в браузере на этом устройстве.";
if (startMessage) byId("mode").textContent += " " + startMessage;
render();
