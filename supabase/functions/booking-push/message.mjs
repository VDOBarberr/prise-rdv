const titles = {
  booked: "Nouvelle réservation",
  changed: "Rendez-vous modifié",
  cancelled: "Rendez-vous annulé",
  test: "Test VDO Barber",
};

const prices = {
  "Coupe": "15",
  "Coupe + Taille Barbe": "20",
  "Coupe + Barbe": "20",
  "Transformation": "20",
  "Coupe Transformation": "20",
  "Coupe Refresh": "10",
  "Coupe + Barbe Refresh": "15",
};

const calendarDate = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric",
});

export function formatPush(job) {
  const tag = `vdo-push-${job.event_id}`;
  if (job.kind === "test") {
    return { title: titles.test, body: "Les notifications sont actives sur cet appareil.", tag };
  }

  const service = job.service?.trim() || "Prestation non renseignée";
  const taggedPrice = service.match(/\s*\(\s*(\d+(?:[,.]\d{1,2})?)\s*€\s*\)$/);
  const label = taggedPrice ? service.slice(0, taggedPrice.index).trim() : service;
  const price = taggedPrice?.[1] ?? (Object.hasOwn(prices, label) ? prices[label] : null);
  // Booking date and time are already Paris civil values. Noon only anchors the date formatter.
  const day = new Date(`${job.booking_date}T12:00:00Z`);
  const date = Number.isNaN(day.getTime()) ? "Date non renseignée" : calendarDate.format(day);
  const time = job.booking_time?.trim().match(/^(\d{1,2})[h:]([0-5]\d)(?::\d{2})?$/i);
  const hour = time ? `${time[1].padStart(2, "0")} h ${time[2]}` : "Heure non renseignée";
  const amount = price ? `${price.replace(".", ",")} €` : "Tarif non renseigné";
  const name = job.client_name?.replace(/\s+/g, " ").trim() || "Client";
  return {
    title: titles[job.kind] ?? "Rendez-vous VDO Barber",
    body: `${name} · ${label}\n${date} à ${hour} · ${amount}`,
    tag,
  };
}
