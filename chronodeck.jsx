import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Plus,
  X,
  Volume2,
  VolumeX,
  AlarmClock,
  Trash2,
  Maximize2,
  ChevronDown,
  Sun,
  Moon,
  Radio,
} from "lucide-react";

/* ----------------------------------------------------------------------- */
/*  Data                                                                    */
/* ----------------------------------------------------------------------- */

const CITY_LIBRARY = [
  { id: "kolkata", city: "Pune", country: "India", tz: "Asia/Kolkata" },
  { id: "london", city: "London", country: "United Kingdom", tz: "Europe/London" },
  { id: "newyork", city: "New York", country: "United States", tz: "America/New_York" },
  { id: "tokyo", city: "Tokyo", country: "Japan", tz: "Asia/Tokyo" },
  { id: "dubai", city: "Dubai", country: "United Arab Emirates", tz: "Asia/Dubai" },
  { id: "singapore", city: "Singapore", country: "Singapore", tz: "Asia/Singapore" },
  { id: "sydney", city: "Sydney", country: "Australia", tz: "Australia/Sydney" },
  { id: "losangeles", city: "Los Angeles", country: "United States", tz: "America/Los_Angeles" },
  { id: "paris", city: "Paris", country: "France", tz: "Europe/Paris" },
  { id: "berlin", city: "Berlin", country: "Germany", tz: "Europe/Berlin" },
  { id: "moscow", city: "Moscow", country: "Russia", tz: "Europe/Moscow" },
  { id: "saopaulo", city: "São Paulo", country: "Brazil", tz: "America/Sao_Paulo" },
  { id: "auckland", city: "Auckland", country: "New Zealand", tz: "Pacific/Auckland" },
  { id: "cairo", city: "Cairo", country: "Egypt", tz: "Africa/Cairo" },
  { id: "shanghai", city: "Shanghai", country: "China", tz: "Asia/Shanghai" },
  { id: "toronto", city: "Toronto", country: "Canada", tz: "America/Toronto" },
];

const DEFAULT_CITY_IDS = ["kolkata", "london", "newyork", "tokyo", "dubai", "singapore"];

const ACCENT_THEMES = {
  brass: { name: "Brass", accent: "#C6A15B", accentBright: "#E7C685", accent2: "#4FA98C" },
  verdigris: { name: "Verdigris", accent: "#4FA98C", accentBright: "#72C7AC", accent2: "#C6A15B" },
  crimson: { name: "Crimson", accent: "#C1584B", accentBright: "#E0837A", accent2: "#4FA98C" },
};

/* ----------------------------------------------------------------------- */
/*  Time utilities                                                          */
/* ----------------------------------------------------------------------- */

function getZonedParts(date, timeZone) {
  try {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      day: "2-digit",
      month: "short",
      weekday: "short",
    });
    const map = {};
    dtf.formatToParts(date).forEach((p) => {
      map[p.type] = p.value;
    });
    let hour = parseInt(map.hour, 10);
    if (hour === 24) hour = 0;
    return {
      hour,
      minute: parseInt(map.minute, 10),
      second: parseInt(map.second, 10),
      ms: date.getMilliseconds(),
      day: map.day,
      month: map.month,
      weekday: map.weekday,
    };
  } catch (e) {
    const d = new Date(date);
    return {
      hour: d.getHours(),
      minute: d.getMinutes(),
      second: d.getSeconds(),
      ms: d.getMilliseconds(),
      day: String(d.getDate()).padStart(2, "0"),
      month: d.toLocaleString("en-US", { month: "short" }),
      weekday: d.toLocaleString("en-US", { weekday: "short" }),
    };
  }
}

function getOffsetLabel(timeZone, date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    }).formatToParts(date);
    const tz = parts.find((p) => p.type === "timeZoneName");
    return tz ? tz.value.replace("GMT", "UTC") : "UTC+0";
  } catch (e) {
    return "";
  }
}

function formatTime(hour, minute, second, format24, showSeconds) {
  let h = hour;
  let suffix = "";
  if (!format24) {
    suffix = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
  }
  const hh = String(h).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  const ss = String(second).padStart(2, "0");
  return { main: showSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`, suffix };
}

function polar(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

/* ----------------------------------------------------------------------- */
/*  Analog Clock — hands are driven directly via refs (rAF), bypassing      */
/*  React re-renders entirely for a smooth, low-overhead sweep.             */
/* ----------------------------------------------------------------------- */

const TICKS = Array.from({ length: 60 }, (_, i) => {
  const angle = i * 6;
  const major = i % 5 === 0;
  const r1 = major ? 76 : 84;
  const [x1, y1] = polar(100, 100, r1, angle);
  const [x2, y2] = polar(100, 100, 92, angle);
  return { key: i, x1, y1, x2, y2, major };
});

function AnalogClock({ timeZone, size = 180 }) {
  const hourRef = useRef(null);
  const minRef = useRef(null);
  const secRef = useRef(null);
  const dateRef = useRef(null);
  const rafRef = useRef(null);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let lastDay = null;

    const paint = () => {
      const now = new Date();
      const { hour, minute, second, ms, day } = getZonedParts(now, timeZone);
      const secFrac = second + ms / 1000;
      const minFrac = minute + secFrac / 60;
      const hourFrac = (hour % 12) + minFrac / 60;

      const hourDeg = hourFrac * 30;
      const minDeg = minFrac * 6;
      const secDeg = secFrac * 6;

      if (hourRef.current) hourRef.current.style.transform = `rotate(${hourDeg}deg)`;
      if (minRef.current) minRef.current.style.transform = `rotate(${minDeg}deg)`;
      if (secRef.current) secRef.current.style.transform = `rotate(${secDeg}deg)`;
      if (dateRef.current && day !== lastDay) {
        dateRef.current.textContent = day;
        lastDay = day;
      }
    };

    if (reduced) {
      paint();
      const id = setInterval(paint, 1000);
      return () => clearInterval(id);
    }

    const loop = () => {
      paint();
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [timeZone]);

  return (
    <svg
      className="cd-face"
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label="Analog clock"
    >
      <defs>
        <radialGradient id={`cd-dial-${timeZone}`} cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="var(--panel2)" />
          <stop offset="100%" stopColor="var(--panel)" />
        </radialGradient>
      </defs>

      <circle cx="100" cy="100" r="96" fill="none" stroke="var(--border)" strokeWidth="1.5" />
      <circle cx="100" cy="100" r="90" fill={`url(#cd-dial-${timeZone})`} stroke="var(--accent)" strokeWidth="1" opacity="0.98" />

      {TICKS.map((t) => (
        <line
          key={t.key}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke={t.major ? "var(--accent)" : "var(--ink-dim)"}
          strokeWidth={t.major ? 2.2 : 0.8}
          strokeLinecap="round"
          opacity={t.major ? 0.9 : 0.45}
        />
      ))}

      {/* date complication */}
      <g transform="translate(132,100)">
        <rect x="-13" y="-9" width="26" height="18" rx="2.5" fill="var(--panel2)" stroke="var(--border)" strokeWidth="1" />
        <text
          ref={dateRef}
          x="0"
          y="5"
          textAnchor="middle"
          fontSize="11"
          fontFamily="'JetBrains Mono', monospace"
          fill="var(--ink)"
        >
          --
        </text>
      </g>

      {/* hour hand */}
      <g ref={hourRef} style={{ transformOrigin: "100px 100px" }}>
        <line x1="100" y1="100" x2="100" y2="54" stroke="var(--accent)" strokeWidth="5.5" strokeLinecap="round" />
      </g>
      {/* minute hand */}
      <g ref={minRef} style={{ transformOrigin: "100px 100px" }}>
        <line x1="100" y1="100" x2="100" y2="32" stroke="var(--accent-bright)" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      {/* second hand */}
      <g ref={secRef} style={{ transformOrigin: "100px 100px" }}>
        <line x1="100" y1="114" x2="100" y2="26" stroke="var(--accent2)" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="100" cy="114" r="3.5" fill="var(--accent2)" />
      </g>

      <circle cx="100" cy="100" r="5.5" fill="var(--accent-bright)" stroke="var(--panel)" strokeWidth="1.5" />
    </svg>
  );
}

/* ----------------------------------------------------------------------- */
/*  Digital Readout                                                         */
/* ----------------------------------------------------------------------- */

function DigitalReadout({ timeZone, format24, showSeconds, showDate, size = "md" }) {
  const [parts, setParts] = useState(() => getZonedParts(new Date(), timeZone));

  useEffect(() => {
    let timeoutId;
    let intervalId;
    const update = () => setParts(getZonedParts(new Date(), timeZone));
    update();
    const delay = 1000 - (Date.now() % 1000);
    timeoutId = setTimeout(() => {
      update();
      intervalId = setInterval(update, 1000);
    }, delay);
    return () => {
      clearTimeout(timeoutId);
      clearInterval(intervalId);
    };
  }, [timeZone]);

  const { main, suffix } = formatTime(parts.hour, parts.minute, parts.second, format24, showSeconds);

  return (
    <div className={`cd-digital cd-digital-${size}`}>
      <div className="cd-digital-row">
        <span className="cd-digital-time">{main}</span>
        {!format24 && <span className="cd-digital-suffix">{suffix}</span>}
      </div>
      {showDate && (
        <div className="cd-digital-date">
          {parts.weekday}, {parts.month} {parts.day}
        </div>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------------- */
/*  Timezone Card                                                           */
/* ----------------------------------------------------------------------- */

function TimezoneCard({ entry, format24, showSeconds, isPrimary, onRemove, onFocus }) {
  const [hour, setHour] = useState(() => getZonedParts(new Date(), entry.tz).hour);

  useEffect(() => {
    const id = setInterval(() => {
      setHour(getZonedParts(new Date(), entry.tz).hour);
    }, 15000);
    return () => clearInterval(id);
  }, [entry.tz]);

  const isDay = hour >= 6 && hour < 18;

  return (
    <div className={`cd-card ${isPrimary ? "cd-card-primary" : ""}`}>
      <div className="cd-card-top">
        <div className="cd-card-title">
          <span className="cd-card-city">{entry.city}</span>
          <span className="cd-card-country">{entry.country}</span>
        </div>
        <div className="cd-card-actions">
          <button className="cd-icon-btn" onClick={() => onFocus(entry.tz)} title="Set as primary">
            <Maximize2 size={14} />
          </button>
          <button className="cd-icon-btn cd-icon-btn-danger" onClick={() => onRemove(entry.uid)} title="Remove city">
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="cd-card-body">
        <AnalogClock timeZone={entry.tz} size={128} />
        <div className="cd-card-info">
          <DigitalReadout timeZone={entry.tz} format24={format24} showSeconds={showSeconds} showDate={false} size="sm" />
          <div className="cd-card-meta">
            {isDay ? <Sun size={12} /> : <Moon size={12} />}
            <span>{getOffsetLabel(entry.tz)}</span>
          </div>
        </div>
      </div>

      {isPrimary && <div className="cd-badge">PRIMARY</div>}
    </div>
  );
}

/* ----------------------------------------------------------------------- */
/*  Add City Popover                                                        */
/* ----------------------------------------------------------------------- */

function AddCityPopover({ available, onAdd, onClose }) {
  const [query, setQuery] = useState("");
  const filtered = available.filter(
    (c) =>
      c.city.toLowerCase().includes(query.toLowerCase()) ||
      c.country.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="cd-popover-backdrop" onClick={onClose}>
      <div className="cd-popover" onClick={(e) => e.stopPropagation()}>
        <div className="cd-popover-header">
          <span>Add a region</span>
          <button className="cd-icon-btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>
        <input
          autoFocus
          className="cd-input"
          placeholder="Search city or country…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="cd-popover-list">
          {filtered.length === 0 && <div className="cd-popover-empty">No matches, or already added.</div>}
          {filtered.map((c) => (
            <button key={c.id} className="cd-popover-item" onClick={() => onAdd(c)}>
              <div>
                <div className="cd-popover-city">{c.city}</div>
                <div className="cd-popover-country">{c.country}</div>
              </div>
              <span className="cd-popover-offset">{getOffsetLabel(c.tz)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------- */
/*  Alarm Panel                                                             */
/* ----------------------------------------------------------------------- */

function AlarmPanel({ alarms, cities, onAdd, onToggle, onDelete }) {
  const [time, setTime] = useState("07:00");
  const [tz, setTz] = useState(cities[0]?.tz || "Asia/Kolkata");
  const [label, setLabel] = useState("");

  useEffect(() => {
    if (!cities.find((c) => c.tz === tz) && cities[0]) setTz(cities[0].tz);
  }, [cities]); // eslint-disable-line

  const submit = (e) => {
    e.preventDefault();
    if (!time) return;
    onAdd({
      id: `${Date.now()}`,
      time,
      timeZone: tz,
      label: label.trim() || "Alarm",
      enabled: true,
      lastFiredKey: null,
      snoozedUntil: null,
    });
    setLabel("");
  };

  return (
    <div className="cd-panel">
      <div className="cd-panel-header">
        <AlarmClock size={16} />
        <span>Alarms</span>
      </div>

      <form className="cd-alarm-form" onSubmit={submit}>
        <input
          type="time"
          className="cd-input"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          required
        />
        <select className="cd-input" value={tz} onChange={(e) => setTz(e.target.value)}>
          {cities.map((c) => (
            <option key={c.uid} value={c.tz}>
              {c.city}
            </option>
          ))}
        </select>
        <input
          className="cd-input"
          placeholder="Label (optional)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={40}
        />
        <button type="submit" className="cd-btn cd-btn-accent">
          <Plus size={14} /> Add alarm
        </button>
      </form>

      <div className="cd-alarm-list">
        {alarms.length === 0 && <div className="cd-empty">No alarms set. Add one above.</div>}
        {alarms
          .slice()
          .sort((a, b) => a.time.localeCompare(b.time))
          .map((a) => {
            const cityLabel = cities.find((c) => c.tz === a.timeZone)?.city || a.timeZone;
            return (
              <div key={a.id} className={`cd-alarm-row ${a.enabled ? "" : "cd-alarm-row-off"}`}>
                <button
                  className={`cd-switch ${a.enabled ? "cd-switch-on" : ""}`}
                  onClick={() => onToggle(a.id)}
                  aria-label="Toggle alarm"
                >
                  <span className="cd-switch-knob" />
                </button>
                <div className="cd-alarm-info">
                  <div className="cd-alarm-time">{a.time}</div>
                  <div className="cd-alarm-meta">
                    {a.label} · {cityLabel}
                    {a.snoozedUntil ? " · snoozed" : ""}
                  </div>
                </div>
                <button className="cd-icon-btn cd-icon-btn-danger" onClick={() => onDelete(a.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------- */
/*  Ringing Modal                                                           */
/* ----------------------------------------------------------------------- */

function RingingModal({ alarm, cityLabel, onDismiss, onSnooze }) {
  if (!alarm) return null;
  return (
    <div className="cd-ring-backdrop">
      <div className="cd-ring-card">
        <div className="cd-ring-pulse">
          <AlarmClock size={28} />
        </div>
        <div className="cd-ring-time">{alarm.time}</div>
        <div className="cd-ring-label">{alarm.label}</div>
        <div className="cd-ring-city">{cityLabel}</div>
        <div className="cd-ring-actions">
          <button className="cd-btn" onClick={onSnooze}>
            Snooze 5 min
          </button>
          <button className="cd-btn cd-btn-accent" onClick={onDismiss}>
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------- */
/*  App                                                                     */
/* ----------------------------------------------------------------------- */

let uidSeed = 1;

export default function ChronoDeck() {
  const [cities, setCities] = useState(() =>
    DEFAULT_CITY_IDS.map((id) => ({ ...CITY_LIBRARY.find((c) => c.id === id), uid: `u${uidSeed++}` }))
  );
  const [primaryTz, setPrimaryTz] = useState("Asia/Kolkata");
  const [format24, setFormat24] = useState(false);
  const [showSeconds, setShowSeconds] = useState(true);
  const [accentKey, setAccentKey] = useState("brass");
  const [showAddCity, setShowAddCity] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const [alarms, setAlarms] = useState([
    {
      id: "seed-1",
      time: "07:00",
      timeZone: "Asia/Kolkata",
      label: "Wake up",
      enabled: true,
      lastFiredKey: null,
      snoozedUntil: null,
    },
  ]);
  const [ringingAlarm, setRingingAlarm] = useState(null);

  const audioCtxRef = useRef(null);
  const beepIntervalRef = useRef(null);

  const theme = ACCENT_THEMES[accentKey];

  /* ---- apply accent theme as CSS variables ---- */
  const rootStyle = useMemo(
    () => ({
      "--bg": "#0B0E14",
      "--panel": "#131826",
      "--panel2": "#1A2130",
      "--border": "#262D3D",
      "--ink": "#ECE7DA",
      "--ink-dim": "#8B93A6",
      "--accent": theme.accent,
      "--accent-bright": theme.accentBright,
      "--accent2": theme.accent2,
      "--danger": "#C1584B",
    }),
    [theme]
  );

  /* ---- alarm scheduler ---- */
  useEffect(() => {
    const id = setInterval(() => {
      const now = new Date();
      const nowMs = now.getTime();
      let firedAlarm = null;

      setAlarms((prev) =>
        prev.map((a) => {
          if (!a.enabled) return a;
          const zp = getZonedParts(now, a.timeZone);
          const current = `${String(zp.hour).padStart(2, "0")}:${String(zp.minute).padStart(2, "0")}`;

          if (a.snoozedUntil && nowMs >= a.snoozedUntil) {
            firedAlarm = a;
            return { ...a, snoozedUntil: null, lastFiredKey: current };
          }
          if (!a.snoozedUntil && current === a.time && zp.second === 0 && a.lastFiredKey !== current) {
            firedAlarm = a;
            return { ...a, lastFiredKey: current };
          }
          if (a.lastFiredKey && current !== a.time) {
            return { ...a, lastFiredKey: null };
          }
          return a;
        })
      );

      if (firedAlarm) setRingingAlarm(firedAlarm);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  /* ---- sound ---- */
  const ensureAudioCtx = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  const playBeep = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch (e) {
      /* no-op */
    }
  }, []);

  useEffect(() => {
    if (ringingAlarm && soundEnabled) {
      ensureAudioCtx();
      playBeep();
      beepIntervalRef.current = setInterval(playBeep, 700);
    }
    return () => clearInterval(beepIntervalRef.current);
  }, [ringingAlarm, soundEnabled, ensureAudioCtx, playBeep]);

  const toggleSound = () => {
    ensureAudioCtx();
    setSoundEnabled((s) => !s);
  };

  /* ---- city management ---- */
  const addCity = (entry) => {
    setCities((prev) => [...prev, { ...entry, uid: `u${uidSeed++}` }]);
    setShowAddCity(false);
  };
  const removeCity = (uid) => {
    setCities((prev) => prev.filter((c) => c.uid !== uid));
  };
  const availableCities = CITY_LIBRARY.filter((lib) => !cities.some((c) => c.tz === lib.tz));

  /* ---- alarm management ---- */
  const addAlarm = (a) => setAlarms((prev) => [...prev, a]);
  const toggleAlarm = (id) =>
    setAlarms((prev) => prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled, lastFiredKey: null } : a)));
  const deleteAlarm = (id) => setAlarms((prev) => prev.filter((a) => a.id !== id));

  const dismissRinging = () => {
    setRingingAlarm(null);
    clearInterval(beepIntervalRef.current);
  };
  const snoozeRinging = () => {
    if (ringingAlarm) {
      setAlarms((prev) =>
        prev.map((a) => (a.id === ringingAlarm.id ? { ...a, snoozedUntil: Date.now() + 5 * 60 * 1000 } : a))
      );
    }
    dismissRinging();
  };

  const primaryLabel =
    cities.find((c) => c.tz === primaryTz)?.city ||
    CITY_LIBRARY.find((c) => c.tz === primaryTz)?.city ||
    primaryTz;
  const ringingCityLabel = ringingAlarm
    ? cities.find((c) => c.tz === ringingAlarm.timeZone)?.city || ringingAlarm.timeZone
    : "";

  return (
    <div className="cd-app" style={rootStyle}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

        .cd-app {
          --radius: 14px;
          min-height: 100vh;
          width: 100%;
          background:
            radial-gradient(1200px 600px at 15% -10%, rgba(198,161,91,0.07), transparent),
            radial-gradient(900px 500px at 100% 0%, rgba(79,169,140,0.06), transparent),
            var(--bg);
          color: var(--ink);
          font-family: 'Inter', system-ui, sans-serif;
          padding: 28px 20px 60px;
          box-sizing: border-box;
        }
        .cd-app * { box-sizing: border-box; }

        @media (prefers-reduced-motion: reduce) {
          .cd-app * { animation-duration: 0.001ms !important; animation-iteration-count: 1 !important; transition-duration: 0.001ms !important; }
        }

        .cd-shell { max-width: 1180px; margin: 0 auto; }

        /* ---------- Header ---------- */
        .cd-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 24px;
          flex-wrap: wrap;
          border-bottom: 1px solid var(--border);
          padding-bottom: 24px;
          margin-bottom: 28px;
        }
        .cd-brand { display: flex; flex-direction: column; gap: 6px; }
        .cd-brand-row { display: flex; align-items: center; gap: 10px; }
        .cd-brand-title {
          font-family: 'Space Grotesk', sans-serif;
          font-weight: 700;
          font-size: 22px;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: var(--ink);
        }
        .cd-live-dot {
          width: 7px; height: 7px; border-radius: 50%;
          background: var(--accent2);
          box-shadow: 0 0 0 0 rgba(79,169,140,0.6);
          animation: cd-pulse 2s infinite;
        }
        @keyframes cd-pulse {
          0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent2) 55%, transparent); }
          70% { box-shadow: 0 0 0 8px transparent; }
          100% { box-shadow: 0 0 0 0 transparent; }
        }
        .cd-brand-sub {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.12em;
          color: var(--ink-dim);
          text-transform: uppercase;
        }

        .cd-hero {
          display: flex;
          align-items: center;
          gap: 18px;
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: var(--radius);
          padding: 14px 22px;
        }
        .cd-hero-label {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          letter-spacing: 0.14em;
          color: var(--ink-dim);
          text-transform: uppercase;
          margin-bottom: 2px;
        }
        .cd-hero-city { font-family: 'Space Grotesk', sans-serif; font-weight: 600; font-size: 15px; }

        /* ---------- Digital readouts ---------- */
        .cd-digital-row { display: flex; align-items: baseline; gap: 6px; }
        .cd-digital-time {
          font-family: 'JetBrains Mono', monospace;
          font-variant-numeric: tabular-nums;
          font-weight: 600;
          letter-spacing: 0.02em;
          color: var(--ink);
        }
        .cd-digital-md .cd-digital-time { font-size: 30px; }
        .cd-digital-sm .cd-digital-time { font-size: 17px; }
        .cd-digital-lg .cd-digital-time { font-size: 44px; }
        .cd-digital-suffix {
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px;
          color: var(--accent);
          font-weight: 600;
        }
        .cd-digital-date {
          font-family: 'Inter', sans-serif;
          font-size: 11px;
          color: var(--ink-dim);
          margin-top: 2px;
        }

        /* ---------- Controls ---------- */
        .cd-controls {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }
        .cd-segment {
          display: flex;
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: 999px;
          padding: 3px;
        }
        .cd-segment button {
          border: none;
          background: transparent;
          color: var(--ink-dim);
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.04em;
          padding: 6px 12px;
          border-radius: 999px;
          cursor: pointer;
          transition: background 0.2s, color 0.2s;
        }
        .cd-segment button.active { background: var(--accent); color: #10131c; }

        .cd-toggle-btn {
          display: flex; align-items: center; gap: 6px;
          background: var(--panel);
          border: 1px solid var(--border);
          color: var(--ink-dim);
          padding: 8px 12px;
          border-radius: 999px;
          font-size: 11px;
          font-family: 'JetBrains Mono', monospace;
          letter-spacing: 0.04em;
          cursor: pointer;
          transition: color 0.2s, border-color 0.2s;
        }
        .cd-toggle-btn.active { color: var(--accent-bright); border-color: var(--accent); }

        .cd-swatches { display: flex; gap: 6px; align-items: center; background: var(--panel); border: 1px solid var(--border); padding: 6px; border-radius: 999px; }
        .cd-swatch {
          width: 18px; height: 18px; border-radius: 50%; cursor: pointer;
          border: 2px solid transparent;
        }
        .cd-swatch.active { border-color: var(--ink); }

        .cd-btn {
          display: inline-flex; align-items: center; gap: 6px;
          background: var(--panel2);
          border: 1px solid var(--border);
          color: var(--ink);
          padding: 9px 14px;
          border-radius: 10px;
          font-family: 'Inter', sans-serif;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          transition: transform 0.15s, border-color 0.2s;
        }
        .cd-btn:hover { border-color: var(--accent); }
        .cd-btn:active { transform: scale(0.97); }
        .cd-btn-accent { background: var(--accent); color: #10131c; border-color: var(--accent); }
        .cd-btn-accent:hover { background: var(--accent-bright); border-color: var(--accent-bright); }

        /* ---------- Layout ---------- */
        .cd-layout { display: flex; gap: 24px; align-items: flex-start; }
        .cd-main { flex: 1; min-width: 0; }
        .cd-side { width: 340px; flex-shrink: 0; }
        @media (max-width: 920px) {
          .cd-layout { flex-direction: column; }
          .cd-side { width: 100%; }
        }

        .cd-section-label {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: var(--ink-dim);
          margin: 0 0 14px 2px;
          display: flex; align-items: center; justify-content: space-between;
        }

        .cd-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
          gap: 16px;
        }

        /* ---------- Card ---------- */
        .cd-card {
          position: relative;
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: var(--radius);
          padding: 16px;
          animation: cd-rise 0.5s ease both;
        }
        .cd-card:nth-child(2) { animation-delay: 0.04s; }
        .cd-card:nth-child(3) { animation-delay: 0.08s; }
        .cd-card:nth-child(4) { animation-delay: 0.12s; }
        .cd-card:nth-child(5) { animation-delay: 0.16s; }
        .cd-card:nth-child(6) { animation-delay: 0.2s; }
        @keyframes cd-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }

        .cd-card-primary { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset; }
        .cd-card-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; }
        .cd-card-title { display: flex; flex-direction: column; }
        .cd-card-city { font-family: 'Space Grotesk', sans-serif; font-weight: 600; font-size: 15px; }
        .cd-card-country { font-size: 10.5px; color: var(--ink-dim); }
        .cd-card-actions { display: flex; gap: 4px; opacity: 0; transition: opacity 0.15s; }
        .cd-card:hover .cd-card-actions { opacity: 1; }

        .cd-icon-btn {
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--ink-dim);
          width: 24px; height: 24px;
          border-radius: 7px;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer;
        }
        .cd-icon-btn:hover { color: var(--ink); border-color: var(--accent); }
        .cd-icon-btn-danger:hover { color: var(--danger); border-color: var(--danger); }

        .cd-card-body { display: flex; align-items: center; gap: 14px; }
        .cd-card-info { display: flex; flex-direction: column; gap: 6px; }
        .cd-card-meta { display: flex; align-items: center; gap: 5px; font-size: 11px; color: var(--ink-dim); font-family: 'JetBrains Mono', monospace; }

        .cd-badge {
          position: absolute; top: -8px; right: 14px;
          background: var(--accent); color: #10131c;
          font-family: 'JetBrains Mono', monospace;
          font-size: 9px; font-weight: 700; letter-spacing: 0.08em;
          padding: 3px 7px; border-radius: 5px;
        }

        /* ---------- Panel (alarms) ---------- */
        .cd-panel { background: var(--panel); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px; }
        .cd-panel-header { display: flex; align-items: center; gap: 8px; font-family: 'Space Grotesk', sans-serif; font-weight: 600; font-size: 15px; margin-bottom: 14px; color: var(--accent-bright); }

        .cd-alarm-form { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
        .cd-input {
          background: var(--panel2);
          border: 1px solid var(--border);
          color: var(--ink);
          padding: 9px 11px;
          border-radius: 9px;
          font-family: 'Inter', sans-serif;
          font-size: 13px;
          width: 100%;
        }
        .cd-input:focus { outline: none; border-color: var(--accent); }

        .cd-alarm-list { display: flex; flex-direction: column; gap: 8px; max-height: 320px; overflow-y: auto; }
        .cd-alarm-row {
          display: flex; align-items: center; gap: 10px;
          background: var(--panel2);
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 10px;
        }
        .cd-alarm-row-off { opacity: 0.5; }
        .cd-alarm-info { flex: 1; min-width: 0; }
        .cd-alarm-time { font-family: 'JetBrains Mono', monospace; font-size: 16px; font-weight: 600; }
        .cd-alarm-meta { font-size: 11px; color: var(--ink-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

        .cd-switch {
          width: 34px; height: 20px; border-radius: 999px;
          background: var(--border);
          border: none; cursor: pointer; position: relative; flex-shrink: 0;
          transition: background 0.2s;
        }
        .cd-switch-on { background: var(--accent); }
        .cd-switch-knob {
          position: absolute; top: 2px; left: 2px;
          width: 16px; height: 16px; border-radius: 50%;
          background: var(--ink);
          transition: transform 0.2s;
        }
        .cd-switch-on .cd-switch-knob { transform: translateX(14px); background: #10131c; }

        .cd-empty { font-size: 12px; color: var(--ink-dim); text-align: center; padding: 20px 0; }

        /* ---------- Popover ---------- */
        .cd-popover-backdrop {
          position: fixed; inset: 0; background: rgba(4,6,10,0.6);
          display: flex; align-items: flex-start; justify-content: center;
          padding-top: 12vh; z-index: 50;
          backdrop-filter: blur(2px);
        }
        .cd-popover {
          width: 360px; max-width: 92vw;
          background: var(--panel); border: 1px solid var(--border); border-radius: var(--radius);
          padding: 16px;
        }
        .cd-popover-header { display: flex; justify-content: space-between; align-items: center; font-weight: 600; margin-bottom: 10px; font-family: 'Space Grotesk', sans-serif; }
        .cd-popover-list { max-height: 320px; overflow-y: auto; margin-top: 10px; display: flex; flex-direction: column; gap: 4px; }
        .cd-popover-item {
          display: flex; justify-content: space-between; align-items: center;
          background: transparent; border: 1px solid transparent;
          padding: 8px 10px; border-radius: 8px; cursor: pointer; text-align: left;
        }
        .cd-popover-item:hover { background: var(--panel2); border-color: var(--border); }
        .cd-popover-city { font-size: 13.5px; font-weight: 600; }
        .cd-popover-country { font-size: 11px; color: var(--ink-dim); }
        .cd-popover-offset { font-family: 'JetBrains Mono', monospace; font-size: 11px; color: var(--accent); }
        .cd-popover-empty { font-size: 12px; color: var(--ink-dim); padding: 16px 4px; text-align: center; }

        /* ---------- Ringing modal ---------- */
        .cd-ring-backdrop {
          position: fixed; inset: 0; background: rgba(4,6,10,0.75);
          display: flex; align-items: center; justify-content: center; z-index: 100;
          backdrop-filter: blur(3px);
        }
        .cd-ring-card {
          background: var(--panel); border: 1px solid var(--accent);
          border-radius: 18px; padding: 32px 40px; text-align: center;
          box-shadow: 0 0 0 1px var(--accent) inset, 0 20px 60px rgba(0,0,0,0.5);
          animation: cd-ring-in 0.3s ease;
        }
        @keyframes cd-ring-in { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
        .cd-ring-pulse {
          width: 56px; height: 56px; border-radius: 50%;
          background: var(--accent); color: #10131c;
          display: flex; align-items: center; justify-content: center;
          margin: 0 auto 14px; animation: cd-pulse 1.2s infinite;
        }
        .cd-ring-time { font-family: 'JetBrains Mono', monospace; font-size: 36px; font-weight: 700; }
        .cd-ring-label { font-size: 16px; font-weight: 600; margin-top: 4px; }
        .cd-ring-city { font-size: 12px; color: var(--ink-dim); margin-top: 2px; margin-bottom: 20px; }
        .cd-ring-actions { display: flex; gap: 10px; justify-content: center; }

        .cd-footer {
          margin-top: 40px; text-align: center;
          font-family: 'JetBrains Mono', monospace; font-size: 10px;
          letter-spacing: 0.1em; color: var(--ink-dim); text-transform: uppercase;
        }
      `}</style>

      <div className="cd-shell">
        {/* ---------------- Header ---------------- */}
        <div className="cd-header">
          <div className="cd-brand">
            <div className="cd-brand-row">
              <Radio size={18} color="var(--accent)" />
              <span className="cd-brand-title">ChronoDeck</span>
              <span className="cd-live-dot" title="Live" />
            </div>
            <span className="cd-brand-sub">World clock instrument &middot; real-time</span>

            <div className="cd-hero" style={{ marginTop: 10 }}>
              <AnalogClock timeZone={primaryTz} size={78} />
              <div>
                <div className="cd-hero-label">Primary time</div>
                <div className="cd-hero-city">{primaryLabel}</div>
                <DigitalReadout timeZone={primaryTz} format24={format24} showSeconds={showSeconds} showDate size="md" />
              </div>
            </div>
          </div>

          <div className="cd-controls">
            <div className="cd-segment">
              <button className={!format24 ? "active" : ""} onClick={() => setFormat24(false)}>
                12H
              </button>
              <button className={format24 ? "active" : ""} onClick={() => setFormat24(true)}>
                24H
              </button>
            </div>

            <button className={`cd-toggle-btn ${showSeconds ? "active" : ""}`} onClick={() => setShowSeconds((s) => !s)}>
              Seconds
            </button>

            <div className="cd-swatches" title="Accent theme">
              {Object.entries(ACCENT_THEMES).map(([key, t]) => (
                <div
                  key={key}
                  className={`cd-swatch ${accentKey === key ? "active" : ""}`}
                  style={{ background: t.accent }}
                  onClick={() => setAccentKey(key)}
                  title={t.name}
                />
              ))}
            </div>

            <button className="cd-toggle-btn" onClick={toggleSound} title="Alarm sound">
              {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
              {soundEnabled ? "Sound on" : "Sound off"}
            </button>

            <button className="cd-btn cd-btn-accent" onClick={() => setShowAddCity(true)}>
              <Plus size={14} /> Add city
            </button>
          </div>
        </div>

        {/* ---------------- Layout ---------------- */}
        <div className="cd-layout">
          <div className="cd-main">
            <div className="cd-section-label">
              <span>World regions ({cities.length})</span>
            </div>
            <div className="cd-grid">
              {cities.map((c) => (
                <TimezoneCard
                  key={c.uid}
                  entry={c}
                  format24={format24}
                  showSeconds={showSeconds}
                  isPrimary={c.tz === primaryTz}
                  onRemove={removeCity}
                  onFocus={setPrimaryTz}
                />
              ))}
              {cities.length === 0 && (
                <div className="cd-empty">No regions added. Use "Add city" to build your dashboard.</div>
              )}
            </div>
          </div>

          <div className="cd-side">
            <div className="cd-section-label">
              <span>Alarms ({alarms.filter((a) => a.enabled).length} active)</span>
            </div>
            <AlarmPanel alarms={alarms} cities={cities} onAdd={addAlarm} onToggle={toggleAlarm} onDelete={deleteAlarm} />
          </div>
        </div>

        <div className="cd-footer">Synchronized to system clock &middot; {cities.length} regions tracked</div>
      </div>

      {showAddCity && (
        <AddCityPopover available={availableCities} onAdd={addCity} onClose={() => setShowAddCity(false)} />
      )}

      <RingingModal alarm={ringingAlarm} cityLabel={ringingCityLabel} onDismiss={dismissRinging} onSnooze={snoozeRinging} />
    </div>
  );
}
