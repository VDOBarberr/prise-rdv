export const APPOINTMENT_STATUSES = ["Confirmé", "Effectué", "Annulé", "Absent"];

export function timeInMinutes(time) {
  const [hours, minutes] = String(time).split(/[h:]/).map(Number);
  return hours * 60 + minutes;
}

export function appointmentDuration(item) {
  return Number(item.duration_minutes) || 60;
}

export function occupiesTime(item) {
  return !["Annulé", "Absent"].includes(item.status);
}

export function overlaps(start, end, otherStart, otherEnd) {
  return start < otherEnd && otherStart < end;
}
