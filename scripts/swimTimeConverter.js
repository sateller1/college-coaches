/**
 * Classic swim course converter using Colorado Timing / USA Swimming
 * factoring (same family of factors used by SwimSwam / TeamUnify).
 * Times are handled in hundredths of a second.
 */

(function () {
  const INCRE_BY_STROKE = {
    fly: 70,
    back: 60,
    breast: 100,
    free: 80,
    im: 80,
    relay: 80,
  };

  const EVENTS = [
    { id: "50fly", label: "50 Fly", stroke: "fly", distance: 50 },
    { id: "100fly", label: "100 Fly", stroke: "fly", distance: 100 },
    { id: "200fly", label: "200 Fly", stroke: "fly", distance: 200 },
    { id: "50back", label: "50 Back", stroke: "back", distance: 50 },
    { id: "100back", label: "100 Back", stroke: "back", distance: 100 },
    { id: "200back", label: "200 Back", stroke: "back", distance: 200 },
    { id: "50breast", label: "50 Breast", stroke: "breast", distance: 50 },
    { id: "100breast", label: "100 Breast", stroke: "breast", distance: 100 },
    { id: "200breast", label: "200 Breast", stroke: "breast", distance: 200 },
    { id: "50free", label: "50 Free", stroke: "free", distance: 50 },
    { id: "100free", label: "100 Free", stroke: "free", distance: 100 },
    { id: "200free", label: "200 Free", stroke: "free", distance: 200 },
    { id: "400500free", label: "400/500 Free", stroke: "free", distance: 400 },
    { id: "8001000free", label: "800/1000 Free", stroke: "free", distance: 800 },
    { id: "15001650free", label: "1500/1650 Free", stroke: "free", distance: 1500 },
    { id: "200im", label: "200 IM", stroke: "im", distance: 200 },
    { id: "400im", label: "400 IM", stroke: "im", distance: 400 },
    { id: "800relay", label: "800 Free Relay", stroke: "relay", distance: 800, isRelay: true },
  ];

  const COURSE_LABELS = {
    scy: "SC Yards",
    lcm: "LC Meters",
    scm: "SC Meters",
  };

  const ALTITUDE_OPTIONS = [
    { id: "none", label: "None (sea level)", band: null },
    { id: "3000", label: "3,000–4,250 ft", band: "low" },
    { id: "4251", label: "4,251–6,500 ft", band: "mid" },
    { id: "6500", label: "Above 6,500 ft", band: "high" },
  ];

  // USA Swimming altitude subtract values (seconds)
  const ALTITUDE_SECONDS = {
    200: { low: 0.5, mid: 1.2, high: 1.6 },
    400: { low: 2.5, mid: 5.0, high: 7.0 },
    800: { low: 5.0, mid: 10.0, high: 15.0 },
    1500: { low: 11.0, mid: 23.0, high: 32.5 },
    relay800: { low: 2.0, mid: 4.8, high: 6.4 },
  };

  function getEvent(eventId) {
    return EVENTS.find((event) => event.id === eventId) || null;
  }

  function getAltitudeSeconds(event, band) {
    if (!band) return 0;
    if (event.isRelay && event.distance === 800) {
      return ALTITUDE_SECONDS.relay800[band];
    }
    let key = null;
    if (event.distance === 200) key = 200;
    else if (event.distance === 400) key = 400;
    else if (event.distance === 800) key = 800;
    else if (event.distance === 1500) key = 1500;
    if (!key) return 0;
    return ALTITUDE_SECONDS[key][band];
  }

  function getFactor(fromCourse, toCourse, event) {
    const pair = [fromCourse, toCourse].sort().join("-");
    const distance = event.distance;
    const isDistanceFree = event.stroke === "free" && !event.isRelay;

    if (pair === "lcm-scm") return 1.0;

    // Paired distance free: 400m/500y, 800m/1000y, 1500m/1650y
    if (pair === "lcm-scy" && isDistanceFree && (distance === 400 || distance === 800)) {
      return 0.8925;
    }

    if (pair === "lcm-scy" && isDistanceFree && distance === 1500) return 1.02;

    return 1.11;
  }

  function getIncrement(fromCourse, toCourse, event) {
    const pair = [fromCourse, toCourse].sort().join("-");
    const distance = event.distance;
    const stroke = event.stroke;
    const incre = INCRE_BY_STROKE[stroke] || 80;

    if (pair === "scm-scy") return 0;

    if (pair === "lcm-scm") {
      if (distance === 400) return 640;
      if (distance === 800) return 1280;
      if (distance === 1500) return 2400;
      if (distance === 50) return incre;
      if (distance === 100) return 2 * incre;
      if (distance === 200) return 4 * incre;
      return 0;
    }

    // LCM ↔ SCY
    if (stroke === "im" && distance === 400) return 640;
    if (stroke !== "im" && distance > 200) return 0;
    if (distance === 50) return incre;
    if (distance === 100) return 2 * incre;
    if (distance === 200) return 4 * incre;
    if (distance === 400) return 8 * incre;
    return 0;
  }

  /**
   * Convert between two courses. Returns hundredths.
   */
  function convertHundredths(hsecs, fromCourse, toCourse, event) {
    if (fromCourse === toCourse) return hsecs;

    const fFactor = getFactor(fromCourse, toCourse, event);
    const fIncre = getIncrement(fromCourse, toCourse, event);

    if (fromCourse === "scy" && (toCourse === "lcm" || toCourse === "scm")) {
      return hsecs * fFactor + fIncre;
    }

    if (fromCourse === "lcm" && (toCourse === "scy" || toCourse === "scm")) {
      return (hsecs - fIncre) / fFactor;
    }

    if (fromCourse === "scm" && toCourse === "scy") {
      return hsecs / fFactor;
    }

    if (fromCourse === "scm" && toCourse === "lcm") {
      return hsecs + fIncre;
    }

    // Fallback: go SCY as pivot
    const viaScy = convertHundredths(hsecs, fromCourse, "scy", event);
    return convertHundredths(viaScy, "scy", toCourse, event);
  }

  function parseTimeToHundredths(minutesStr, secondsStr) {
    const minutes = Number(String(minutesStr || "0").trim());
    const secondsRaw = String(secondsStr || "").trim();

    if (!secondsRaw && !minutesStr) {
      throw new Error("Enter a time.");
    }

    if (Number.isNaN(minutes) || minutes < 0) {
      throw new Error("Minutes must be a valid number.");
    }

    // Allow "52.34" or "52" or "52.3"
    if (!/^\d+(\.\d{1,2})?$/.test(secondsRaw) && secondsRaw !== "") {
      throw new Error("Seconds must look like 52.34");
    }

    const seconds = secondsRaw === "" ? 0 : Number(secondsRaw);
    if (Number.isNaN(seconds) || seconds < 0 || seconds >= 60) {
      throw new Error("Seconds must be between 0 and 59.99.");
    }

    const totalSeconds = minutes * 60 + seconds;
    if (totalSeconds <= 0) {
      throw new Error("Time must be greater than zero.");
    }

    return Math.round(totalSeconds * 100);
  }

  function formatHundredths(hsecs) {
    const total = Math.max(0, Math.round(hsecs));
    const minutes = Math.floor(total / 6000);
    const remainder = total % 6000;
    const seconds = Math.floor(remainder / 100);
    const hundredths = remainder % 100;
    const secStr = String(seconds).padStart(2, "0");
    const hunStr = String(hundredths).padStart(2, "0");
    if (minutes > 0) {
      return `${minutes}:${secStr}.${hunStr}`;
    }
    return `${seconds}.${hunStr}`;
  }

  function populateSelect(selectEl, options, valueKey, labelKey) {
    selectEl.innerHTML = "";
    options.forEach((option) => {
      const el = document.createElement("option");
      el.value = option[valueKey];
      el.textContent = option[labelKey];
      selectEl.appendChild(el);
    });
  }

  function convert() {
    const eventId = document.getElementById("eventSelect").value;
    const fromCourse = document.getElementById("fromCourse").value;
    const toCourse = document.getElementById("toCourse").value;
    const minutes = document.getElementById("timeMinutes").value;
    const seconds = document.getElementById("timeSeconds").value;
    const altitudeId = document.getElementById("altitudeSelect").value;
    const resultEl = document.getElementById("convertResult");
    const errorEl = document.getElementById("convertError");

    errorEl.hidden = true;
    resultEl.hidden = true;

    try {
      const event = getEvent(eventId);
      if (!event) throw new Error("Choose a valid event.");
      if (fromCourse === toCourse) {
        throw new Error("Choose different From and To courses.");
      }

      let hsecs = parseTimeToHundredths(minutes, seconds);

      const altitude = ALTITUDE_OPTIONS.find((opt) => opt.id === altitudeId);
      const altitudeSeconds = getAltitudeSeconds(event, altitude && altitude.band);
      if (altitudeSeconds > 0) {
        hsecs = Math.max(1, hsecs - Math.round(altitudeSeconds * 100));
      }

      const converted = convertHundredths(hsecs, fromCourse, toCourse, event);
      const display = formatHundredths(converted);

      document.getElementById("resultTime").textContent = display;
      document.getElementById("resultDetail").textContent =
        `${formatHundredths(parseTimeToHundredths(minutes, seconds))} ${COURSE_LABELS[fromCourse]}` +
        (altitudeSeconds > 0
          ? ` (−${altitudeSeconds.toFixed(2)}s altitude)`
          : "") +
        ` → ${display} ${COURSE_LABELS[toCourse]} · ${event.label}`;

      resultEl.hidden = false;
    } catch (err) {
      errorEl.textContent = err.message || "Could not convert that time.";
      errorEl.hidden = false;
    }
  }

  function init() {
    const eventSelect = document.getElementById("eventSelect");
    const altitudeSelect = document.getElementById("altitudeSelect");
    if (!eventSelect) return;

    populateSelect(eventSelect, EVENTS, "id", "label");
    populateSelect(altitudeSelect, ALTITUDE_OPTIONS, "id", "label");

    eventSelect.value = "100free";
    document.getElementById("fromCourse").value = "scy";
    document.getElementById("toCourse").value = "lcm";

    document.getElementById("convertForm").addEventListener("submit", (e) => {
      e.preventDefault();
      convert();
    });

    document.getElementById("swapCourses").addEventListener("click", () => {
      const from = document.getElementById("fromCourse");
      const to = document.getElementById("toCourse");
      const temp = from.value;
      from.value = to.value;
      to.value = temp;
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
