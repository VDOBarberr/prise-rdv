import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";

export default function BookingTimeSelect({ appointment, date, time, onChange, className }) {
  const [result, setResult] = useState(null);
  const appointmentId = appointment.id;
  const originalDate = appointment.date?.split("T")[0];

  useEffect(() => {
    if (!date) return;
    let current = true;
    async function load() {
      const { data, error } = await supabase.rpc("booking_slots", {
        p_day: date,
        p_appointment_id: appointmentId,
      });
      if (current) setResult({ date, slots: data ?? [], error });
    }
    load();
    return () => { current = false; };
  }, [appointmentId, date]);

  const options = new Set(date === originalDate ? [appointment.time] : []);
  if (result?.date === date) {
    for (const slot of result.slots) options.add(slot.time);
  }

  return (
    <select value={time} onChange={(event) => onChange(event.target.value)} className={className} required>
      <option value="">
        {result?.date === date && result?.error ? "Créneaux indisponibles" : "Choisir une heure"}
      </option>
      {[...options].sort().map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  );
}
