"use strict";

/* =========================
   SERVICE AND BARBER DATA
========================= */

const SERVICES = [
  {
    id: "classic",
    name: "Classic haircut",
    description: "Your everyday cut, finished just right.",
    category: "Haircuts",
    duration: 30,
    price: 5000,
    icon: "✂"
  },
  {
    id: "fade",
    name: "Skin fade",
    description: "Seamless blends and a sharp, fresh finish.",
    category: "Haircuts",
    duration: 45,
    price: 7000,
    icon: "✦"
  },
  {
    id: "beard",
    name: "Beard trim",
    description: "A tidy shape with attention to the details.",
    category: "Grooming",
    duration: 15,
    price: 3000,
    icon: "◒"
  },
  {
    id: "complete",
    name: "The complete look",
    description: "A fresh haircut and beard, all sorted.",
    category: "Grooming",
    duration: 60,
    price: 9000,
    icon: "✧"
  }
];

const BARBERS = [
  { id: "tobi", name: "Tobi" },
  { id: "emeka", name: "Emeka" }
];

const STORAGE_KEY = "booklocal-appointments-v1";
const OPENING_MINUTES = 9 * 60;
const CLOSING_MINUTES = 18 * 60;

let storageAvailable = true;
let appointments = loadAppointments();

let selectedCategory = "all";
let selectedServiceId = "";
let editingAppointmentId = null;
let toastTimer;

/* =========================
   HTML ELEMENTS
========================= */

const serviceGrid = document.getElementById("service-grid");
const bookingList = document.getElementById("booking-list");
const ownerTable = document.getElementById("owner-table");

const dialog = document.getElementById("booking-dialog");
const bookingForm = document.getElementById("booking-form");

const barberInput = document.getElementById("booking-barber");
const dateInput = document.getElementById("booking-date");
const timeInput = document.getElementById("booking-time");
const nameInput = document.getElementById("customer-name");
const phoneInput = document.getElementById("customer-phone");

const bookingError = document.getElementById("booking-error");
const submitButton = document.getElementById("submit-booking");

const searchInput = document.getElementById("owner-search");
const statusInput = document.getElementById("owner-status");

/* =========================
   GENERAL HELPERS
========================= */

function escapeHTML(value) {
  const characters = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };

  return String(value).replace(
    /[&<>"']/g,
    character => characters[character]
  );
}

function money(value) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0
  }).format(value);
}

function todayInLagos() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const getPart = type =>
    parts.find(part => part.type === type).value;

  return `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
}

function addDays(date, numberOfDays) {
  const result = new Date(`${date}T12:00:00Z`);

  result.setUTCDate(result.getUTCDate() + numberOfDays);

  return result.toISOString().slice(0, 10);
}

function isValidDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const parsed = new Date(`${date}T12:00:00Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

function formatDate(date) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(
    "en-NG",
    {
      timeZone: "Africa/Lagos",
      day: "numeric",
      month: "short",
      year: "numeric"
    }
  );
}

function toMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);

  return hours * 60 + minutes;
}

function toTimeString(totalMinutes) {
  const hours = String(
    Math.floor(totalMinutes / 60)
  ).padStart(2, "0");

  const minutes = String(
    totalMinutes % 60
  ).padStart(2, "0");

  return `${hours}:${minutes}`;
}

function formatTime(time) {
  const [hours, minutes] = time.split(":").map(Number);

  const period = hours >= 12 ? "PM" : "AM";
  const displayHours = hours % 12 || 12;

  return `${displayHours}:${String(minutes).padStart(2, "0")} ${period}`;
}

function appointmentTimestamp(appointment) {
  return new Date(
    `${appointment.date}T${appointment.time}:00+01:00`
  ).getTime();
}

function barberName(id) {
  return BARBERS.find(barber => barber.id === id)?.name || "Barber";
}

function sortedAppointments(list) {
  return [...list].sort((first, second) =>
    `${first.date} ${first.time}`.localeCompare(
      `${second.date} ${second.time}`
    )
  );
}

function notify(message) {
  const toast = document.getElementById("toast");

  toast.textContent = message;
  toast.classList.add("visible");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("visible");
  }, 5500);
}

/* =========================
   BROWSER STORAGE
========================= */

function isAppointment(record) {
  return Boolean(
    record &&
    typeof record.id === "string" &&
    /^[a-zA-Z0-9-]+$/.test(record.id) &&
    typeof record.reference === "string" &&
    typeof record.name === "string" &&
    typeof record.phone === "string" &&
    typeof record.serviceName === "string" &&
    SERVICES.some(service => service.id === record.serviceId) &&
    BARBERS.some(barber => barber.id === record.barberId) &&
    isValidDate(record.date) &&
    typeof record.time === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(record.time) &&
    Number.isFinite(record.price) &&
    record.price >= 0 &&
    Number.isFinite(record.duration) &&
    record.duration > 0 &&
    record.duration <= 180 &&
    ["confirmed", "completed", "cancelled"].includes(record.status)
  );
}

function loadAppointments(fallback = []) {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) {
      return [];
    }

    const parsed = JSON.parse(saved);

    if (!Array.isArray(parsed)) {
      return fallback;
    }

    return parsed.filter(isAppointment);
  } catch {
    storageAvailable = false;
    return fallback;
  }
}

function updateStorageNotice() {
  const notice = document.getElementById("storage-note");

  notice.hidden = storageAvailable;

  notice.textContent = storageAvailable
    ? ""
    : "Browser storage is unavailable. Changes will last only for this visit.";
}

function saveAppointments() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(appointments)
    );

    storageAvailable = true;
    updateStorageNotice();

    return true;
  } catch {
    storageAvailable = false;
    updateStorageNotice();

    return false;
  }
}

/* =========================
   PAGE NAVIGATION
========================= */

function showPage(requestedPage) {
  const allowedPages = ["explore", "bookings", "owner"];

  const page = allowedPages.includes(requestedPage)
    ? requestedPage
    : "explore";

  document.querySelectorAll(".page").forEach(section => {
    section.hidden = section.id !== page;
  });

  document.querySelectorAll("[data-nav]").forEach(link => {
    const active = link.dataset.nav === page;

    link.classList.toggle("active", active);

    if (active) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });

  const titles = {
    explore: "Your next fresh look",
    bookings: "My bookings",
    owner: "Owner demo"
  };

  document.title = `BookLocal | ${titles[page]}`;

  renderBookings();
  renderOwner();

  window.scrollTo({ top: 0, behavior: "instant" });
}

function navigateTo(page) {
  if (location.hash === `#${page}`) {
    showPage(page);
  } else {
    location.hash = page;
  }
}

/* =========================
   SERVICE CARDS
========================= */

function renderServices() {
  const filtered = SERVICES.filter(service =>
    selectedCategory === "all" ||
    service.category === selectedCategory
  );

  serviceGrid.innerHTML = filtered.map(service => `
    <article class="service-card">
      <span class="service-icon" aria-hidden="true">
        ${service.icon}
      </span>

      <h3>${escapeHTML(service.name)}</h3>

      <p>${escapeHTML(service.description)}</p>

      <div class="service-meta">
        <span>${service.duration} minutes</span>
        <strong>${money(service.price)}</strong>
      </div>

      <button
        class="button primary"
        data-action="book"
        data-id="${service.id}"
      >
        Book this service
      </button>
    </article>
  `).join("");
}

/* =========================
   AVAILABILITY RULES
========================= */

function freeBarbers(date, time, duration, excludeId = "") {
  if (!isValidDate(date)) {
    return [];
  }

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return [];
  }

  const today = todayInLagos();

  if (date < today || date > addDays(today, 90)) {
    return [];
  }

  const weekday = new Date(
    `${date}T12:00:00Z`
  ).getUTCDay();

  // The sample shop is closed on Sundays.
  if (weekday === 0) {
    return [];
  }

  const start = toMinutes(time);
  const end = start + duration;

  if (
    start < OPENING_MINUTES ||
    end > CLOSING_MINUTES
  ) {
    return [];
  }

  const timestamp = new Date(
    `${date}T${time}:00+01:00`
  ).getTime();

  if (timestamp <= Date.now()) {
    return [];
  }

  return BARBERS.filter(barber => {
    const conflict = appointments.some(appointment => {
      if (
        appointment.id === excludeId ||
        appointment.date !== date ||
        appointment.barberId !== barber.id ||
        appointment.status === "cancelled"
      ) {
        return false;
      }

      const existingStart = toMinutes(appointment.time);
      const existingEnd = existingStart + appointment.duration;

      return start < existingEnd && existingStart < end;
    });

    return !conflict;
  });
}

function availableTimes(date, duration, barberId, excludeId = "") {
  const times = [];

  for (
    let minute = OPENING_MINUTES;
    minute + duration <= CLOSING_MINUTES;
    minute += 30
  ) {
    const time = toTimeString(minute);

    const availableBarbers = freeBarbers(
      date,
      time,
      duration,
      excludeId
    );

    const available = availableBarbers.some(barber =>
      barberId === "any" || barber.id === barberId
    );

    if (available) {
      times.push(time);
    }
  }

  return times;
}

function currentService() {
  const existing = appointments.find(
    appointment => appointment.id === editingAppointmentId
  );

  // Rescheduled appointments retain their service details.
  if (existing) {
    return {
      id: existing.serviceId,
      name: existing.serviceName,
      duration: existing.duration,
      price: existing.price
    };
  }

  return SERVICES.find(
    service => service.id === selectedServiceId
  );
}

function refreshTimeOptions() {
  const service = currentService();

  if (!service) {
    return;
  }

  const previousTime = timeInput.value;

  const times = availableTimes(
    dateInput.value,
    service.duration,
    barberInput.value,
    editingAppointmentId || ""
  );

  if (!times.length) {
    timeInput.innerHTML = `
      <option value="">No available times</option>
    `;

    submitButton.disabled = true;

    document.getElementById("slots-information").textContent =
      "Choose another date or a different barber. The shop is closed on Sundays.";

    return;
  }

  timeInput.innerHTML = `
    <option value="">Choose a time</option>

    ${times.map(time => `
      <option value="${time}">
        ${formatTime(time)}
      </option>
    `).join("")}
  `;

  if (times.includes(previousTime)) {
    timeInput.value = previousTime;
  }

  submitButton.disabled = false;

  document.getElementById("slots-information").textContent =
    `${times.length} available times · West Africa Time`;
}

/* =========================
   OPEN BOOKING FORM
========================= */

function openBooking(serviceId, appointmentId = null) {
  if (storageAvailable) {
    appointments = loadAppointments(appointments);
  }

  const service = SERVICES.find(
    item => item.id === serviceId
  );

  if (!service) {
    return;
  }

  const existing = appointmentId
    ? appointments.find(item => item.id === appointmentId)
    : null;

  if (
    appointmentId &&
    (!existing || existing.status !== "confirmed")
  ) {
    notify("This appointment can no longer be rescheduled.");
    renderAll();
    return;
  }

  if (
    existing &&
    appointmentTimestamp(existing) <= Date.now()
  ) {
    notify("Choose a new booking for a future appointment.");
    return;
  }

  selectedServiceId = serviceId;
  editingAppointmentId = appointmentId;

  bookingForm.reset();
  bookingError.textContent = "";

  document.getElementById("dialog-title").textContent =
    existing ? "Reschedule your visit" : "Book your visit";

  const details = currentService();

  document.getElementById("selected-service-name").textContent =
    details.name;

  document.getElementById("selected-service-details").textContent =
    `${details.duration} minutes · ${money(details.price)}`;

  submitButton.textContent = existing
    ? "Confirm new time"
    : "Confirm demo booking";

  const today = todayInLagos();

  dateInput.min = today;
  dateInput.max = addDays(today, 90);

  barberInput.value = existing?.barberId || "any";

  let defaultDate = existing?.date || today;

  // Find the next available day for a new appointment.
  if (!existing) {
    for (let offset = 0; offset <= 90; offset += 1) {
      const candidate = addDays(today, offset);

      if (
        availableTimes(
          candidate,
          details.duration,
          barberInput.value
        ).length
      ) {
        defaultDate = candidate;
        break;
      }
    }
  }

  dateInput.value = defaultDate;
  nameInput.value = existing?.name || "";
  phoneInput.value = existing?.phone || "";

  refreshTimeOptions();

  if (existing) {
    timeInput.value = existing.time;
  }

  dialog.showModal();
}

/* =========================
   CREATE OR RESCHEDULE
========================= */

bookingForm.addEventListener("submit", event => {
  event.preventDefault();

  bookingError.textContent = "";

  if (storageAvailable) {
    appointments = loadAppointments(appointments);
  }

  const existing = editingAppointmentId
    ? appointments.find(
        item => item.id === editingAppointmentId
      )
    : null;

  if (
    editingAppointmentId &&
    (!existing || existing.status !== "confirmed")
  ) {
    bookingError.textContent =
      "This appointment has already changed. Close this form and check your bookings.";
    return;
  }

  if (existing && appointmentTimestamp(existing) <= Date.now()) {
    bookingError.textContent =
      "This appointment time has passed. Please create a new booking.";
    return;
  }

  const service = currentService();

  if (!service) {
    bookingError.textContent = "Choose a service again.";
    return;
  }

  const name = nameInput.value.trim();
  const phone = phoneInput.value.trim();
  const phoneDigits = phone.replace(/\D/g, "");

  if (name.length < 2 || name.length > 80) {
    bookingError.textContent =
      "Enter a name between 2 and 80 characters.";
    return;
  }

  if (
    !/^[+\d()\s-]+$/.test(phone) ||
    phoneDigits.length < 10 ||
    phoneDigits.length > 15
  ) {
    bookingError.textContent =
      "Enter a valid phone number with 10 to 15 digits.";
    return;
  }

  if (!document.getElementById("demo-consent").checked) {
    bookingError.textContent =
      "Please confirm that you understand this is a demo.";
    return;
  }

  const selectedTime = timeInput.value;

  // Check again at submission in case another tab changed availability.
  const allowedTimes = availableTimes(
    dateInput.value,
    service.duration,
    barberInput.value,
    editingAppointmentId || ""
  );

  if (!allowedTimes.includes(selectedTime)) {
    bookingError.textContent =
      "That time is no longer available. Choose another time.";

    refreshTimeOptions();
    return;
  }

  const availableBarbers = freeBarbers(
    dateInput.value,
    selectedTime,
    service.duration,
    editingAppointmentId || ""
  );

  const barber = availableBarbers.find(item =>
    barberInput.value === "any" ||
    item.id === barberInput.value
  );

  if (!barber) {
    bookingError.textContent =
      "This barber is unavailable at that time.";
    return;
  }

  const uniqueId = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const record = {
    id: existing?.id || uniqueId,

    reference: existing?.reference ||
      `BL-${uniqueId.replace(/-/g, "").slice(-8).toUpperCase()}`,

    serviceId: service.id,
    serviceName: service.name,
    duration: service.duration,
    price: service.price,

    barberId: barber.id,
    date: dateInput.value,
    time: selectedTime,

    name,
    phone,

    status: "confirmed",
    createdAt: existing?.createdAt || new Date().toISOString()
  };

  appointments = appointments.filter(
    item => item.id !== record.id
  );

  appointments.push(record);

  const persisted = saveAppointments();

  dialog.close();
  renderAll();
  navigateTo("bookings");

  notify(
    persisted
      ? `Demo booking saved. Reference: ${record.reference}`
      : `Demo booking created for this visit. Reference: ${record.reference}`
  );
});

/* =========================
   CUSTOMER BOOKING CARDS
========================= */

function statusBadge(status) {
  return `
    <span class="badge ${status}">
      ${escapeHTML(status)}
    </span>
  `;
}

function renderBookings() {
  const bookings = sortedAppointments(appointments);

  if (!bookings.length) {
    bookingList.innerHTML = `
      <div class="empty-state">
        <h2>Your next fresh start is waiting.</h2>

        <p>
          Create a demo booking and it will appear here.
        </p>

        <a href="#explore" class="button primary">
          Explore services
        </a>
      </div>
    `;

    return;
  }

  bookingList.innerHTML = bookings.map(booking => {
    const canReschedule =
      booking.status === "confirmed" &&
      appointmentTimestamp(booking) > Date.now();

    return `
      <article class="booking-card">
        <div class="booking-top">
          <span class="reference">
            ${escapeHTML(booking.reference)}
          </span>

          ${statusBadge(booking.status)}
        </div>

        <h2>${escapeHTML(booking.serviceName)}</h2>

        <dl class="booking-details">
          <div>
            <dt>Customer</dt>
            <dd>${escapeHTML(booking.name)}</dd>
          </div>

          <div>
            <dt>Barber</dt>
            <dd>${escapeHTML(barberName(booking.barberId))}</dd>
          </div>

          <div>
            <dt>Date</dt>
            <dd>${formatDate(booking.date)}</dd>
          </div>

          <div>
            <dt>Time</dt>
            <dd>${formatTime(booking.time)} WAT</dd>
          </div>

          <div>
            <dt>Duration</dt>
            <dd>${booking.duration} minutes</dd>
          </div>

          <div>
            <dt>Price</dt>
            <dd>${money(booking.price)}</dd>
          </div>
        </dl>

        ${booking.status === "confirmed" ? `
          <div class="booking-actions">
            ${canReschedule ? `
              <button
                class="button secondary small"
                data-action="reschedule"
                data-id="${booking.id}"
              >
                Reschedule
              </button>

              <button
                class="button secondary small"
                data-action="calendar"
                data-id="${booking.id}"
              >
                Add to calendar
              </button>
            ` : ""}

            <button
              class="button danger small"
              data-action="cancel"
              data-id="${booking.id}"
            >
              Cancel
            </button>
          </div>
        ` : ""}
      </article>
    `;
  }).join("");
}

/* =========================
   OWNER DASHBOARD
========================= */

function filteredOwnerAppointments() {
  const search = searchInput.value.trim().toLowerCase();
  const status = statusInput.value;

  return sortedAppointments(
    appointments.filter(appointment => {
      const searchableText = [
        appointment.name,
        appointment.reference,
        appointment.serviceName,
        barberName(appointment.barberId)
      ].join(" ").toLowerCase();

      const matchesSearch = searchableText.includes(search);

      const matchesStatus =
        status === "all" ||
        appointment.status === status;

      return matchesSearch && matchesStatus;
    })
  );
}

function renderOwner() {
  const upcoming = appointments.filter(appointment =>
    appointment.status === "confirmed" &&
    appointmentTimestamp(appointment) > Date.now()
  );

  const completed = appointments.filter(
    appointment => appointment.status === "completed"
  );

  const value = appointments
    .filter(appointment => appointment.status !== "cancelled")
    .reduce((total, appointment) => total + appointment.price, 0);

  document.getElementById("stat-total").textContent =
    appointments.length;

  document.getElementById("stat-upcoming").textContent =
    upcoming.length;

  document.getElementById("stat-completed").textContent =
    completed.length;

  document.getElementById("stat-value").textContent =
    money(value);

  const rows = filteredOwnerAppointments();

  if (!rows.length) {
    ownerTable.innerHTML = `
      <tr>
        <td colspan="7">
          No appointments match. Create a booking or change your filters.
        </td>
      </tr>
    `;

    return;
  }

  ownerTable.innerHTML = rows.map(booking => `
    <tr>
      <td>
        <strong>${escapeHTML(booking.name)}</strong>
        <small>${escapeHTML(booking.reference)}</small>
      </td>

      <td>
        ${escapeHTML(booking.serviceName)}
        <small>${booking.duration} minutes</small>
      </td>

      <td>
        ${formatDate(booking.date)}
        <small>${formatTime(booking.time)} WAT</small>
      </td>

      <td>${escapeHTML(barberName(booking.barberId))}</td>

      <td>${money(booking.price)}</td>

      <td>${statusBadge(booking.status)}</td>

      <td>
        ${booking.status === "confirmed" ? `
          <div class="table-actions">
            <button
              class="button secondary small"
              data-action="complete"
              data-id="${booking.id}"
            >
              Complete
            </button>

            <button
              class="button danger small"
              data-action="cancel"
              data-id="${booking.id}"
            >
              Cancel
            </button>
          </div>
        ` : "—"}
      </td>
    </tr>
  `).join("");
}

function updateAppointment(id, status) {
  if (storageAvailable) {
    appointments = loadAppointments(appointments);
  }

  const booking = appointments.find(
    appointment => appointment.id === id
  );

  if (!booking || booking.status !== "confirmed") {
    notify("This appointment has already changed.");
    renderAll();
    return;
  }

  const question = status === "cancelled"
    ? "Cancel this demo appointment?"
    : "Mark this demo appointment as completed?";

  if (!window.confirm(question)) {
    return;
  }

  booking.status = status;

  const persisted = saveAppointments();

  renderAll();

  notify(
    `Appointment ${status}.` +
    (persisted ? "" : " This change lasts only for this visit.")
  );
}

/* =========================
   CALENDAR DOWNLOAD
========================= */

function downloadFile(filename, content, type) {
  const file = new Blob([content], { type });
  const url = URL.createObjectURL(file);

  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadCalendar(booking) {
  function calendarText(value) {
    return String(value)
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  }

  function calendarDate(date) {
    return date
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  }

  const start = new Date(appointmentTimestamp(booking));

  const end = new Date(
    start.getTime() + booking.duration * 60000
  );

  const content = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BookLocal//Portfolio Demo//EN",
    "BEGIN:VEVENT",
    `UID:${booking.id}@booklocal.demo`,
    `DTSTAMP:${calendarDate(new Date())}`,
    `DTSTART:${calendarDate(start)}`,
    `DTEND:${calendarDate(end)}`,
    `SUMMARY:${calendarText(booking.serviceName)} - BookLocal demo`,
    `DESCRIPTION:Demo appointment only. Reference: ${calendarText(booking.reference)}. No real appointment has been made.`,
    "END:VEVENT",
    "END:VCALENDAR",
    ""
  ].join("\r\n");

  downloadFile(
    `${booking.reference}.ics`,
    content,
    "text/calendar;charset=utf-8"
  );
}

/* =========================
   CSV EXPORT
========================= */

function exportAppointments() {
  const filtered = filteredOwnerAppointments();

  if (!filtered.length) {
    notify("There are no matching appointments to export.");
    return;
  }

  const rows = [
    [
      "Reference",
      "Customer",
      "Service",
      "Date",
      "Time (WAT)",
      "Barber",
      "Amount (NGN)",
      "Status"
    ],

    ...filtered.map(booking => [
      booking.reference,
      booking.name,
      booking.serviceName,
      booking.date,
      booking.time,
      barberName(booking.barberId),
      booking.price,
      booking.status
    ])
  ];

  function csvCell(value) {
    let text = String(value);

    // Prevent spreadsheet programs treating user text as a formula.
    if (/^\s*[=+\-@]/.test(text)) {
      text = `'${text}`;
    }

    return `"${text.replace(/"/g, '""')}"`;
  }

  const csv = "\uFEFF" + rows
    .map(row => row.map(csvCell).join(","))
    .join("\r\n");

  downloadFile(
    "booklocal-appointments.csv",
    csv,
    "text/csv;charset=utf-8"
  );
}

/* =========================
   EVENT LISTENERS
========================= */

document.addEventListener("click", event => {
  const categoryButton = event.target.closest("[data-category]");

  if (categoryButton) {
    selectedCategory = categoryButton.dataset.category;

    document.querySelectorAll("[data-category]").forEach(button => {
      const active =
        button.dataset.category === selectedCategory;

      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    renderServices();
    return;
  }

  const button = event.target.closest("button[data-action]");

  if (!button) {
    return;
  }

  const action = button.dataset.action;
  const id = button.dataset.id;

  if (action === "book") {
    openBooking(id);
    return;
  }

  if (action === "cancel") {
    updateAppointment(id, "cancelled");
    return;
  }

  if (action === "complete") {
    updateAppointment(id, "completed");
    return;
  }

  const appointment = appointments.find(
    item => item.id === id
  );

  if (!appointment) {
    notify("Appointment not found.");
    return;
  }

  if (action === "reschedule") {
    openBooking(appointment.serviceId, appointment.id);
  }

  if (action === "calendar") {
    downloadCalendar(appointment);
  }
});

document.getElementById("browse-services").addEventListener(
  "click",
  () => {
    document.getElementById("services").scrollIntoView({
      behavior: "smooth"
    });
  }
);

document.getElementById("close-dialog").addEventListener(
  "click",
  () => dialog.close()
);

dialog.addEventListener("click", event => {
  if (event.target !== dialog) {
    return;
  }

  const bounds = dialog.getBoundingClientRect();

  const outside =
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom;

  if (outside) {
    dialog.close();
  }
});

barberInput.addEventListener("change", () => {
  bookingError.textContent = "";
  refreshTimeOptions();
});

dateInput.addEventListener("change", () => {
  bookingError.textContent = "";
  refreshTimeOptions();
});

searchInput.addEventListener("input", renderOwner);
statusInput.addEventListener("change", renderOwner);

document.getElementById("export-bookings").addEventListener(
  "click",
  exportAppointments
);

window.addEventListener("hashchange", () => {
  showPage(location.hash.slice(1));
});

window.addEventListener("storage", event => {
  if (event.key !== STORAGE_KEY && event.key !== null) {
    return;
  }

  appointments = loadAppointments(appointments);

  renderAll();

  if (dialog.open) {
    refreshTimeOptions();
  }
});

/* =========================
   START THE APPLICATION
========================= */

function renderAll() {
  renderServices();
  renderBookings();
  renderOwner();
}

renderAll();
updateStorageNotice();
showPage(location.hash.slice(1) || "explore");