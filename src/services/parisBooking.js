const parisDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" });
const parisTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const shortMonth = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });

export function todayInParis(now = new Date()) {
  return parisDate.format(now);
}

export function parisClock(now = new Date()) {
  return `${todayInParis(now)}T${parisTime.format(now)}`;
}

export function appointmentClock(date, time) {
  const match = String(time || "").match(/^(\d{1,2})\s*[h:]?\s*(\d{2})?$/i);
  if (!date || !match) return "";
  return `${date.slice(0, 10)}T${match[1].padStart(2, "0")}:${match[2] || "00"}`;
}

export function bookingDateLabel(date) {
  return longDate.format(new Date(date.slice(0, 10) + "T12:00:00Z"));
}

export function bookingMonthLabel(date) {
  return shortMonth.format(new Date(date.slice(0, 10) + "T12:00:00Z"));
}
