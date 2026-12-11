import { SERVICES } from "./menu";

const prices = new Map(SERVICES.map(service => [service.name.toLowerCase(), Number.parseFloat(service.price)]));
prices.set("coupe + barbe", 20);
prices.set("coupe transformation", 20);
export const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function bookingPrice(item) {
  const value = item.price ?? item.prix ?? item.amount ?? item.total;
  const explicit = typeof value === "string" ? Number.parseFloat(value.replace(/[^\d.,-]/g, "").replace(",", ".")) : value;
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const name = String(item.service || "").trim();
  const tag = name.match(/\((\d+(?:[.,]\d+)?)\s*€\s*\)/);
  return tag ? Number(tag[1].replace(",", ".")) : prices.get(name.toLowerCase()) ?? 0;
}
