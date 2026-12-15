const app = document.getElementById("app");
const modal = document.getElementById("modal");
const toast = document.getElementById("toast");
let token = localStorage.getItem("tg_token") || "";
let currentUser = null;
let calendarMonth = new Date();
let selectedEventId = null;

const api = async (path, options = {}) => {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Erro ao comunicar com o servidor");
  return data;
};

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function openModal(content) {
  modal.innerHTML = `<div class="modal">${content}</div>`;
  modal.hidden = false;
  modal.querySelector(".close-button")?.addEventListener("click", closeModal);
  modal.onclick = (event) => { if (event.target === modal) closeModal(); };
}

function closeModal() {
  modal.hidden = true;
  modal.innerHTML = "";
}

function initials(name) {
  return (name || "?").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function avatar(user) {
  if (user?.photo) return `<span class="avatar" style="background-image:url('${esc(user.photo)}')"></span>`;
  return `<span class="avatar">${esc(initials(user?.nickname || user?.email))}</span>`;
}

async function refreshSession() {
  try {
    const data = await api("/api/session");
    currentUser = data.user;
  } catch {
    currentUser = null;
  }
  updateHeader();
  if (currentUser) refreshNotifications();
}

function updateHeader() {
  const login = document.getElementById("loginButton");
  const register = document.getElementById("registerButton");
  const profile = document.getElementById("profileButton");
  const notification = document.getElementById("notificationButton");
  if (currentUser) {
    login.hidden = true;
    register.hidden = true;
    profile.hidden = false;
    notification.hidden = false;
    document.getElementById("headerName").textContent = currentUser.nickname || currentUser.email;
    const headerAvatar = document.getElementById("headerAvatar");
    headerAvatar.textContent = initials(currentUser.nickname || currentUser.email);
    if (currentUser.photo) {
      headerAvatar.style.backgroundImage = `url('${currentUser.photo}')`;
    } else {
      headerAvatar.style.backgroundImage = "";
    }
  } else {
    login.hidden = false;
    register.hidden = false;
    profile.hidden = true;
    notification.hidden = true;
  }
}

async function refreshNotifications() {
  if (!currentUser) return;
  try {
    const data = await api("/api/notifications");
    document.getElementById("notificationCount").textContent = data.unread || "";
  } catch {}
}

function openAuth(mode = "login") {
  const register = mode === "register";
  openModal(`
    <div class="modal-head"><h2>${register ? "Criar cadastro" : "Bem-vindo de volta"}</h2><button class="close-button" aria-label="Fechar">×</button></div>
    <form id="authForm" class="form-grid">
      ${register ? `
        <div class="field"><label for="nickname">Apelido</label><input id="nickname" name="nickname" autocomplete="nickname"></div>
        <div class="field"><label for="age">Idade</label><input id="age" name="age" type="number" min="1" max="120"></div>
      ` : ""}
      <div class="field ${register ? "full" : ""}"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required></div>
      <div class="field ${register ? "full" : ""}"><label for="password">Senha</label><input id="password" name="password" type="password" autocomplete="${register ? "new-password" : "current-password"}" required minlength="${register ? "6" : "1"}"></div>
      ${register ? `<div class="field full"><label for="experience">Tempo de experiência</label><input id="experience" name="experience" placeholder="Ex.: 3 anos em Laser"></div>` : ""}
      <button class="button primary full" type="submit">${register ? "Cadastrar" : "Entrar"}</button>
    </form>
    <p class="auth-switch">${register ? "Já tem conta?" : "Ainda não tem conta?"} <button id="authSwitch">${register ? "Entrar" : "Cadastre-se"}</button></p>
  `);
  document.getElementById("authSwitch").onclick = () => openAuth(register ? "login" : "register");
  document.getElementById("authForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    try {
      const data = await api(register ? "/api/register" : "/api/login", { method: "POST", body: JSON.stringify(body) });
      token = data.token;
      localStorage.setItem("tg_token", token);
      currentUser = data.user;
      updateHeader();
      closeModal();
      showToast(register ? "Cadastro realizado" : "Login realizado");
      refreshNotifications();
      renderHome();
    } catch (error) {
      showToast(error.message);
    }
  });
}

function monthLabel(date) {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(date);
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

async function renderHome() {
  setActiveNav("calendar");
  app.innerHTML = `
    <section class="hero">
      <div class="hero-inner">
        <h1>Encontre sua próxima aventura</h1>
        <p>Conecte tripulantes, organize equipes e participe das melhores competições de vela na Represa de Guarapiranga.</p>
        ${currentUser ? `<div class="hero-actions"><button class="button primary" data-route="event-create">Cadastrar evento</button><button class="button primary" data-route="users">Buscar tripulantes</button></div>` : `<div class="hero-actions"><button class="button primary" data-open="register">Criar minha conta</button><button class="button ghost" data-open="login">Já tenho cadastro</button></div>`}
      </div>
    </section>
    <section class="content dashboard-grid">
      <div class="panel">
        <div class="panel-header">
          <h2>Calendário</h2>
          <div class="month-switcher">
            <button id="prevMonth" aria-label="Mês anterior">‹</button>
            <strong id="monthLabel"></strong>
            <button id="nextMonth" aria-label="Próximo mês">›</button>
          </div>
        </div>
        <div class="calendar" id="calendar"></div>
      </div>
      <aside class="panel side-card">
        ${currentUser ? `
          <h3>Olá, ${esc(currentUser.nickname || "velejador")}</h3>
          <p>Complete seu perfil e seus barcos para ficar pronto para a próxima regata.</p>
          <button class="button secondary" data-route="profile">Meu perfil</button>
          <button class="button ghost" data-route="event-create">Cadastrar evento</button>
        ` : `
          <h3>Entre na tripulação</h3>
          <p>Faça login para cadastrar eventos, indicar disponibilidade e convidar tripulantes.</p>
          <button class="button primary" data-open="register">Cadastrar agora</button>
        `}
        <hr style="border:0;border-top:1px solid var(--line);margin:20px 0">
        <h3>Pesquisa rápida</h3>
        <div class="quick-search"><input id="quickSearch" placeholder="Pessoa ou evento"><button class="button ghost" id="quickSearchButton">Buscar</button></div>
      </aside>
    </section>
  `;
  bindRouteButtons(app);
  bindOpenButtons(app);
  document.getElementById("prevMonth").onclick = () => { calendarMonth.setMonth(calendarMonth.getMonth() - 1); loadCalendar(); };
  document.getElementById("nextMonth").onclick = () => { calendarMonth.setMonth(calendarMonth.getMonth() + 1); loadCalendar(); };
  document.getElementById("quickSearchButton").onclick = () => {
    const value = document.getElementById("quickSearch").value.trim();
    if (value) renderUsers(value);
  };
  await loadCalendar();
}

async function loadCalendar() {
  document.getElementById("monthLabel").textContent = monthLabel(calendarMonth);
  const calendar = document.getElementById("calendar");
  try {
    const data = await api(`/api/events?month=${monthKey(calendarMonth)}`);
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const first = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let html = `<div class="weekdays">${["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].map((d) => `<div>${d}</div>`).join("")}</div><div class="calendar-grid">`;
    for (let i = 0; i < first; i++) html += `<div class="day empty"></div>`;
    const today = new Date();
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const events = data.events.filter((event) => date >= event.start_date && date <= event.end_date);
      const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
      html += `<div class="day ${isToday ? "today" : ""}"><span class="day-number">${day}</span>${events.map((event) => `<button class="calendar-event ${event.start_date !== event.end_date ? "multi" : ""}" data-event="${event.id}">${esc(event.name)}</button>`).join("")}</div>`;
    }
    html += "</div>";
    calendar.innerHTML = html;
    calendar.querySelectorAll("[data-event]").forEach((button) => {
      button.onclick = () => {
        if (!currentUser) return;
        renderEventDetails(Number(button.dataset.event));
      };
    });
  } catch (error) {
    calendar.innerHTML = `<div class="empty">${esc(error.message)}</div>`;
  }
}

async function renderUsers(initialQuery = "") {
  setActiveNav("users");
  app.innerHTML = `
    <section class="content">
      <div class="page-head"><div><h1 class="page-title">Buscar tripulantes</h1><p>Encontre velejadores e conheça seus perfis.</p></div></div>
      <div class="search-row"><input id="userSearch" placeholder="Nome, email ou experiência" value="${esc(initialQuery)}"><button class="button secondary" id="userSearchButton">Buscar</button></div>
      <div class="user-grid" id="userGrid"><div class="empty">Carregando...</div></div>
    </section>
  `;
  const search = async () => {
    const q = document.getElementById("userSearch").value.trim();
    const data = await api(`/api/users?q=${encodeURIComponent(q)}`);
    const grid = document.getElementById("userGrid");
    if (!data.users.length) {
      grid.innerHTML = `<div class="empty">Nenhum tripulante encontrado.</div>`;
      return;
    }
    grid.innerHTML = data.users.map((user) => `
      <article class="user-card">
        ${avatar(user)}
        <div><h3>${esc(user.nickname || "Sem apelido")}</h3><p>${esc(user.experience || "Experiência não informada")}</p></div>
        <button class="button ghost small" data-user="${user.id}">Ver perfil</button>
        ${currentUser && currentUser.id !== user.id ? `<button class="button primary small" data-invite-user="${user.id}">Convidar</button>` : ""}
      </article>
    `).join("");
    grid.querySelectorAll("[data-user]").forEach((button) => button.onclick = () => renderUserProfile(Number(button.dataset.user)));
    grid.querySelectorAll("[data-invite-user]").forEach((button) => button.onclick = () => openInviteModal(Number(button.dataset.inviteUser)));
  };
  document.getElementById("userSearchButton").onclick = search;
  document.getElementById("userSearch").onkeydown = (event) => { if (event.key === "Enter") search(); };
  await search();
}

async function renderUserProfile(id) {
  try {
    const data = await api(`/api/users/${id}`);
    openModal(`
      <div class="modal-head"><h2>Perfil do tripulante</h2><button class="close-button">×</button></div>
      <div style="display:flex;align-items:center;gap:16px">
        ${avatar(data.user)}<div><h2 style="margin:0;color:var(--navy)">${esc(data.user.nickname || "Sem apelido")}</h2><p style="margin:4px 0;color:var(--muted)">${esc(data.user.experience || "Experiência não informada")}${data.user.age ? ` • ${data.user.age} anos` : ""}</p></div>
      </div>
      <h3 style="color:var(--navy);margin-top:22px">Barcos</h3>
      ${data.boats.length ? data.boats.map((boat) => `<div class="event-card" style="grid-template-columns:64px 1fr"><div class="avatar" style="width:64px;height:64px;border-radius:8px;${boat.photo ? `background-image:url('${esc(boat.photo)}')` : ""}"></div><div><h3>${esc(boat.name)}</h3><p>${esc(boat.model || "Modelo não informado")}</p></div></div>`).join("") : `<div class="empty">Nenhum barco cadastrado.</div>`}
    `);
  } catch (error) {
    showToast(error.message);
  }
}

async function renderEvents() {
  setActiveNav("events");
  app.innerHTML = `<section class="content"><div class="page-head"><div><h1 class="page-title">Todos os eventos</h1><p>Regatas e competições cadastradas.</p></div>${currentUser ? `<button class="button primary" data-route="event-create">Cadastrar evento</button>` : ""}</div><div class="event-list" id="eventList"></div></section>`;
  bindRouteButtons(app);
  try {
    const data = await api("/api/events");
    document.getElementById("eventList").innerHTML = data.events.length ? data.events.map(eventCard).join("") : `<div class="empty panel">Nenhum evento cadastrado.</div>`;
    bindEventButtons(document.getElementById("eventList"));
  } catch (error) {
    showToast(error.message);
  }
}

function eventCard(event) {
  const start = new Date(`${event.start_date}T12:00:00`);
  return `
    <article class="event-card">
      <div class="event-date"><strong>${start.getDate()}</strong><span>${new Intl.DateTimeFormat("pt-BR",{month:"short"}).format(start)}</span></div>
      <div><h3>${esc(event.name)}</h3><p>${esc(event.start_date)}${event.end_date !== event.start_date ? ` — ${esc(event.end_date)}` : ""}</p><div class="class-tags">${event.classes.map((item) => `<span class="tag">${esc(item)}</span>`).join("")}</div></div>
      <div class="event-actions"><button class="button ghost small" data-event="${event.id}">Ver evento</button></div>
    </article>
  `;
}

function bindEventButtons(root) {
  root.querySelectorAll("[data-event]").forEach((button) => {
    button.onclick = () => {
      if (!currentUser) return;
      renderEventDetails(Number(button.dataset.event));
    };
  });
}

async function renderProfile() {
  if (!currentUser) return openAuth("login");
  setActiveNav("");
  const [profileData, boatsData] = await Promise.all([api("/api/session"), api("/api/boats")]);
  currentUser = profileData.user;
  app.innerHTML = `
    <section class="content">
      <div class="page-head"><div><h1 class="page-title">Meu perfil</h1><p>Atualize seus dados e seus barcos.</p></div></div>
      <div class="dashboard-grid">
        <form class="panel form-card" id="profileForm">
          <div class="form-grid">
            <div class="field"><label for="profileNickname">Apelido</label><input id="profileNickname" name="nickname" value="${esc(currentUser.nickname || "")}"></div>
            <div class="field"><label for="profileAge">Idade</label><input id="profileAge" name="age" type="number" min="1" max="120" value="${currentUser.age || ""}"></div>
            <div class="field full"><label for="profileExperience">Tempo de experiência</label><input id="profileExperience" name="experience" value="${esc(currentUser.experience || "")}"></div>
            <div class="field full"><label for="profilePhoto">Foto de perfil (URL)</label><input id="profilePhoto" name="photo" type="url" value="${esc(currentUser.photo || "")}" placeholder="https://..."></div>
            <button class="button primary" type="submit">Salvar perfil</button>
          </div>
        </form>
        <aside class="panel side-card">
          <h3>Meus barcos</h3>
          <div id="boatList">${boatsData.boats.map((boat) => `<div style="border-bottom:1px solid var(--line);padding:10px 0"><strong>${esc(boat.name)}</strong><br><small>${esc(boat.model || "Modelo não informado")}</small></div>`).join("") || `<p>Nenhum barco cadastrado.</p>`}</div>
          <button class="button secondary" id="addBoatButton">Adicionar barco</button>
        </aside>
      </div>
    </section>
  `;
  document.getElementById("profileForm").onsubmit = async (event) => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const data = await api("/api/profile", { method: "PUT", body: JSON.stringify(body) });
      currentUser = data.user;
      updateHeader();
      showToast("Perfil atualizado");
    } catch (error) { showToast(error.message); }
  };
  document.getElementById("addBoatButton").onclick = openBoatModal;
}

function openBoatModal() {
  openModal(`
    <div class="modal-head"><h2>Adicionar barco</h2><button class="close-button">×</button></div>
    <form id="boatForm" class="form-grid">
      <div class="field"><label for="boatName">Nome</label><input id="boatName" name="name" required></div>
      <div class="field"><label for="boatModel">Modelo</label><input id="boatModel" name="model" placeholder="Laser, Star, Hobiecat..."></div>
      <div class="field full"><label for="boatPhoto">Foto do barco (URL)</label><input id="boatPhoto" name="photo" type="url" placeholder="https://..."></div>
      <button class="button primary" type="submit">Salvar barco</button>
    </form>
  `);
  document.getElementById("boatForm").onsubmit = async (event) => {
    event.preventDefault();
    try {
      await api("/api/boats", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget).entries())) });
      closeModal();
      showToast("Barco cadastrado");
      renderProfile();
    } catch (error) { showToast(error.message); }
  };
}

function renderEventCreate() {
  if (!currentUser) return openAuth("login");
  setActiveNav("");
  app.innerHTML = `
    <section class="content">
      <div class="page-head"><div><h1 class="page-title">Cadastrar evento</h1><p>Informe datas e classes participantes.</p></div></div>
      <form class="panel form-card" id="eventForm">
        <div class="form-grid">
          <div class="field full"><label for="eventName">Nome do evento</label><input id="eventName" name="name" required></div>
          <div class="field"><label for="startDate">Data inicial</label><input id="startDate" name="startDate" type="date" required></div>
          <div class="field"><label for="endDate">Data final</label><input id="endDate" name="endDate" type="date" required></div>
          <div class="field full"><label>Classes participantes</label><div class="check-row">${["M.O.","Laser","Star","Hobiecat"].map((item) => `<label><input type="checkbox" name="classes" value="${item}">${item}</label>`).join("")}</div></div>
          <div class="field full"><label for="noticeUrl">Link do Aviso de Regata (opcional)</label><input id="noticeUrl" name="noticeUrl" type="url" placeholder="https://..."></div>
          <button class="button primary" type="submit">Publicar evento</button>
        </div>
      </form>
    </section>
  `;
  document.getElementById("eventForm").onsubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = {
      name: data.get("name"),
      startDate: data.get("startDate"),
      endDate: data.get("endDate"),
      noticeUrl: data.get("noticeUrl"),
      classes: data.getAll("classes")
    };
    try {
      await api("/api/events", { method: "POST", body: JSON.stringify(body) });
      showToast("Evento publicado");
      renderEvents();
    } catch (error) { showToast(error.message); }
  };
}

function dateRange(start, end) {
  const values = [];
  const cursor = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);
  while (cursor <= last) {
    values.push(`${cursor.getFullYear()}-${String(cursor.getMonth()+1).padStart(2,"0")}-${String(cursor.getDate()).padStart(2,"0")}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return values;
}

async function renderEventDetails(id) {
  if (!currentUser) return;
  selectedEventId = id;
  setActiveNav("");
  try {
    const data = await api(`/api/events/${id}/details`);
    const event = data.event;
    app.innerHTML = `
      <section class="content">
        <div class="panel">
          <div class="details-header">
            <span>${esc(event.start_date)}${event.end_date !== event.start_date ? ` — ${esc(event.end_date)}` : ""}</span>
            <h1>${esc(event.name)}</h1>
            <div class="class-tags">${event.classes.map((item) => `<span class="tag" style="background:rgba(255,255,255,.14);color:white">${esc(item)}</span>`).join("")}</div>
          </div>
          <div class="details-body">
            ${currentUser ? `
              <button class="panel choice-card ${data.myAvailability ? "active" : ""}" id="availableChoice"><h3>Estou disponível</h3><p>Cadastre sua função e indique os dias em que pode participar.</p></button>
              <button class="panel choice-card ${data.myBoatEntry ? "active" : ""}" id="boatChoice"><h3>Tenho barco</h3><p>Selecione seu barco e organize a tripulação confirmada.</p></button>
            ` : `
              <div class="panel choice-card"><h3>Estou disponível</h3><p>Entre na sua conta para se candidatar.</p></div>
              <div class="panel choice-card"><h3>Tenho barco</h3><p>Entre na sua conta para cadastrar seu barco.</p></div>
            `}
          </div>
          ${event.notice_url ? `<div style="padding:0 20px 20px"><a class="button ghost" href="${esc(event.notice_url)}" target="_blank" rel="noopener">Abrir Aviso de Regata</a></div>` : ""}
        </div>
      </section>
    `;
    document.getElementById("availableChoice")?.addEventListener("click", () => openAvailabilityModal(data));
    document.getElementById("boatChoice")?.addEventListener("click", () => openBoatEntryModal(data));
  } catch (error) {
    showToast(error.message);
  }
}

async function openAvailabilityModal(eventData) {
  const event = eventData.event;
  const existing = eventData.myAvailability;
  const days = dateRange(event.start_date, event.end_date);
  openModal(`
    <div class="modal-head"><h2>Estou disponível</h2><button class="close-button">×</button></div>
    <div class="rules"><strong>Como funciona:</strong> apresente sua experiência com honestidade, respeite a equipe e confirme apenas os dias em que realmente poderá participar.</div>
    <form id="availabilityForm" class="form-grid" style="margin-top:16px">
      <div class="field full"><label for="role">Função pretendida</label><input id="role" name="role" value="${esc(existing?.role || "")}" placeholder="Proeiro, timoneiro, trimmer..." required></div>
      ${days.length > 1 ? `<div class="field full"><label>Dias de disponibilidade</label><div class="check-row">${days.map((day) => `<label><input type="checkbox" name="days" value="${day}" ${(existing?.days || []).includes(day) ? "checked" : ""}>${day.split("-").reverse().join("/")}</label>`).join("")}</div></div>` : ""}
      <div class="field full"><label for="presentation">Apresentação</label><textarea id="presentation" name="presentation" placeholder="Conte sua experiência, preferências e o que pode contribuir." required>${esc(existing?.presentation || "")}</textarea></div>
      <button class="button primary" type="submit">${existing ? "Salvar alterações" : "Confirmar disponibilidade"}</button>
    </form>
  `);
  document.getElementById("availabilityForm").onsubmit = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const body = { eventId: eventData.event.id, role: formData.get("role"), presentation: formData.get("presentation"), days: formData.getAll("days") };
    if (days.length === 1) body.days = days;
    try {
      await api("/api/availability", { method: "POST", body: JSON.stringify(body) });
      closeModal();
      showToast("Disponibilidade salva");
      renderEventDetails(eventData.event.id);
    } catch (error) { showToast(error.message); }
  };
}

async function openBoatEntryModal(eventData) {
  try {
    const data = await api("/api/boats");
    const existing = eventData.myBoatEntry;
    const crewNames = existing?.confirmed_crew
      ? existing.confirmed_crew.split(",").map((name) => name.trim()).filter(Boolean)
      : [];
    while (crewNames.length < 3) crewNames.push("");
    openModal(`
      <div class="modal-head"><h2>Tenho barco</h2><button class="close-button">×</button></div>
      ${data.boats.length ? `
        <form id="boatEntryForm" class="form-grid">
          <div class="field full"><label for="boatEntry">Meu barco</label><select id="boatEntry" name="boatId" required>${data.boats.map((boat) => `<option value="${boat.id}" ${existing?.boat_id === boat.id ? "selected" : ""}>${esc(boat.name)} — ${esc(boat.model || "")}</option>`).join("")}</select></div>
          <div class="field full">
            <label>Tripulação confirmada</label>
            <div id="confirmedCrewFields" class="crew-fields">
              ${crewNames.map((name, index) => `<input type="text" name="crewMember" value="${esc(name)}" placeholder="Nome do tripulante ${index + 1}" aria-label="Nome do tripulante ${index + 1}">`).join("")}
            </div>
            <button type="button" class="button ghost small" id="addCrewField">+ Criar novo tripulante</button>
          </div>
          <div class="field full crew-form-actions">
            <button class="button primary" type="submit" name="action" value="save">${existing ? "Salvar alterações" : "Confirmar participação"}</button>
            <button class="button secondary" type="submit" name="action" value="searchCrew">Quero buscar tripulação</button>
          </div>
        </form>
      ` : `<p class="empty">Você ainda não cadastrou um barco.</p><button class="button primary" id="modalAddBoat">Cadastrar barco</button>`}
    `);
    document.getElementById("modalAddBoat")?.addEventListener("click", openBoatModal);
    document.getElementById("addCrewField")?.addEventListener("click", () => {
      const fields = document.getElementById("confirmedCrewFields");
      const nextNumber = fields.querySelectorAll('input[name="crewMember"]').length + 1;
      const input = document.createElement("input");
      input.type = "text";
      input.name = "crewMember";
      input.placeholder = `Nome do tripulante ${nextNumber}`;
      input.setAttribute("aria-label", `Nome do tripulante ${nextNumber}`);
      fields.appendChild(input);
      input.focus();
    });
    document.getElementById("boatEntryForm")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      const lookingForCrew = event.submitter?.value === "searchCrew";
      const confirmedCrew = formData.getAll("crewMember").map((name) => String(name).trim()).filter(Boolean).join(", ");
      const body = { eventId: eventData.event.id, boatId: Number(formData.get("boatId")), confirmedCrew, lookingForCrew };
      try {
        await api("/api/boat-entry", { method: "POST", body: JSON.stringify(body) });
        closeModal();
        showToast("Participação com barco salva");
        if (body.lookingForCrew) renderUsers();
        else renderEventDetails(eventData.event.id);
      } catch (error) { showToast(error.message); }
    });
  } catch (error) { showToast(error.message); }
}

async function openInviteModal(inviteeId) {
  if (!currentUser) return openAuth("login");
  try {
    const [boatsData, eventsData] = await Promise.all([api("/api/boats"), api("/api/events")]);
    if (!boatsData.boats.length) {
      openModal(`
        <div class="modal-head"><h2>Convidar tripulante</h2><button class="close-button">×</button></div>
        <p class="empty">Cadastre um barco antes de enviar convites.</p>
      `);
      return;
    }
    if (!eventsData.events.length) {
      openModal(`
        <div class="modal-head"><h2>Convidar tripulante</h2><button class="close-button">×</button></div>
        <p class="empty">Cadastre um evento antes de enviar convites.</p>
      `);
      return;
    }
    openModal(`
      <div class="modal-head"><h2>Convidar tripulante</h2><button class="close-button">×</button></div>
      <form id="inviteForm" class="form-grid">
        <div class="field full"><label for="inviteEvent">Evento</label><select id="inviteEvent" name="eventId" required>${eventsData.events.map((event) => `<option value="${event.id}">${esc(event.name)} — ${esc(event.start_date)}</option>`).join("")}</select></div>
        <div class="field full"><label for="inviteBoat">Barco solicitante</label><select id="inviteBoat" name="boatId" required>${boatsData.boats.map((boat) => `<option value="${boat.id}">${esc(boat.name)} — ${esc(boat.model || "")}</option>`).join("")}</select></div>
        <button class="button primary" type="submit">Enviar convite</button>
      </form>
    `);
    document.getElementById("inviteForm").onsubmit = async (event) => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      try {
        await api("/api/invitations", {
          method: "POST",
          body: JSON.stringify({
            inviteeId: inviteeId,
            eventId: Number(formData.get("eventId")),
            boatId: Number(formData.get("boatId"))
          })
        });
        closeModal();
        showToast("Convite enviado");
      } catch (error) { showToast(error.message); }
    };
  } catch (error) { showToast(error.message); }
}

async function openNotifications() {
  if (!currentUser) return openAuth("login");
  try {
    const data = await api("/api/notifications");
    openModal(`
      <div class="notification-panel">
        <div class="modal-head"><h2>Notificações</h2><button class="close-button">×</button></div>
        ${data.notifications.length ? data.notifications.map((item) => `
          <article class="notification-item ${item.read ? "" : "unread"}">
            <h4>${esc(item.title)}</h4><p>${esc(item.message)}</p>
            ${item.type === "invitation" ? `<div class="notification-actions"><button class="button primary small" data-invite="${item.invitation_id}" data-status="accepted">Aceitar</button><button class="button danger small" data-invite="${item.invitation_id}" data-status="declined">Recusar</button></div>` : ""}
          </article>
        `).join("") : `<div class="empty">Nenhuma notificação.</div>`}
      </div>
    `);
    await api("/api/notifications/read", { method: "POST", body: "{}" });
    document.getElementById("notificationCount").textContent = "";
    modal.querySelectorAll("[data-invite]").forEach((button) => button.onclick = async () => {
      try {
        await api(`/api/invitations/${button.dataset.invite}/respond`, { method: "POST", body: JSON.stringify({ status: button.dataset.status }) });
        showToast(button.dataset.status === "accepted" ? "Convite aceito" : "Convite recusado");
        openNotifications();
      } catch (error) { showToast(error.message); }
    });
  } catch (error) { showToast(error.message); }
}

function setActiveNav(route) {
  document.querySelectorAll(".nav-link").forEach((button) => button.classList.toggle("active", button.dataset.route === route));
}

function bindRouteButtons(root) {
  root.querySelectorAll("[data-route]").forEach((button) => button.onclick = () => routeTo(button.dataset.route));
}

function bindOpenButtons(root) {
  root.querySelectorAll("[data-open]").forEach((button) => button.onclick = () => openAuth(button.dataset.open));
}

function routeTo(route) {
  if (route === "calendar" || route === "home") renderHome();
  else if (route === "users") renderUsers();
  else if (route === "events") renderEvents();
  else if (route === "profile") renderProfile();
  else if (route === "event-create") renderEventCreate();
  else if (route === "logout") logout();
}

async function logout() {
  try { await api("/api/logout", { method: "POST", body: "{}" }); } catch {}
  token = "";
  currentUser = null;
  localStorage.removeItem("tg_token");
  updateHeader();
  renderHome();
}

document.getElementById("homeBrand").onclick = () => routeTo("home");
document.getElementById("loginButton").onclick = () => openAuth("login");
document.getElementById("registerButton").onclick = () => openAuth("register");
document.getElementById("profileButton").onclick = () => routeTo("profile");
document.getElementById("notificationButton").onclick = openNotifications;
document.querySelectorAll("[data-route]").forEach((button) => button.onclick = () => routeTo(button.dataset.route));

bindOpenButtons(document);
refreshSession().finally(renderHome);
