import { Link, useSearchParams } from "react-router-dom"
import { SERVICES } from "../services/menu"
import { useRef, useState } from "react"
import { supabase } from "../services/supabase"

function formatPhoneNumber(phone) {
  const cleaned = (phone || "").replace(/\D/g, "")
  if (cleaned.startsWith("33") && cleaned.length === 11) {
    return "0" + cleaned.slice(2)
  }
  return cleaned
}

function getTodayDate() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function isSlotInPast(dateStr, timeStr) {
  if (!dateStr || !timeStr) return false

  const match = String(timeStr).match(/^(\d{1,2})h?(\d{2})?$/i)
  if (!match) return false

  const hours = Number(match[1])
  const minutes = Number(match[2] || 0)

  const slotDate = new Date(`${dateStr}T00:00:00`)
  slotDate.setHours(hours, minutes, 0, 0)

  return slotDate <= new Date()
}

function Booking() {
  const [params] = useSearchParams()
  const initialService = SERVICES.find(service => service.name === params.get("prestation"))
  const [availability, setAvailability] = useState([])
  const [selectedDate, setSelectedDate] = useState("")
  const [selectedSlot, setSelectedSlot] = useState(null)

  const [loadingSlots, setLoadingSlots] = useState(false)
  const [loading, setLoading] = useState(false)

  const [confirmed, setConfirmed] = useState(false)
  const [confirmationData, setConfirmationData] = useState(null)
  const [message, setMessage] = useState("")

  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    service: initialService ? initialService.name + " (" + initialService.price + ")" : "",
  })

  // Numéro de la dernière requête : une réponse plus ancienne est ignorée
  // (sinon, en changeant de date rapidement, les créneaux d'une autre date pouvaient s'afficher)
  const slotsRequestId = useRef(0)

  async function loadAvailability(date) {
    const requestId = ++slotsRequestId.current

    setSelectedSlot(null)
    if (!date) {
      setAvailability([])
      setLoadingSlots(false)
      return
    }

    setLoadingSlots(true)
    setMessage("")

    try {
      const { data, error } = await supabase.rpc("booking_slots", { p_day: date })

      if (requestId !== slotsRequestId.current) return

      if (error) {
        console.error("Erreur chargement disponibilités :", error)
        setAvailability([])
        setMessage("Impossible de charger les créneaux. Réessayez.")
        return
      }

      setAvailability(data || [])
    } catch (error) {
      if (requestId !== slotsRequestId.current) return
      console.error("Erreur chargement disponibilités :", error)
      setAvailability([])
      setMessage("Impossible de charger les créneaux. Réessayez.")
    } finally {
      if (requestId === slotsRequestId.current) setLoadingSlots(false)
    }
  }

  async function createAppointment(e) {
    e.preventDefault()
    setMessage("")

    if (!selectedSlot) {
      setMessage("Veuillez sélectionner un créneau.")
      return
    }

    if (isSlotInPast(selectedSlot.date, selectedSlot.time)) {
      setMessage("Ce créneau horaire est déjà dépassé. Veuillez en choisir un autre.")
      setSelectedSlot(null)
      return
    }

    if (!form.name || !form.phone || !form.email || !form.service) {
      setMessage("Veuillez remplir tous les champs du formulaire.")
      return
    }

    setLoading(true)

    const formattedPhone = formatPhoneNumber(form.phone)

    try {
      const { error: appointmentError } = await supabase
        .from("appointments")
        .insert({
          name: form.name.trim(),
          phone: formattedPhone,
          email: form.email.trim(),
          service: form.service,
          date: selectedSlot.date,
          time: selectedSlot.time,
          status: "Confirmé",
        })

      if (appointmentError) {
        setMessage(["23P01", "23514"].includes(appointmentError.code)
          ? "Ce créneau est indisponible. Choisissez-en un autre."
          : "La réservation n’a pas pu être enregistrée. Réessayez.")
        await loadAvailability(selectedDate)
        return
      }

      setConfirmationData({
        name: form.name.trim(),
        phone: formattedPhone,
        email: form.email.trim(),
        service: form.service,
        date: selectedSlot.date,
        time: selectedSlot.time,
      })

      setConfirmed(true)
      await loadAvailability(selectedDate)
    } catch (error) {
      console.error("Erreur réservation :", error)
      setMessage("Une erreur inattendue est survenue. Réessayez.")
    } finally {
      setLoading(false)
    }
  }

  const availableSlots = availability.filter(
    (slot) => !isSlotInPast(slot.date, slot.time)
  )


  const dateLabel = selectedDate
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(selectedDate + "T12:00:00"))
    : ""

  return (
    <main className="vdo-booking studio-wrap">
      <header className="vdo-section-title">
        <div><h1>Réserver<span>.</span></h1><p className="booking-intro">Choisis ta prestation, puis un créneau au studio.</p></div>
        <Link className="studio-text-link" to="/mes-rendez-vous">Retrouver un rendez-vous ↗</Link>
      </header>
      {confirmed && confirmationData ? (
        <section className="vdo-confirmation">
          <h2>Réservation confirmée</h2>
          <p>{confirmationData.name} · {confirmationData.service}</p>
          <p>{dateLabel} à {confirmationData.time}</p>
          <a className="studio-text-link" href="https://www.google.com/maps/search/?api=1&query=20%20Rue%20du%20Marteloir%2C%2080910%20Bouchoir"
            target="_blank" rel="noopener noreferrer">20 rue du Marteloir, Bouchoir · Itinéraire ↗</a>
          <Link className="studio-button studio-button-dark" to="/mes-rendez-vous">Mes rendez-vous ↗</Link>
        </section>
      ) : (
        <form className="vdo-book-grid" onSubmit={createAppointment}>
          <div className="vdo-book-fields">
            <fieldset disabled={loading}>
              <legend>Prestation</legend>
              <div className="vdo-service-options">
                {SERVICES.map(({ name, price }) => {
                  const value = name + " (" + price + ")"
                  return (
                    <label key={name}>
                      <input type="radio" name="service" value={value} required checked={form.service === value}
                        onChange={() => setForm(previous => ({ ...previous, service: value }))} />
                      <span>{name}</span><strong>{price.replace("€", " €")}</strong>
                    </label>
                  )
                })}
              </div>
            </fieldset>
            <fieldset disabled={loading}>
              <legend>Date et heure</legend>
              <label className="vdo-date-label">Date
                <input type="date" min={getTodayDate()} required value={selectedDate} onChange={(event) => {
                  const date = event.target.value
                  setSelectedDate(date)
                  setMessage("")
                  loadAvailability(date)
                }} />
              </label>
              {loadingSlots && <p role="status">Chargement des créneaux…</p>}
              {!loadingSlots && selectedDate && availableSlots.length === 0 && <p>Aucun créneau disponible à cette date.</p>}
              {!loadingSlots && availableSlots.length > 0 && (
                <div className="vdo-slot-options" aria-label="Horaires disponibles">
                  {availableSlots.map(slot => (
                    <button type="button" key={slot.id} aria-pressed={selectedSlot?.id === slot.id} onClick={() => {
                      setSelectedSlot(slot)
                      setMessage("")
                    }}>{slot.time}</button>
                  ))}
                </div>
              )}
            </fieldset>
            <fieldset disabled={loading}>
              <legend>Coordonnées</legend>
              <div className="vdo-contact-fields">
                {[
                  ["name", "Nom complet", "text", "name"],
                  ["email", "E-mail", "email", "email"],
                  ["phone", "Téléphone", "tel", "tel"],
                ].map(([key, label, type, autocomplete]) => (
                  <label key={key}>{label}
                    <input type={type} autoComplete={autocomplete} required value={form[key]}
                      onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))} />
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <aside className="vdo-summary">
            <h2>Votre rendez-vous</h2><p>VDO Barber · Bouchoir</p>
            <dl>
              <div><dt>Prestation</dt><dd>{form.service || "À choisir"}</dd></div>
              <div><dt>Date</dt><dd>{dateLabel || "À choisir"}</dd></div>
              <div><dt>Horaire</dt><dd>{selectedSlot?.time || "À choisir"}</dd></div>
            </dl>
            {message && <p className="vdo-book-message" role="alert">{message}</p>}
            <button type="submit" className="studio-button" disabled={loading}>
              {loading ? "Validation…" : "Confirmer le rendez-vous"} <span aria-hidden="true">↗</span>
            </button>
          </aside>
        </form>
      )}
    </main>
  )
}

export default Booking
