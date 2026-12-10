import { Link, useSearchParams } from "react-router-dom"
import { SERVICES } from "../services/menu"
import { useRef, useState } from "react"
import { supabase } from "../services/supabase"
import { Icon } from "../components/ScreenUI"
import { appointmentClock, bookingDateLabel, parisClock, todayInParis } from "../services/parisBooking"

function formatPhoneNumber(phone) {
  const cleaned = (phone || "").replace(/\D/g, "")
  return cleaned.replace(/^(?:0033|33)(?=\d{9}$)/, "0")
}

function isSlotInPast(dateStr, timeStr) {
  const start = appointmentClock(dateStr, timeStr)
  return start !== "" && start <= parisClock()
}

function BookingCalendar({ selectedDate, onSelect }) {
  const today = todayInParis();
  const [month, setMonth] = useState(() => (selectedDate || today).slice(0, 7));
  const [year, monthNumber] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1, 12));
  const last = new Date(Date.UTC(year, monthNumber, 0, 12)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  const label = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  function move(delta) {
    setMonth(new Date(Date.UTC(year, monthNumber - 1 + delta, 1, 12)).toISOString().slice(0, 7));
  }
  return <div className="book-calendar">
    <div className="spread">
      <button type="button" className="btn" aria-label="Mois précédent" disabled={month <= today.slice(0, 7)} onClick={() => move(-1)}>‹</button>
      <strong aria-live="polite">{label}</strong>
      <button type="button" className="btn" aria-label="Mois suivant" onClick={() => move(1)}>›</button>
    </div>
    <div className="book-days">
      {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map(day => <small key={day}>{day}</small>)}
      {Array.from({ length: offset }, (_, i) => <span key={"empty-" + i} aria-hidden="true" />)}
      {Array.from({ length: last }, (_, i) => {
        const date = month + "-" + String(i + 1).padStart(2, "0");
        return <button type="button" key={date} aria-label={bookingDateLabel(date)} aria-pressed={selectedDate === date}
          disabled={date < today} onClick={() => onSelect(date)}>{i + 1}</button>;
      })}
    </div>
  </div>;
}

function Booking() {
  const [params] = useSearchParams()
  const initialService = SERVICES.find(service => service.name === params.get("prestation"))
  const [availability, setAvailability] = useState([])
  const [selectedDate, setSelectedDate] = useState("")
  const [selectedSlot, setSelectedSlot] = useState(null)
  const [step, setStep] = useState(initialService ? 1 : 0)
  const stage = useRef(null)
  const saving = useRef(false)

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

  function goToStep(next) {
    setStep(next)
    window.scrollTo({ top: 0, behavior: "instant" })
    stage.current?.focus({ preventScroll: true })
  }

  function selectDate(date) {
    if (date === selectedDate && !message) return
    setSelectedDate(date)
    loadAvailability(date)
  }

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
    setAvailability([])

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
    if (saving.current || step !== 2) return
    setMessage("")

    if (!selectedSlot) {
      setMessage("Veuillez sélectionner un créneau.")
      return
    }

    if (isSlotInPast(selectedSlot.date, selectedSlot.time)) {
      setMessage("Ce créneau horaire est déjà dépassé. Veuillez en choisir un autre.")
      setSelectedSlot(null)
      goToStep(1)
      return
    }

    if (!form.name || !form.phone || !form.email || !form.service) {
      setMessage("Veuillez remplir tous les champs du formulaire.")
      return
    }

    saving.current = true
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
        if (["23P01", "23514"].includes(appointmentError.code)) {
          goToStep(1)
          await loadAvailability(selectedDate)
          setMessage("Ce créneau est indisponible. Choisissez-en un autre.")
        } else {
          setMessage("La réservation n’a pas pu être enregistrée. Réessayez.")
        }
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
      window.scrollTo({ top: 0, behavior: "instant" })
    } catch (error) {
      console.error("Erreur réservation :", error)
      setMessage("Une erreur inattendue est survenue. Réessayez.")
    } finally {
      saving.current = false
      setLoading(false)
    }
  }

  const availableSlots = availability.filter(
    (slot) => !isSlotInPast(slot.date, slot.time)
  )


  const dateLabel = selectedDate
    ? bookingDateLabel(selectedDate)
    : ""

  return (
    <main className="vdo-booking inner screen book-flow" ref={stage} tabIndex={-1}>
      <header className="vdo-section-title book-heading">
        <div><h1>Réserver<span>.</span></h1><p className="booking-intro">Choisis ta prestation, puis un créneau au studio.</p></div>
        <Link className="studio-text-link" to="/mes-rendez-vous">Retrouver un rendez-vous</Link>
      </header>
      {confirmed && confirmationData ? (
        <section className="vdo-confirmation">
          <h2>Réservation confirmée</h2>
          <p>{confirmationData.name} · {confirmationData.service}</p>
          <p>{dateLabel} à {confirmationData.time}</p>
          <a className="studio-text-link" href="https://www.google.com/maps/search/?api=1&query=20%20Rue%20du%20Marteloir%2C%2080910%20Bouchoir"
            target="_blank" rel="noopener noreferrer">20 rue du Marteloir, Bouchoir · Itinéraire</a>
          <Link className="studio-button studio-button-dark" to="/mes-rendez-vous">Mes rendez-vous</Link>
        </section>
      ) : (
        <form className="vdo-book-grid" onSubmit={createAppointment}>
          <div className="vdo-book-fields">
            <ol className="book-progress" aria-label="Étapes de réservation">
              {["Prestation", "Créneau", "Coordonnées"].map((label, index) => (
                <li key={label} aria-current={index === step ? "step" : undefined} data-done={index < step}>{index + 1}. {label}</li>
              ))}
            </ol>
            <fieldset hidden={step !== 0} disabled={loading || step !== 0}>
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
            <fieldset hidden={step !== 1} disabled={loading || step !== 1}>
              <legend>Date et heure</legend>
              {step === 1 && <BookingCalendar selectedDate={selectedDate} onSelect={selectDate} />}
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
            <fieldset hidden={step !== 2} disabled={loading || step !== 2}>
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
            <div className="book-actions">
              {step > 0 && <button type="button" className="btn" disabled={loading} onClick={() => { setMessage(""); goToStep(step - 1); }}>Retour</button>}
              {step < 2
                ? <button type="button" className="btn book-primary" disabled={step === 0 ? !form.service : !selectedSlot}
                    onClick={() => goToStep(step + 1)}>Continuer <Icon name="arrow" /></button>
                : <button type="submit" className="btn book-primary" disabled={loading}>{loading ? "Validation…" : "Confirmer le rendez-vous"}</button>}
            </div>
          </aside>
        </form>
      )}
    </main>
  )
}

export default Booking
