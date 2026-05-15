const WEEK_TARGET_MINUTES = 40 * 60;
const DAY_NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

const els = {
  startTime: document.querySelector("#startTime"),
  endTime: document.querySelector("#endTime"),
  workedHours: document.querySelector("#workedHours"),
  workedMinutes: document.querySelector("#workedMinutes"),
  registeredTime: document.querySelector("#registeredTime"),
  registeredDay: document.querySelector("#registeredDay"),
  modes: [...document.querySelectorAll('input[name="mode"]')],
  dayOne: document.querySelector("#dayOne"),
  dayTwo: document.querySelector("#dayTwo"),
  timelineArea: document.querySelector(".timeline-area"),
  dayOneSlider: document.querySelector("#dayOneSlider"),
  dayTwoSlider: document.querySelector("#dayTwoSlider"),
  dayOneLeave: document.querySelector("#dayOneLeave"),
  dayTwoLeave: document.querySelector("#dayTwoLeave"),
  dayOneLeft: document.querySelector("#dayOneLeft"),
  dayOneRight: document.querySelector("#dayOneRight"),
  dayTwoLeft: document.querySelector("#dayTwoLeft"),
  dayTwoRight: document.querySelector("#dayTwoRight"),
  dayOneNote: document.querySelector("#dayOneNote"),
  dayTwoNote: document.querySelector("#dayTwoNote"),
  remainingText: document.querySelector("#remainingText"),
  distributionText: document.querySelector("#distributionText"),
  statusMessage: document.querySelector("#statusMessage"),
};

let activeSlider = "dayOne";

function timeToMinutes(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function minutesToClock(totalMinutes) {
  const roundedMinutes = Math.round(totalMinutes);
  const minutesInDay = ((roundedMinutes % 1440) + 1440) % 1440;
  const hours24 = Math.floor(minutesInDay / 60);
  const minutes = minutesInDay % 60;
  const suffix = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  const dayOffset = Math.floor(roundedMinutes / 1440);
  return `${hours12}:${String(minutes).padStart(2, "0")} ${suffix}${dayOffset > 0 ? ` +${dayOffset}d` : ""}`;
}

function formatDuration(totalMinutes) {
  const sign = totalMinutes < 0 ? "-" : "";
  const absolute = Math.abs(Math.round(totalMinutes));
  const hours = Math.floor(absolute / 60);
  const minutes = absolute % 60;
  return `${sign}${hours} h ${minutes} min`;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function normalizeDay(value) {
  const cleanValue = value.trim().toLocaleLowerCase("es");
  return DAY_NAMES.find((day) => day.toLocaleLowerCase("es") === cleanValue) || value.trim();
}

function getState() {
  const start = timeToMinutes(els.startTime.value);
  const end = timeToMinutes(els.endTime.value);
  const registered = timeToMinutes(els.registeredTime.value);
  const worked =
    Math.max(0, Number(els.workedHours.value || 0)) * 60 +
    clamp(Number(els.workedMinutes.value || 0), 0, 59);

  return {
    start,
    end,
    registered,
    worked,
    remaining: WEEK_TARGET_MINUTES - worked,
    mode: els.modes.find((mode) => mode.checked)?.value || "two",
    registeredDay: normalizeDay(els.registeredDay.value),
    dayOne: normalizeDay(els.dayOne.value),
    dayTwo: normalizeDay(els.dayTwo.value),
  };
}

function getDayWindow(dayName, state, remaining) {
  const sameAsRegistration = dayName === state.registeredDay;
  const countingStart = sameAsRegistration ? Math.max(state.registered, state.start) : state.start;
  const sliderMax = Math.max(state.end, countingStart + remaining);
  const available = Math.max(0, sliderMax - countingStart);
  return {
    sliderMin: sameAsRegistration ? countingStart : state.start,
    sliderMax,
    countingStart,
    available,
    note: sameAsRegistration
      ? "Cuenta desde la hora registrada. La barra se extiende si necesitas salir después de la salida normal."
      : "Cuenta desde la entrada normal. La barra se extiende si necesitas salir después de la salida normal.",
  };
}

function setSliderVisual(slider) {
  const min = Number(slider.min);
  const max = Number(slider.max);
  const value = Number(slider.value);
  const fill = max === min ? 0 : ((value - min) / (max - min)) * 100;
  slider.style.setProperty("--fill", `${clamp(fill, 0, 100)}%`);
}

function setSliderBounds(slider, min, max) {
  slider.min = String(min);
  slider.max = String(Math.max(min, max));
}

function applyDistribution(changed) {
  const state = getState();

  if (state.end <= state.start) {
    els.statusMessage.textContent = "La salida normal debe ser posterior a la entrada normal.";
    return;
  }

  const remaining = Math.max(0, state.remaining);
  const dayOneWindow = getDayWindow(state.dayOne, state, remaining);
  const dayTwoWindow = getDayWindow(state.dayTwo, state, remaining);
  const totalAvailable = dayOneWindow.available + dayTwoWindow.available;

  setSliderBounds(els.dayOneSlider, dayOneWindow.sliderMin, dayOneWindow.sliderMax);
  setSliderBounds(els.dayTwoSlider, dayTwoWindow.sliderMin, dayTwoWindow.sliderMax);

  let dayOneWork = clamp(Number(els.dayOneSlider.value) - dayOneWindow.countingStart, 0, dayOneWindow.available);
  let dayTwoWork = clamp(Number(els.dayTwoSlider.value) - dayTwoWindow.countingStart, 0, dayTwoWindow.available);

  if (state.mode === "one") {
    dayOneWork = remaining;
    dayTwoWork = 0;
  } else if (remaining <= 0) {
    dayOneWork = 0;
    dayTwoWork = 0;
  } else if (changed === "dayTwo") {
    dayTwoWork = clamp(dayTwoWork, 0, Math.min(dayTwoWindow.available, remaining));
    dayOneWork = clamp(remaining - dayTwoWork, 0, dayOneWindow.available);
    dayTwoWork = remaining - dayOneWork;
  } else {
    dayOneWork = clamp(dayOneWork, 0, Math.min(dayOneWindow.available, remaining));
    dayTwoWork = clamp(remaining - dayOneWork, 0, dayTwoWindow.available);
    dayOneWork = remaining - dayTwoWork;
  }

  els.dayOneSlider.value = String(dayOneWindow.countingStart + dayOneWork);
  els.dayTwoSlider.value = String(dayTwoWindow.countingStart + dayTwoWork);

  render(state, dayOneWindow, dayTwoWindow, dayOneWork, dayTwoWork, totalAvailable);
}

function render(state, dayOneWindow, dayTwoWindow, dayOneWork, dayTwoWork, totalAvailable) {
  els.workedMinutes.value = String(clamp(Number(els.workedMinutes.value || 0), 0, 59));
  els.dayOneLeft.textContent = minutesToClock(dayOneWindow.sliderMin);
  els.dayOneRight.textContent = minutesToClock(dayOneWindow.sliderMax);
  els.dayTwoLeft.textContent = minutesToClock(dayTwoWindow.sliderMin);
  els.dayTwoRight.textContent = minutesToClock(dayTwoWindow.sliderMax);
  els.dayOneLeave.textContent = minutesToClock(Number(els.dayOneSlider.value));
  els.dayTwoLeave.textContent = minutesToClock(Number(els.dayTwoSlider.value));
  els.dayOneNote.textContent = dayOneWindow.note;
  els.dayTwoNote.textContent = dayTwoWindow.note;
  els.timelineArea.classList.toggle("single-mode", state.mode === "one");
  els.remainingText.textContent =
    state.remaining <= 0 ? `Meta completa (${formatDuration(Math.abs(state.remaining))} extra)` : formatDuration(state.remaining);
  els.distributionText.textContent =
    state.mode === "one"
      ? `${state.dayOne} ${formatDuration(dayOneWork)}`
      : `${state.dayOne} ${formatDuration(dayOneWork)} · ${state.dayTwo} ${formatDuration(dayTwoWork)}`;

  if (state.remaining <= 0) {
    els.statusMessage.textContent = "Ya llegaste a 40 horas. La salida queda en el mínimo posible.";
  } else if (state.mode === "one") {
    els.statusMessage.textContent = "Modo una barra: la pelota marca la hora exacta en que completas las 40 horas.";
  } else {
    els.statusMessage.textContent = "Mueve cualquiera de las dos pelotas y la otra se ajustará para completar exactamente 40 horas.";
  }

  setSliderVisual(els.dayOneSlider);
  setSliderVisual(els.dayTwoSlider);
}

function syncSelectedDaysFromRegistration() {
  const index = DAY_NAMES.indexOf(normalizeDay(els.registeredDay.value));
  if (index >= 0) {
    els.dayOne.value = DAY_NAMES[index];
    els.dayTwo.value = DAY_NAMES[Math.min(index + 1, DAY_NAMES.length - 1)];
  }
}

[
  els.startTime,
  els.endTime,
  els.workedHours,
  els.workedMinutes,
  els.registeredTime,
  els.dayOne,
  els.dayTwo,
  ...els.modes,
].forEach((input) => {
  input.addEventListener("input", () => applyDistribution(activeSlider));
});

els.registeredDay.addEventListener("input", () => {
  syncSelectedDaysFromRegistration();
  applyDistribution(activeSlider);
});

els.dayOneSlider.addEventListener("input", () => {
  activeSlider = "dayOne";
  applyDistribution("dayOne");
});

els.dayTwoSlider.addEventListener("input", () => {
  activeSlider = "dayTwo";
  applyDistribution("dayTwo");
});

applyDistribution("dayOne");
