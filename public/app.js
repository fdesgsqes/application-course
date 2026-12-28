const state = {
  app: null,
  authMode: "login",
  invite: new URLSearchParams(location.search).get("invite"),
  access: new URLSearchParams(location.search).get("access"),
  pdf: new URLSearchParams(location.search).get("pdf"),
  listQuery: "",
  view: "app",
  scanner: {
    pending: null,
    target: "item",
    facingMode: "environment",
    engine: "BarcodeDetector" in window ? "native" : "quagga",
    nativeDetector: null,
    nativeStream: null,
    nativeTimer: null,
    nativeFailures: 0,
    refreshOnClose: false,
    quaggaHandler: null,
    quaggaProcessedHandler: null
  },
  helpActive: false
};

const categories = ["Frais", "Epicerie", "Boissons", "Surgeles", "Hygiene", "Maison", "Bebe", "Animal", "Autre"];
const units = ["", "piece", "kg", "g", "L", "ml", "paquet", "boite"];
const $ = (selector) => document.querySelector(selector);
const money = (value) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(Number(value || 0));

function escapeText(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function escapeAttr(value) {
  return escapeText(value).replaceAll('"', "&quot;");
}

function dateLabel(value) {
  if (!value) return "Aucune date";
  const date = new Date(`${value}T12:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((date - today) / 86400000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Demain";
  if (diff === -1) return "Hier";
  return date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

function inferCategory(name, fallback = "Autre") {
  const text = String(name || "").toLowerCase();
  const rules = [
    ["Frais", ["lait", "yaourt", "fromage", "beurre", "creme", "jambon", "oeuf", "salade", "tomate", "poulet", "viande", "poisson"]],
    ["Boissons", ["eau", "jus", "soda", "cafe", "the", "biere", "vin"]],
    ["Surgeles", ["surgele", "glace", "pizza surgelee"]],
    ["Hygiene", ["dentifrice", "savon", "shampoing", "gel douche", "deodorant", "papier toilette", "gommage"]],
    ["Maison", ["lessive", "essuie-tout", "eponge", "vaisselle", "poubelle", "vinaigre", "alcool menager"]],
    ["Bebe", ["couche", "lingette", "biberon"]],
    ["Animal", ["croquette", "patee", "litiere"]]
  ];
  for (const [category, keywords] of rules) {
    if (keywords.some((keyword) => text.includes(keyword))) return category;
  }
  return fallback;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    method: options.method || "GET",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) throw new Error(data.error || data.message || "Erreur serveur.");
  return data;
}

function formBody(form) {
  return Object.fromEntries(new FormData(form));
}

function enrichProductBody(body) {
  const usual = state.app.recurringItems.find((item) => item.name.toLowerCase() === String(body.name || "").trim().toLowerCase());
  return {
    ...body,
    category: inferCategory(body.name, usual?.category || "Autre"),
    quantity: body.quantity || usual?.quantity || "1",
    unit: body.unit || usual?.unit || "",
    note: body.note || usual?.note || "",
    imageUrl: body.imageUrl || usual?.imageUrl || "",
    barcode: body.barcode || usual?.barcode || ""
  };
}

function icon(name) {
  const icons = {
    plus: `<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>`,
    trash: `<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/></svg>`,
    edit: `<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/></svg>`,
    copy: `<svg viewBox="0 0 24 24"><path d="M8 8h12v12H8zM4 16V4h12"/></svg>`,
    scan: `<svg viewBox="0 0 24 24"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10"/></svg>`,
    cameraSwitch: `<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3"/><path d="M7 13a5 5 0 0 1 8-4M17 13a5 5 0 0 1-8 4M15 7V4h3M9 19v-3H6"/></svg>`,
    qr: `<svg viewBox="0 0 24 24"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v4h-4v-2h2zM14 18h2v2h-2z"/></svg>`,
    print: `<svg viewBox="0 0 24 24"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z"/></svg>`,
    settings: `<svg viewBox="0 0 24 24"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1A2 2 0 1 1 4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1A2 2 0 1 1 7.1 4.2l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.6V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1A2 2 0 1 1 20 7.1l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.6 1h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.8 1z"/></svg>`,
    check: `<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>`,
    users: `<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.8M16 3.1a4 4 0 0 1 0 7.8"/></svg>`,
    archive: `<svg viewBox="0 0 24 24"><path d="M21 8H3l2-4h14l2 4zM5 8v12h14V8M10 12h4"/></svg>`
  };
  return icons[name] || "";
}

function logoMark(size = "") {
  return `<div class="brand-mark ${size}"><img src="/assets/app-logo.png" alt="Application Course"></div>`;
}

function toast(message, type = "ok") {
  const node = document.createElement("div");
  node.className = `toast ${type}`;
  node.textContent = message;
  document.body.appendChild(node);
  setTimeout(() => node.remove(), 3200);
}

function shoppingAddedNotice(productName) {
  const node = document.createElement("div");
  node.className = "shopping-added-pop";
  node.innerHTML = `<strong>Produit non present dans la liste ajoute</strong><span>${escapeText(productName)} a ete coche et sera propose dans les habituels.</span>`;
  document.body.appendChild(node);
  setTimeout(() => node.remove(), 4200);
}

async function refresh() {
  state.app = await api("/api/me");
  render();
}

function authView() {
  const isRegister = state.authMode === "register";
  const inviteNotice = state.invite ? `<div class="notice">Invitation detectee. Connecte-toi ou cree un compte pour rejoindre la famille.</div>` : "";
  return `
    <main class="auth-shell">
      <section class="brand-panel">
        ${logoMark()}
        <h1>Application Course</h1>
        <p>Une liste commune, un planning clair, des invitations securisees et les produits habituels toujours sous la main.</p>
        <div class="feature-strip"><span>Planning</span><span>Scan</span><span>Famille</span><span>Historique</span></div>
      </section>
      <section class="auth-panel">
        ${inviteNotice}
        <div class="tabs">
          <button class="${!isRegister ? "active" : ""}" data-auth="login">Connexion</button>
          <button class="${isRegister ? "active" : ""}" data-auth="register">Creer un compte</button>
        </div>
        <form id="authForm" class="stack">
          ${isRegister ? `<label>Nom<input name="name" autocomplete="name" required minlength="2"></label>` : ""}
          <label>Email<input name="email" type="email" autocomplete="email" required></label>
          <label>Mot de passe<input name="password" type="password" required minlength="${isRegister ? 8 : 1}"></label>
          ${isRegister && !state.invite ? `<label>Nom de la famille<input name="familyName" required minlength="2" placeholder="Famille Martin"></label>` : ""}
          <button class="primary wide" type="submit">${isRegister ? "Creer l'espace" : "Se connecter"}</button>
        </form>
      </section>
    </main>
  `;
}

function appView() {
  const app = state.app;
  const checked = app.items.filter((item) => item.checked).length;
  const total = app.items.reduce((sum, item) => sum + Number(item.price || 0), 0);
  const responsible = app.members.find((member) => member.id === app.list.responsibleUserId)?.name || "A definir";
  const isResponsible = app.list.responsibleUserId === app.user.id;
  const isShopping = app.list.mode === "shopping";
  const visibleItems = app.items.slice(0, 10);
  const hiddenItemsCount = Math.max(0, app.items.length - visibleItems.length);
  const grouped = categories.map((category) => [category, visibleItems.filter((item) => item.category === category)]).filter(([, items]) => items.length);
  return `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand-row">${logoMark("small")}<div><strong>${escapeText(app.family.name)}</strong><span>${escapeText(app.user.name)}</span></div></div>
        <button class="ghost wide" id="logout">Deconnexion</button>
      </aside>
      <main class="workspace">
        <header class="topbar">
          <div><p class="eyebrow">Prochaines courses</p><h1>${dateLabel(app.list.shoppingDate)}</h1><span class="muted">Responsable : ${escapeText(responsible)}${isShopping ? " - en magasin" : ""}</span></div>
          ${isResponsible && app.list.shoppingDate && !isShopping ? `<button class="primary shopping-day-button" id="startShopping">${icon("check")} Je suis en magasin</button>` : ""}
          ${isShopping ? `<button class="primary shopping-day-button" id="openShoppingPage">${icon("archive")} Voir les courses</button>` : ""}
          <div class="quick-stats"><div><strong>${checked}/${app.items.length}</strong><span>achetes</span></div><div><strong>${money(total)}</strong><span>estime</span></div><div><strong>${money(app.list.budget)}</strong><span>budget</span></div></div>
        </header>
        ${isShopping ? `<section class="live-shopping-banner"><div><strong>Courses en cours</strong><span>${escapeText(responsible)} est en magasin. La liste est verrouillee.</span></div><button class="secondary" id="openShoppingPageFromBanner">${icon("archive")} Voir la page courses</button></section>` : ""}
        <section class="layout">
          <div class="main-column">
            <section class="panel">
              <div class="panel-head">
                <div><h2>Liste de courses</h2><p>${app.items.length ? "Tout le monde peut contribuer." : "Ajoute le premier produit."}</p></div>
                <div class="button-row">
                  <button class="icon-button" id="printList" title="Imprimer" data-help="print">${icon("print")}</button>
                  <button class="icon-button" id="openPdfQr" title="Lien PDF" data-help="pdf-qr">${icon("qr")}</button>
                  <button class="icon-button danger" id="clearList" title="Vider la liste" ${isShopping || !app.items.length ? "disabled" : ""}>${icon("trash")}</button>
                  <button class="icon-button" id="openScanner" title="Scanner" data-help="scan-list" ${isShopping && !isResponsible ? "disabled" : ""}>${icon("scan")}</button>
                </div>
              </div>
              ${isShopping ? `<div class="notice">Les courses sont en cours. La liste est verrouillee: tu peux seulement cocher ou scanner.</div>` : ""}
              <form id="itemForm" class="item-form ${isShopping ? "locked" : ""}">
                <input name="name" placeholder="Produit" list="usualProducts" autocomplete="off" required ${isShopping ? "disabled" : ""}>
                <datalist id="usualProducts">${app.recurringItems.map((item) => `<option value="${escapeAttr(item.name)}"></option>`).join("")}</datalist>
                <input name="quantity" placeholder="Qte" value="1" ${isShopping ? "disabled" : ""}>
                <select name="unit" ${isShopping ? "disabled" : ""}>${units.map((unit) => `<option>${unit}</option>`).join("")}</select>
                <select name="priority" ${isShopping ? "disabled" : ""}><option value="normal">Normal</option><option value="urgent">Urgent</option><option value="low">Pas urgent</option></select>
                <input name="note" placeholder="Note" ${isShopping ? "disabled" : ""}>
                <input name="category" type="hidden"><input name="barcode" type="hidden">
                <button class="primary" type="submit" ${isShopping ? "disabled" : ""}>${icon("plus")} Ajouter</button>
              </form>
              <div class="groups">${grouped.map(([category, items]) => `<div class="group"><h3>${category}</h3>${items.map(itemRow).join("")}</div>`).join("") || `<div class="empty">La liste est vide pour le moment.</div>`}</div>
              ${hiddenItemsCount ? `<button class="ghost wide" id="showAllItems">Afficher tout (${app.items.length})</button>` : ""}
            </section>
            <section class="panel"><div class="panel-head"><div><h2>Historique</h2><p>Recopie une ancienne course.</p></div></div><div class="history">${app.trips.map(tripRow).join("") || `<div class="empty">Aucune ancienne course.</div>`}</div></section>
          </div>
          <div class="side-column">
            <section class="panel"><h2>Planning</h2><form id="planningForm" class="stack">
              <label>Titre<input name="title" value="${escapeAttr(app.list.title)}"></label>
              <label>Date des courses<input name="shoppingDate" type="date" value="${escapeAttr(app.list.shoppingDate || "")}"></label>
              <label>Responsable<select name="responsibleUserId"><option value="">A definir</option>${app.members.map((member) => `<option value="${member.id}" ${member.id === app.list.responsibleUserId ? "selected" : ""}>${escapeText(member.name)}</option>`).join("")}</select></label>
              <label>Budget estime<input name="budget" type="number" min="0" step="0.01" value="${Number(app.list.budget || 0)}"></label>
              <button class="primary wide" type="submit">${icon("check")} Enregistrer</button>
            </form></section>
            <section class="panel">
              <div class="panel-head"><div><h2>Produits habituels</h2><p>Scanne ou ajoute les produits qui reviennent souvent.</p></div><button class="icon-button" id="scanRecurring" title="Scanner" data-help="scan-recurring">${icon("scan")}</button></div>
              <form id="recurringForm" class="mini-form"><input name="name" placeholder="Produit" required><input name="quantity" placeholder="Qte" value="1"><input name="category" type="hidden"><input name="barcode" type="hidden"><button class="icon-button" title="Ajouter">${icon("plus")}</button></form>
              <div class="mini-list">${app.recurringItems.slice(0, 3).map(recurringMiniRow).join("") || `<p class="muted">Aucun produit habituel.</p>`}</div>
              ${app.recurringItems.length > 3 ? `<button class="ghost wide" id="showAllRecurring">Afficher tout (${app.recurringItems.length})</button>` : ""}
            </section>
            <section class="panel">
              <div class="panel-head"><div><h2>Famille</h2><p>${app.members.length} membre(s)</p></div><button class="icon-button" id="createInvite" title="Creer un lien">${icon("users")}</button></div>
              ${app.membership.role === "admin" ? `<form id="guestMemberForm" class="mini-form access-form"><input name="name" placeholder="Prenom sans compte" required minlength="2"><button class="icon-button" title="Creer un acces">${icon("plus")}</button></form>` : ""}
              <div class="members">${app.members.map(memberRow).join("")}</div>
              <div class="invites">${app.invitations.map(inviteRow).join("") || `<div class="empty">Aucun lien actif.</div>`}</div>
            </section>
            <section class="panel"><div class="panel-head"><div><h2>Parametres famille</h2><p>Nom, budget et notes partagees.</p></div><span class="role-pill">${escapeText(app.membership.role)}</span></div><form id="familySettingsForm" class="stack">
              <label>Nom de la famille<input name="name" value="${escapeAttr(app.family.name)}" ${app.membership.role !== "admin" ? "disabled" : ""}></label>
              <label>Magasin prefere<input name="preferredStore" value="${escapeAttr(app.family.settings?.preferredStore || "")}" ${app.membership.role !== "admin" ? "disabled" : ""}></label>
              <label>Budget par defaut<input name="defaultBudget" type="number" min="0" step="0.01" value="${Number(app.family.settings?.defaultBudget || 0)}" ${app.membership.role !== "admin" ? "disabled" : ""}></label>
              <label>Notes famille<textarea name="notes" rows="4" ${app.membership.role !== "admin" ? "disabled" : ""}>${escapeText(app.family.settings?.notes || "")}</textarea></label>
              <button class="primary wide" type="submit" ${app.membership.role !== "admin" ? "disabled" : ""}>${icon("settings")} Enregistrer les parametres</button>
            </form></section>
          </div>
        </section>
      </main>
      <div id="scannerModal" class="modal" hidden></div>
      <div id="listModal" class="modal" hidden></div>
      <div id="editModal" class="modal" hidden></div>
      <div id="recurringModal" class="modal" hidden></div>
      <div id="qrModal" class="modal" hidden></div>
      <div id="confirmModal" class="modal" hidden></div>
    </div>
  `;
}

function itemRow(item) {
  return `<article class="item ${item.checked ? "checked" : ""} ${item.priority === "urgent" ? "urgent" : ""}">
    <button class="check" disabled aria-label="Cocher">${item.checked ? icon("check") : ""}</button>
    ${item.imageUrl ? `<img src="${escapeAttr(item.imageUrl)}" alt="">` : `<div class="product-placeholder">${escapeText(item.name.slice(0, 1).toUpperCase())}</div>`}
    <div class="item-main"><strong>${escapeText(item.name)}</strong><span>${escapeText([item.quantity, item.unit, item.note].filter(Boolean).join(" - "))}</span></div>
    <div class="item-meta"><b>${money(item.price)}</b><small>${escapeText(item.priority)}</small></div>
    <button class="icon-button" data-edit="${item.id}" title="Modifier">${icon("edit")}</button>
    <button class="icon-button danger" data-delete="${item.id}" title="Supprimer">${icon("trash")}</button>
  </article>`;
}

function recurringMiniRow(item) {
  return `<article class="mini-product">${item.imageUrl ? `<img src="${escapeAttr(item.imageUrl)}" alt="">` : `<span>${escapeText(item.name.slice(0, 1).toUpperCase())}</span>`}<div><strong>${escapeText(item.name)}</strong><small>${escapeText([item.quantity, item.category].filter(Boolean).join(" - "))}</small></div><button class="icon-button danger" data-delete-rec="${item.id}" title="Supprimer">${icon("trash")}</button></article>`;
}

function tripRow(trip) {
  return `<article class="history-row"><div><strong>${dateLabel(trip.shoppingDate) || "Courses"}</strong><span>${trip.items.length} articles - ${money(trip.total)}</span></div><button class="ghost" data-duplicate="${trip.id}">${icon("copy")} Recopier</button></article>`;
}

function memberRow(member) {
  return `<div><div><strong>${escapeText(member.name)}</strong><span>${member.isGuest ? "acces par lien prive" : escapeText(member.role)}</span></div><div class="member-actions">${state.app.membership.role === "admin" && member.isGuest ? `<button class="icon-button" data-access-member="${member.id}" title="Copier un nouveau lien">${icon("copy")}</button>` : ""}${state.app.membership.role === "admin" && member.id !== state.app.user.id ? `<button class="icon-button danger" data-delete-member="${member.id}" title="Supprimer">${icon("trash")}</button>` : ""}</div></div>`;
}

function inviteRow(invite) {
  const link = `${location.origin}/?invite=${invite.token}`;
  return `<article class="invite ${invite.status}"><div><strong>${escapeText(invite.status)}</strong><span>Expire le ${new Date(invite.expiresAt).toLocaleDateString("fr-FR")}</span></div><button class="ghost" data-copy="${escapeAttr(link)}">${icon("copy")} Copier</button>${invite.status === "active" ? `<button class="icon-button danger" data-revoke="${invite.id}" title="Desactiver">${icon("trash")}</button>` : ""}</article>`;
}

function shoppingPageView() {
  const app = state.app;
  const checked = app.items.filter((item) => item.checked).length;
  const responsible = app.members.find((member) => member.id === app.list.responsibleUserId)?.name || "A definir";
  const isResponsible = app.list.responsibleUserId === app.user.id;
  const remainingItems = app.items.filter((item) => !item.checked);
  const completedItems = app.items.filter((item) => item.checked);
  const grouped = categories.map((category) => [category, remainingItems.filter((item) => item.category === category)]).filter(([, items]) => items.length);
  return `<main class="shopping-page">
    <header class="shopping-header"><div><p class="eyebrow">Mode magasin</p><h1>${escapeText(app.list.title)}</h1><span class="muted">${dateLabel(app.list.shoppingDate)} - Responsable : ${escapeText(responsible)}</span></div><div class="button-row"><button class="ghost" id="shoppingHome">Accueil</button><button class="secondary" id="shoppingPrint">${icon("print")} Imprimer</button><button class="primary" id="shoppingFinish" ${!isResponsible ? "disabled" : ""}>${icon("archive")} J'ai fini</button></div></header>
    <section class="shopping-progress"><strong>${remainingItems.length}</strong><span>produit${remainingItems.length > 1 ? "s" : ""} restant${remainingItems.length > 1 ? "s" : ""} - ${checked}/${app.items.length} valides</span></section>
    <section class="shopping-groups page-groups shopping-remaining">${grouped.map(([category, items]) => `<section><h3>${category}</h3>${items.map((item) => shoppingProductRow(item, isResponsible)).join("")}</section>`).join("") || `<div class="empty">Tous les produits de la liste sont valides.</div>`}</section>
    ${completedItems.length ? `<section class="shopping-completed page-groups"><div class="completed-heading"><h2>Deja pris</h2><span>${completedItems.length} produit${completedItems.length > 1 ? "s" : ""}</span></div>${completedItems.map((item) => shoppingProductRow(item, isResponsible)).join("")}</section>` : ""}
    <button class="shopping-scan-fab" id="shoppingScan" title="Scanner un produit" ${!isResponsible ? "disabled" : ""}>${icon("scan")}<span>Scanner</span></button>
    <div id="scannerModal" class="modal" hidden></div><div id="confirmModal" class="modal" hidden></div>
  </main>`;
}

function shoppingProductRow(item, canCheck) {
  return `<article class="store-item ${item.checked ? "checked" : ""}"><button class="check" ${canCheck ? `data-shopping-toggle="${item.id}"` : "disabled"} aria-label="Valider">${item.checked ? icon("check") : ""}</button>${item.imageUrl ? `<img src="${escapeAttr(item.imageUrl)}" alt="">` : `<div class="product-placeholder">${escapeText(item.name.slice(0, 1).toUpperCase())}</div>`}<div><strong>${escapeText(item.name)}</strong><span>${escapeText([item.quantity, item.unit, item.note].filter(Boolean).join(" - "))}</span></div></article>`;
}

function pdfViewerView() {
  const documentLink = `${location.origin}/api/list/pdf/${encodeURIComponent(state.pdf)}`;
  return `<main class="pdf-viewer"><header><div>${logoMark("small")}<div><strong>Liste de courses</strong><span>Version PDF</span></div></div><div class="button-row"><button class="ghost" id="pdfHome">Retour a l'accueil</button><a class="primary" href="${escapeAttr(documentLink)}" target="_blank" rel="noopener">${icon("print")} Ouvrir seul</a></div></header><iframe src="${escapeAttr(documentLink)}" title="PDF de la liste de courses"></iframe></main>`;
}

function render() {
  const root = $("#app");
  if (state.pdf) {
    root.innerHTML = pdfViewerView();
    $("#pdfHome").addEventListener("click", () => {
      state.pdf = null;
      history.replaceState(null, "", "/");
      render();
    });
    return;
  }
  if (!state.app?.user) {
    root.innerHTML = authView();
    bindAuth();
    return;
  }
  if (state.view === "shopping") {
    root.innerHTML = shoppingPageView();
    bindShoppingPage();
    return;
  }
  root.innerHTML = appView();
  bindApp();
}

function bindAuth() {
  document.querySelectorAll("[data-auth]").forEach((button) => button.addEventListener("click", () => {
    state.authMode = button.dataset.auth;
    render();
  }));
  $("#authForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = formBody(event.currentTarget);
    if (state.authMode === "register" && state.invite) body.inviteToken = state.invite;
    try {
      state.app = await api(state.authMode === "register" ? "/api/register" : "/api/login", { method: "POST", body });
      if (state.invite && state.authMode === "login") {
        await api(`/api/invitations/${state.invite}/accept`, { method: "POST" });
        history.replaceState(null, "", "/");
        state.invite = null;
        await refresh();
      } else {
        render();
      }
    } catch (error) {
      toast(error.message, "error");
    }
  });
}

function bindApp() {
  $("#logout").addEventListener("click", logout);
  $("#itemForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = enrichProductBody(formBody(event.currentTarget));
    const duplicate = findListDuplicate(body.name);
    if (duplicate) {
      confirmAddDuplicate(body, duplicate);
      return;
    }
    await addListItem(body);
  });
  $("#planningForm").addEventListener("submit", async (event) => submitForm(event, "/api/list", "PATCH", "Planning enregistre."));
  $("#familySettingsForm").addEventListener("submit", async (event) => submitForm(event, "/api/family", "PATCH", "Parametres enregistres."));
  $("#recurringForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = formBody(event.currentTarget);
    body.category = inferCategory(body.name);
    try {
      state.app = await api("/api/recurring", { method: "POST", body });
      render();
    } catch (error) {
      toast(error.message, "error");
    }
  });
  $("#printList").addEventListener("click", printList);
  $("#openPdfQr").addEventListener("click", openPdfQr);
  $("#clearList")?.addEventListener("click", confirmClearList);
  $("#openScanner").addEventListener("click", () => openScanner("item"));
  $("#scanRecurring").addEventListener("click", () => openScanner("recurring"));
  $("#startShopping")?.addEventListener("click", confirmStartShopping);
  $("#openShoppingPage")?.addEventListener("click", () => { state.view = "shopping"; render(); });
  $("#openShoppingPageFromBanner")?.addEventListener("click", () => { state.view = "shopping"; render(); });
  $("#showAllItems")?.addEventListener("click", openFullList);
  $("#showAllRecurring")?.addEventListener("click", openRecurringList);
  $("#createInvite").addEventListener("click", createInvite);
  $("#guestMemberForm")?.addEventListener("submit", createGuestMember);
  document.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", () => confirmDeleteItem(button.dataset.delete)));
  document.querySelectorAll("[data-delete-rec]").forEach((button) => button.addEventListener("click", () => confirmDeleteRecurring(button.dataset.deleteRec)));
  document.querySelectorAll("[data-delete-member]").forEach((button) => button.addEventListener("click", () => confirmDeleteMember(button.dataset.deleteMember)));
  document.querySelectorAll("[data-access-member]").forEach((button) => button.addEventListener("click", () => regenerateGuestAccess(button.dataset.accessMember)));
  document.querySelectorAll("[data-revoke]").forEach((button) => button.addEventListener("click", mutate(`/api/invitations/${button.dataset.revoke}`, "DELETE", "Invitation desactivee.")));
  document.querySelectorAll("[data-duplicate]").forEach((button) => button.addEventListener("click", mutate(`/api/trips/${button.dataset.duplicate}/duplicate`, "POST", "Ancienne liste recopiee.")));
  document.querySelectorAll("[data-copy]").forEach((button) => button.addEventListener("click", async () => {
    await navigator.clipboard?.writeText(button.dataset.copy).catch(() => {});
    toast("Lien copie.");
  }));
  document.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => editItem(button.dataset.edit)));
}

function bindShoppingPage() {
  $("#shoppingHome").addEventListener("click", () => { state.view = "app"; render(); });
  $("#shoppingPrint").addEventListener("click", printList);
  $("#shoppingScan").addEventListener("click", () => openScanner("item"));
  $("#shoppingFinish").addEventListener("click", confirmFinishShopping);
  document.querySelectorAll("[data-shopping-toggle]").forEach((button) => button.addEventListener("click", async () => {
    const item = state.app.items.find((entry) => entry.id === button.dataset.shoppingToggle);
    if (!item) return;
    try {
      state.app = await api(`/api/items/${item.id}`, { method: "PATCH", body: { checked: !item.checked } });
      render();
    } catch (error) {
      toast(error.message, "error");
    }
  }));
}

async function submitForm(event, path, method, message) {
  event.preventDefault();
  try {
    state.app = await api(path, { method, body: formBody(event.currentTarget) });
    toast(message);
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

function mutate(path, method, message) {
  return async () => {
    try {
      state.app = await api(path, { method });
      toast(message);
      render();
    } catch (error) {
      toast(error.message, "error");
    }
  };
}

async function logout() {
  await api("/api/logout", { method: "POST" });
  state.app = { user: null };
  render();
}

function confirmModal(title, html, actions) {
  const modal = $("#confirmModal");
  modal.innerHTML = `<div class="modal-card confirm-card"><div class="panel-head"><div><h2>${escapeText(title)}</h2></div><button class="icon-button" data-confirm-action="close">x</button></div><p>${html}</p><div class="button-row">${actions.map((action) => `<button class="${action.className || "secondary"}" data-confirm-action="${action.id}" type="button">${action.label}</button>`).join("")}</div></div>`;
  modal.hidden = false;
  modal.addEventListener("click", async function onClick(event) {
    const action = event.target.closest("[data-confirm-action]")?.dataset.confirmAction;
    if (!action) return;
    const selected = actions.find((entry) => entry.id === action);
    if (selected?.run) await selected.run();
    modal.hidden = true;
    modal.removeEventListener("click", onClick);
  });
}

function confirmStartShopping() {
  confirmModal("Passer en magasin", "La liste sera verrouillee. Le responsable pourra cocher, decocher et scanner les produits.", [
    { id: "close", label: "Annuler", className: "ghost" },
    { id: "start", label: "Oui, je suis en magasin", className: "primary", run: async () => {
      try {
        state.app = await api("/api/list/start-shopping", { method: "POST" });
        state.view = "shopping";
        render();
      } catch (error) {
        toast(error.message, "error");
      }
    }}
  ]);
}

function confirmFinishShopping() {
  const missing = state.app.items.filter((item) => !item.checked);
  const scannedCount = state.app.items.filter((item) => item.scannedDuringShopping).length;
  const details = missing.length ? `Produits non coches : <strong>${missing.map((item) => escapeText(item.name)).join(", ")}</strong>` : "Tous les produits sont coches.";
  confirmModal("Finir les courses", `${details}<br>Es-tu sur de vouloir finir les courses ?`, [
    { id: "close", label: "Continuer les courses", className: "ghost" },
    { id: "finish", label: "Oui, finir les courses", className: "primary", run: async () => {
      try {
        state.app = await api("/api/list/finish-shopping", { method: "POST" });
        state.view = "app";
        toast(scannedCount ? "Courses terminees. Les produits scannes ont ete ajoutes aux habituels sans doublon." : "Courses terminees.");
        render();
      } catch (error) {
        toast(error.message, "error");
      }
    }}
  ]);
}

function confirmDeleteItem(itemId) {
  const item = state.app.items.find((entry) => entry.id === itemId);
  if (!item) return;
  confirmModal("Supprimer le produit", `Es-tu sur de vouloir supprimer <strong>${escapeText(item.name)}</strong> ?`, [
    { id: "close", label: "Annuler", className: "ghost" },
    { id: "delete", label: "Oui, supprimer", className: "primary danger-action", run: mutate(`/api/items/${itemId}`, "DELETE", "Produit supprime.") }
  ]);
}

function confirmClearList() {
  const count = state.app.items.length;
  confirmModal("Vider la liste", `Cette action va supprimer <strong>${count}</strong> produit${count > 1 ? "s" : ""}.`, [
    { id: "close", label: "Annuler", className: "ghost" },
    { id: "continue", label: "Continuer", className: "primary danger-action", run: () => confirmModal("Derniere confirmation", "Es-tu vraiment sur de vouloir supprimer toute la liste ?", [
      { id: "close", label: "Annuler", className: "ghost" },
      { id: "delete", label: "Oui, tout supprimer", className: "primary danger-action", run: mutate("/api/items", "DELETE", "Liste videe.") }
    ])}
  ]);
}

function confirmDeleteRecurring(itemId) {
  const item = state.app.recurringItems.find((entry) => entry.id === itemId);
  if (!item) return;
  confirmModal("Supprimer l'habituel", `Supprimer <strong>${escapeText(item.name)}</strong> des produits habituels ?`, [
    { id: "close", label: "Annuler", className: "ghost" },
    { id: "delete", label: "Supprimer", className: "primary danger-action", run: mutate(`/api/recurring/${itemId}`, "DELETE", "Produit habituel supprime.") }
  ]);
}

function confirmDeleteMember(memberId) {
  const member = state.app.members.find((entry) => entry.id === memberId);
  if (!member) return;
  confirmModal("Supprimer le membre", `Le compte de <strong>${escapeText(member.name)}</strong> sera supprime.`, [
    { id: "close", label: "Annuler", className: "ghost" },
    { id: "delete", label: "Supprimer le compte", className: "primary danger-action", run: mutate(`/api/members/${memberId}`, "DELETE", "Membre supprime.") }
  ]);
}

function findListDuplicate(name) {
  const text = String(name || "").trim();
  if (!text) return null;
  return state.app.items.find((item) => !item.checked && sameProductName(item.name, text)) || null;
}

function confirmAddDuplicate(body, duplicate) {
  confirmModal(
    "Produit deja present",
    `<strong>${escapeText(duplicate.name)}</strong> est deja dans la liste. Veux-tu quand meme ajouter <strong>${escapeText(body.name)}</strong> ?`,
    [
      { id: "close", label: "Annuler", className: "ghost" },
      {
        id: "add",
        label: "Ajouter quand meme",
        className: "primary",
        run: () => addListItem(body)
      }
    ]
  );
}

async function addListItem(body) {
  try {
    state.app = await api("/api/items", { method: "POST", body });
    toast("Produit ajoute.");
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

function editItem(itemId, returnToFullList = false) {
  const item = state.app.items.find((entry) => entry.id === itemId);
  if (!item) return;
  const modal = $("#editModal");
  modal.innerHTML = `<div class="modal-card edit-card"><div class="panel-head"><div><h2>Modifier le produit</h2><p>Change uniquement ce dont tu as besoin.</p></div><button class="icon-button" id="closeEditItem">x</button></div><form id="editItemForm" class="edit-item-form"><label>Nom<input name="name" value="${escapeAttr(item.name)}" required></label><div class="edit-item-row"><label>Quantite<input name="quantity" value="${escapeAttr(item.quantity || "1")}"></label><label>Unite<select name="unit">${units.map((unit) => `<option value="${escapeAttr(unit)}" ${unit === item.unit ? "selected" : ""}>${unit || "Sans unite"}</option>`).join("")}</select></label></div><label>Note<input name="note" value="${escapeAttr(item.note || "")}" placeholder="Note facultative"></label><div class="button-row"><button class="ghost" id="cancelEditItem" type="button">Annuler</button><button class="primary" type="submit">${icon("check")} Enregistrer</button></div></form></div>`;
  modal.hidden = false;
  const close = () => {
    modal.hidden = true;
    if (returnToFullList) openFullList();
  };
  $("#closeEditItem").addEventListener("click", close);
  $("#cancelEditItem").addEventListener("click", close);
  $("#editItemForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      state.app = await api(`/api/items/${item.id}`, { method: "PATCH", body: formBody(event.currentTarget) });
      modal.hidden = true;
      toast("Produit modifie.");
      render();
      if (returnToFullList) openFullList();
    } catch (error) {
      toast(error.message, "error");
    }
  });
}

async function createInvite() {
  try {
    const data = await api("/api/invitations", { method: "POST" });
    state.app = data.app;
    await navigator.clipboard?.writeText(`${location.origin}/?invite=${data.invite.token}`).catch(() => {});
    toast("Lien d'invitation cree et copie si possible.");
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function createGuestMember(event) {
  event.preventDefault();
  try {
    const data = await api("/api/members/guest", { method: "POST", body: formBody(event.currentTarget) });
    state.app = data.app;
    await navigator.clipboard?.writeText(data.accessLink).catch(() => {});
    render();
    showAccessLink(data.accessLink, data.guest?.name || "Membre");
    toast("Acces cree et lien copie si possible.");
  } catch (error) {
    toast(error.message, "error");
  }
}

async function regenerateGuestAccess(memberId) {
  try {
    const memberName = state.app.members.find((member) => member.id === memberId)?.name || "Membre";
    const data = await api(`/api/members/${memberId}/access`, { method: "POST" });
    state.app = data.app;
    await navigator.clipboard?.writeText(data.accessLink).catch(() => {});
    render();
    showAccessLink(data.accessLink, memberName);
    toast("Nouveau lien d'acces copie si possible.");
  } catch (error) {
    toast(error.message, "error");
  }
}

function fullListView() {
  return `<div class="modal-card list-card"><div class="panel-head"><div><h2>Liste complete</h2><p id="fullListCount">${state.app.items.length} produit(s)</p></div><button class="icon-button" id="closeFullList">x</button></div><input class="list-search full-list-search" id="fullListSearch" placeholder="Rechercher dans la liste..." value="${escapeAttr(state.listQuery)}" autocomplete="off"><div class="groups all-list" id="fullListGroups">${fullListGroupsView(state.listQuery)}</div></div>`;
}

function fullListGroupsView(queryValue = "") {
  const query = cleanProductText(queryValue);
  const items = query ? state.app.items.filter((item) => cleanProductText([item.name, item.note, item.category].join(" ")).includes(query)) : state.app.items;
  const grouped = categories.map((category) => [category, items.filter((item) => item.category === category)]).filter(([, groupItems]) => groupItems.length);
  return grouped.map(([category, groupItems]) => `<div class="group"><h3>${category}</h3>${groupItems.map(itemRow).join("")}</div>`).join("") || `<div class="empty">Aucun produit trouve.</div>`;
}

function bindFullListActions(modal) {
  modal.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => {
    modal.hidden = true;
    editItem(button.dataset.edit, true);
  }));
  modal.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", () => {
    modal.hidden = true;
    confirmDeleteItem(button.dataset.delete);
  }));
}

function openFullList() {
  const modal = $("#listModal");
  modal.innerHTML = fullListView();
  modal.hidden = false;
  $("#closeFullList").addEventListener("click", () => {
    modal.hidden = true;
  });
  bindFullListActions(modal);
  $("#fullListSearch").addEventListener("input", (event) => {
    state.listQuery = event.currentTarget.value;
    const query = cleanProductText(state.listQuery);
    const matches = query ? state.app.items.filter((item) => cleanProductText([item.name, item.note, item.category].join(" ")).includes(query)).length : state.app.items.length;
    $("#fullListCount").textContent = `${matches} produit(s)${query ? " trouves" : ""}`;
    $("#fullListGroups").innerHTML = fullListGroupsView(state.listQuery);
    bindFullListActions(modal);
  });
}

function showAccessLink(link, name) {
  const modal = $("#qrModal");

  modal.innerHTML = `<div class="modal-card qr-card"><div class="panel-head"><div><h2>Acces de ${escapeText(name)}</h2><p>Envoie ce lien uniquement à son destinataire.</p></div><button class="icon-button" id="closeAccessQr">x</button></div><a class="qr-link" href="${escapeAttr(link)}" target="_blank" rel="noopener">${escapeText(link)}</a><div class="button-row"><button class="secondary" id="copyAccessLink" type="button">${icon("copy")} Copier le lien</button></div></div>`;
  modal.hidden = false;
  $("#closeAccessQr").addEventListener("click", () => { modal.hidden = true; });
  $("#copyAccessLink").addEventListener("click", async () => {
    await navigator.clipboard?.writeText(link).catch(() => {});
    toast("Lien d'acces copie.");
  });
}

function openRecurringList() {
  const modal = $("#recurringModal");
  modal.innerHTML = `<div class="modal-card recurring-card"><div class="panel-head"><div><h2>Produits habituels</h2><p>${state.app.recurringItems.length} produit(s)</p></div><button class="icon-button" id="closeRecurringList">x</button></div><div class="mini-list all-recurring">${state.app.recurringItems.map(recurringMiniRow).join("") || `<div class="empty">Aucun produit habituel.</div>`}</div></div>`;
  modal.hidden = false;
  $("#closeRecurringList").addEventListener("click", () => { modal.hidden = true; });
  modal.querySelectorAll("[data-delete-rec]").forEach((button) => button.addEventListener("click", () => {
    modal.hidden = true;
    confirmDeleteRecurring(button.dataset.deleteRec);
  }));
}

function pdfListLink() {
  return `${location.origin}/?pdf=${encodeURIComponent(state.app.list.shareToken)}`;
}

function openPdfQr() {
  const modal = $("#qrModal");
  const link = pdfListLink();

  modal.innerHTML = `<div class="modal-card qr-card"><div class="panel-head"><div><h2>PDF de la liste</h2><p>Ouvre le PDF ou copie son lien.</p></div><button class="icon-button" id="closePdfQr">x</button></div><a class="qr-link" href="${escapeAttr(link)}" target="_blank" rel="noopener">${escapeText(link)}</a><div class="button-row"><a class="primary" href="${escapeAttr(link)}">${icon("print")} Ouvrir le PDF</a><button class="secondary" id="copyPdfLink" type="button">${icon("copy")} Copier le lien</button></div></div>`;
  modal.hidden = false;
  $("#closePdfQr").addEventListener("click", () => { modal.hidden = true; });
  $("#copyPdfLink").addEventListener("click", async () => {
    await navigator.clipboard?.writeText(link).catch(() => {});
    toast("Lien PDF copie.");
  });
}

function printList() {
  const grouped = categories.map((category) => [category, state.app.items.filter((item) => item.category === category)]).filter(([, items]) => items.length);
  const win = window.open("", "_blank", "width=820,height=1000");
  if (!win) return toast("Impossible d'ouvrir l'impression.", "error");
  win.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Liste de courses</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#17201b}h1{margin:0 0 8px}.meta{color:#66706a;margin-bottom:24px}.group{break-inside:avoid;margin-top:20px}h2{border-bottom:1px solid #ddd;padding-bottom:8px}.row{display:flex;gap:10px;padding:8px 0}.box{width:18px;height:18px;border:1px solid #222;display:inline-flex;align-items:center;justify-content:center}.done{text-decoration:line-through;color:#777}</style></head><body><h1>${escapeText(state.app.list.title)}</h1><div class="meta">${escapeText(state.app.family.name)} - ${dateLabel(state.app.list.shoppingDate)}</div>${grouped.map(([category, items]) => `<div class="group"><h2>${category}</h2>${items.map((item) => `<div class="row"><span class="box">${item.checked ? "X" : ""}</span><strong class="${item.checked ? "done" : ""}">${escapeText(item.name)}${item.note ? ` <span class="meta">- ${escapeText(item.note)}</span>` : ""}</strong></div>`).join("")}</div>`).join("")}</body></html>`);
  win.document.close();
  win.print();
}

async function openScanner(target = "item") {
  state.scanner.target = target;
  const modal = $("#scannerModal");
  modal.hidden = false;
  modal.innerHTML = scannerView();
  $("#closeScanner").addEventListener("click", closeScanner);
  $("#switchCamera").addEventListener("click", switchScannerCamera);
  $("#barcodeForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    await lookupBarcode(new FormData(event.currentTarget).get("barcode"));
  });
  modal.addEventListener("click", async (event) => {
    const action = event.target.closest("[data-scan-action]")?.dataset.scanAction;
    if (action === "add") await addScannedProduct();
    if (action === "manual-add") await addUnknownScannedProduct();
    if (action === "validate-candidate") await validateSuggestedScan();
    if (action === "close") closeScanner();
    if (action === "rescan") {
      state.scanner.pending = null;
      hideScanFeedback();
      $("#scanResult").textContent = "Tu peux scanner un autre code.";
      startScannerLoop();
    }
  });
  if (!window.isSecureContext) {
    $("#scanResult").textContent = "La camera est bloquee car cette page n'est pas en HTTPS. Utilise Netlify ou saisis le code a la main.";
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    $("#scanResult").textContent = "Camera indisponible sur ce navigateur. Tu peux saisir le code manuellement.";
    return;
  }
  await startScannerLoop();
}

function scannerView() {
  const isShoppingScan = state.scanner.target === "item" && state.app?.list?.mode === "shopping";
  return `<div class="modal-card scanner-card"><div class="panel-head"><div><h2>${isShoppingScan ? "Valider un produit" : state.scanner.target === "recurring" ? "Scanner un habituel" : "Scanner un produit"}</h2><p>${isShoppingScan ? "Scanne un article du panier pour le cocher ou l'ajouter." : "Place le code-barres dans le cadre, ou saisis-le a la main."}</p></div><div class="button-row"><button class="icon-button" id="switchCamera" title="Inverser la camera">${icon("cameraSwitch")}</button><button class="icon-button" id="closeScanner">x</button></div></div><div id="barcodeScanner" class="barcode-scanner"><div class="scan-frame"></div></div><form id="barcodeForm" class="item-form compact-form"><input name="barcode" placeholder="Code-barres manuel"><button class="primary">Rechercher</button></form><div id="scanDebug" class="scan-debug">Initialisation du scanner...</div><div id="scanResult" class="scan-result">Camera en cours de preparation...</div><div id="scanFeedback" class="scan-feedback-overlay" hidden></div></div>`;
}

function showScanFeedback(content, tone = "recognized") {
  const feedback = $("#scanFeedback");
  const marker = tone === "success" ? icon("check") : tone === "error" ? "?" : tone === "warning" ? "!" : icon("scan");
  feedback.className = `scan-feedback-overlay ${tone}`;
  feedback.innerHTML = `<div class="scan-feedback-panel"><div class="scan-feedback-marker">${marker}</div>${content}</div>`;
  feedback.hidden = false;
}

function hideScanFeedback() {
  const feedback = $("#scanFeedback");
  if (!feedback) return;
  feedback.hidden = true;
  feedback.innerHTML = "";
}

async function switchScannerCamera() {
  const previousMode = state.scanner.facingMode;
  state.scanner.facingMode = state.scanner.facingMode === "environment" ? "user" : "environment";
  $("#scanDebug").textContent = state.scanner.facingMode === "environment" ? "Passage a la camera arriere..." : "Passage a la camera avant...";
  stopScannerEngine();
  try {
    await startScannerLoop();
    $("#scanResult").textContent = state.scanner.facingMode === "environment" ? "Camera arriere active." : "Camera avant active.";
  } catch {
    state.scanner.facingMode = previousMode;
    $("#scanDebug").textContent = "L'autre camera n'est pas disponible sur cet appareil.";
    await startScannerLoop();
  }
}

async function startScannerLoop() {
  stopScannerEngine();
  try {
    $("#scanResult").textContent = "Scanner actif. Aligne le code-barres dans le cadre.";
    if (state.scanner.engine === "native") {
      await startNativeScanner($("#barcodeScanner"));
      return;
    }
    await startQuaggaScanner($("#barcodeScanner"));
  } catch {
    if (state.scanner.engine === "native" && window.Quagga) {
      state.scanner.engine = "quagga";
      $("#scanDebug").textContent = "Lecteur natif indisponible, passage automatique au lecteur compatible...";
      await startQuaggaScanner($("#barcodeScanner"));
      return;
    }
    $("#scanResult").textContent = "Impossible de demarrer le scanner. Tu peux saisir le code manuellement.";
  }
}

async function startNativeScanner(target) {
  const supported = await window.BarcodeDetector.getSupportedFormats?.() || [];
  const formats = ["ean_13", "ean_8", "upc_a", "upc_e"].filter((format) => supported.includes(format));
  state.scanner.nativeDetector = new window.BarcodeDetector(formats.length ? { formats } : undefined);
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: state.scanner.facingMode,
      width: { ideal: 1280 },
      height: { ideal: 720 }
    },
    audio: false
  });
  const video = document.createElement("video");
  video.autoplay = true;
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  target.prepend(video);
  state.scanner.nativeStream = stream;
  state.scanner.nativeFailures = 0;
  await video.play();
  state.scanner.nativeTimer = window.setInterval(async () => {
    if (!state.scanner.nativeDetector || video.readyState < 2) return;
    try {
      const codes = await state.scanner.nativeDetector.detect(video);
      const value = String(codes[0]?.rawValue || "").replace(/\D/g, "");
      if (!value || ![8, 12, 13, 14].includes(value.length) || !isValidGtin(value)) return;
      $("#scanDebug").textContent = `Code detecte : ${value}`;
      stopScannerEngine();
      await lookupBarcode(value);
    } catch {
      state.scanner.nativeFailures += 1;
      if (state.scanner.nativeFailures < 5) return;
      stopNativeScanner();
      state.scanner.engine = "quagga";
      $("#scanDebug").textContent = "Passage automatique au lecteur compatible...";
      await startQuaggaScanner(target);
    }
  }, 260);
}

function startQuaggaScanner(target) {
  return new Promise((resolve, reject) => {
    let locked = false;
    let lastCode = "";
    let sameCodeCount = 0;
    const onDetected = async (result) => {
      if (locked) return;
      const value = String(result?.codeResult?.code || "").replace(/\D/g, "");
      if (!value || ![8, 12, 13, 14].includes(value.length) || !isValidGtin(value)) return;
      if (value === lastCode) sameCodeCount += 1;
      else {
        lastCode = value;
        sameCodeCount = 1;
      }
      $("#scanDebug").textContent = sameCodeCount < 2 ? `Lecture possible : ${value}` : `Code detecte : ${value}`;
      if (sameCodeCount < 2) return;
      locked = true;
      stopQuaggaScanner();
      await lookupBarcode(value);
    };
    const onProcessed = () => {};
    window.Quagga.init({
      inputStream: { type: "LiveStream", target, area: { top: "18%", right: "4%", left: "4%", bottom: "18%" }, constraints: { facingMode: state.scanner.facingMode, width: { min: 640, ideal: 1280 }, height: { min: 360, ideal: 720 } } },
      locate: true,
      locator: { patchSize: "large", halfSample: true },
      numOfWorkers: navigator.hardwareConcurrency ? Math.min(4, navigator.hardwareConcurrency) : 2,
      frequency: 10,
      decoder: { readers: ["ean_reader", "ean_8_reader", "upc_reader", "upc_e_reader"] }
    }, (error) => {
      if (error) return reject(error);
      state.scanner.quaggaHandler = onDetected;
      state.scanner.quaggaProcessedHandler = onProcessed;
      window.Quagga.onDetected(onDetected);
      window.Quagga.onProcessed(onProcessed);
      window.Quagga.start();
      resolve();
    });
  });
}

function stopQuaggaScanner() {
  if (!window.Quagga) return;
  if (state.scanner.quaggaHandler) window.Quagga.offDetected?.(state.scanner.quaggaHandler);
  if (state.scanner.quaggaProcessedHandler) window.Quagga.offProcessed?.(state.scanner.quaggaProcessedHandler);
  state.scanner.quaggaHandler = null;
  state.scanner.quaggaProcessedHandler = null;
  try { window.Quagga.stop(); } catch {}
}

function stopNativeScanner() {
  if (state.scanner.nativeTimer) window.clearInterval(state.scanner.nativeTimer);
  state.scanner.nativeTimer = null;
  state.scanner.nativeDetector = null;
  for (const track of state.scanner.nativeStream?.getTracks?.() || []) track.stop();
  state.scanner.nativeStream = null;
}

function stopScannerEngine() {
  stopNativeScanner();
  stopQuaggaScanner();
}

function closeScanner() {
  stopScannerEngine();
  const refreshOnClose = state.scanner.refreshOnClose;
  state.scanner = {
    pending: null,
    target: "item",
    facingMode: state.scanner.facingMode,
    engine: state.scanner.engine,
    nativeDetector: null,
    nativeStream: null,
    nativeTimer: null,
    nativeFailures: 0,
    refreshOnClose: false,
    quaggaHandler: null,
    quaggaProcessedHandler: null
  };
  $("#scannerModal").hidden = true;
  if (refreshOnClose) render();
}

async function lookupBarcode(barcode) {
  const rawCode = String(barcode || "").trim();
  const digits = rawCode.replace(/\D/g, "");
  const code = digits.length >= 8 ? digits : rawCode;
  if (!code) return;
  stopScannerEngine();
  const isShoppingScan = state.scanner.target === "item" && state.app.list.mode === "shopping";
  const source = state.scanner.target === "recurring" ? state.app.recurringItems : state.app.items;
  const existing = source.find((item) => String(item.barcode || "").replace(/\D/g, "") === code);
  if (isShoppingScan && existing) return validateScannedItem(existing, code);
  if (existing) {
    showScanFeedback(`<div class="scan-card"><strong>Produit deja present</strong><span>${escapeText(existing.name)} est deja dans ${state.scanner.target === "recurring" ? "les habituels" : "la liste"}.</span><div class="button-row"><button class="secondary" data-scan-action="rescan" type="button">Re-scanner</button><button class="ghost" data-scan-action="close" type="button">Annuler</button></div></div>`, "warning");
    return;
  }
  $("#scanResult").textContent = "Recherche du produit...";
  showScanFeedback(`<div class="scan-loading"><strong>Code scanne</strong><span>Recherche du produit en cours...</span></div>`, "recognized");
  try {
    const data = await fetchProductByBarcode(code);
    if (!data.product) throw new Error("Produit non trouve.");
    const product = data.product;
    const name = product.product_name || product.generic_name || `Produit ${code}`;
    const body = { name, quantity: product.quantity || "1", category: productCategory(product) || inferCategory(name), note: [product.brands, isShoppingScan ? "Ajoute pendant les courses" : ""].filter(Boolean).join(" - "), imageUrl: product.image_front_small_url || product.image_url || "", barcode: code };
    if (isShoppingScan) {
      const match = bestShoppingMatch(name, product);
      if (match?.confidence === "high") return validateScannedItem(match.item, code);
      if (match?.confidence === "maybe") {
        state.scanner.pending = { ...body, suggestedItemId: match.item.id };
        showScanFeedback(shoppingScanSuggestionView(code, name, match.item), "warning");
        return;
      }
      state.scanner.pending = body;
      showScanFeedback(shoppingScanUnknownView(code, name, true), "warning");
      return;
    }
    state.scanner.pending = body;
    showScanFeedback(scanProductCard(body, state.scanner.target === "recurring" ? "Ajouter aux habituels" : "Ajouter a la liste"), "recognized");
  } catch {
    state.scanner.pending = { barcode: code };
    if (isShoppingScan) {
      showScanFeedback(shoppingScanUnknownView(code, "", true), "error");
      return;
    }
    showScanFeedback(`<div class="scan-card"><strong>Produit non reconnu</strong><span>Ce code n'a pas ete trouve. Tu peux quand meme ajouter le produit.</span><input name="manualName" placeholder="Nom du produit"><div class="button-row"><button class="secondary" data-scan-action="manual-add" type="button">Ajouter avec ce nom</button><button class="ghost" data-scan-action="rescan" type="button">Re-scanner</button><button class="ghost" data-scan-action="close" type="button">Annuler</button></div></div>`, "error");
  }
}

function scanProductCard(body, label) {
  return `<div class="scan-card">${body.imageUrl ? `<img src="${escapeAttr(body.imageUrl)}" alt="">` : `<div class="product-placeholder">${escapeText(body.name.slice(0, 1).toUpperCase())}</div>`}<div><strong>Produit reconnu : ${escapeText(body.name)}</strong><span>${escapeText([body.quantity, body.note].filter(Boolean).join(" - "))}</span><small>Code ${escapeText(body.barcode)} - ${escapeText(body.category)}</small></div><div class="button-row"><button class="primary" data-scan-action="add" type="button">${icon("plus")} ${label}</button><button class="ghost" data-scan-action="rescan" type="button">Re-scanner</button><button class="ghost" data-scan-action="close" type="button">Annuler</button></div></div>`;
}

function shoppingScanUnknownView(code, name = "", canAdd = false) {
  const visual = name && state.scanner.pending?.imageUrl
    ? `<img src="${escapeAttr(state.scanner.pending.imageUrl)}" alt="">`
    : `<div class="product-placeholder">${name ? escapeText(name.slice(0, 1).toUpperCase()) : "?"}</div>`;
  return `<div class="scan-card">${visual}<div><strong>${name ? "Produit reconnu, mais absent de la liste" : "Produit non reconnu"}</strong><span>${name ? `${escapeText(name)} n'est pas dans la liste.` : `Le code ${escapeText(code)} n'est pas reconnu dans la liste.`}</span><small>Tu peux l'ajouter aux courses en cours. Il sera coche directement, puis memorise dans les produits habituels a la fin.</small></div>${name ? "" : `<input name="manualName" placeholder="Nom du produit">`}<div class="button-row">${canAdd ? `<button class="primary" data-scan-action="${name ? "add" : "manual-add"}" type="button">${icon("plus")} Ajouter en magasin</button>` : ""}<button class="secondary" data-scan-action="rescan" type="button">Re-scanner</button><button class="ghost" data-scan-action="close" type="button">Annuler</button></div></div>`;
}

function shoppingScanSuggestionView(code, scannedName, item) {
  return `<div class="scan-card"><strong>Produit ressemblant trouve</strong><span>${escapeText(scannedName)} ressemble a <strong>${escapeText(item.name)}</strong>.</span><small>Si c'est le bon produit, valide-le. Sinon tu peux l'ajouter comme nouveau produit.</small><div class="button-row"><button class="primary" data-scan-action="validate-candidate" type="button">${icon("check")} Valider ${escapeText(item.name)}</button><button class="secondary" data-scan-action="add" type="button">${icon("plus")} Ajouter en magasin</button><button class="ghost" data-scan-action="rescan" type="button">Re-scanner</button><button class="ghost" data-scan-action="close" type="button">Annuler</button></div></div>`;
}

function scanValidationSuccessView(item) {
  return `<div class="scan-card validation-card">${item.imageUrl ? `<img src="${escapeAttr(item.imageUrl)}" alt="">` : `<div class="product-placeholder">${escapeText(item.name.slice(0, 1).toUpperCase())}</div>`}<div><strong>${escapeText(item.name)} valide</strong><span>Le produit a ete deplace dans la section Deja pris.</span></div><div class="button-row"><button class="primary" data-scan-action="rescan" type="button">${icon("scan")} Scanner le suivant</button><button class="ghost" data-scan-action="close" type="button">Fermer</button></div></div>`;
}

async function addScannedProduct() {
  const body = state.scanner.pending;
  if (!body?.name) return;
  const isShoppingScan = state.scanner.target === "item" && state.app.list.mode === "shopping";
  const route = isShoppingScan ? "/api/items/scan-shopping" : state.scanner.target === "recurring" ? "/api/recurring" : "/api/items";
  try {
    state.app = await api(route, { method: "POST", body });
    if (isShoppingScan) {
      state.scanner.refreshOnClose = true;
      showScanFeedback(scanValidationSuccessView(body), "success");
    } else {
      toast(state.scanner.target === "recurring" ? "Produit habituel scanne ajoute." : "Produit scanne ajoute.");
      closeScanner();
      render();
    }
  } catch (error) {
    toast(error.message, "error");
  }
}

async function validateSuggestedScan() {
  const item = state.app.items.find((entry) => entry.id === state.scanner.pending?.suggestedItemId);
  if (!item) return;
  await validateScannedItem(item, state.scanner.pending?.barcode || "");
}

async function addUnknownScannedProduct() {
  const input = document.querySelector("#scanFeedback input[name='manualName']");
  const name = String(input?.value || "").trim();
  if (!name) {
    toast("Indique le nom du produit.", "error");
    input?.focus();
    return;
  }
  state.scanner.pending = { name, quantity: "1", category: inferCategory(name, "Maison"), note: "Ajoute manuellement apres scan", imageUrl: "", barcode: state.scanner.pending?.barcode || "" };
  await addScannedProduct();
}

async function validateScannedItem(item, code) {
  try {
    state.app = await api(`/api/items/${item.id}`, { method: "PATCH", body: { checked: true, barcode: item.barcode || code, scannedDuringShopping: true } });
    state.scanner.refreshOnClose = true;
    showScanFeedback(scanValidationSuccessView(item), "success");
  } catch (error) {
    toast(error.message, "error");
  }
}

async function fetchProductByBarcode(code) {
  const hosts = ["https://world.openfoodfacts.org", "https://world.openbeautyfacts.org", "https://world.openproductsfacts.org"];
  for (const host of hosts) {
    try {
      const response = await fetch(`${host}/api/v2/product/${encodeURIComponent(code)}.json`);
      const data = await response.json();
      if (data.product) return data;
    } catch {}
  }
  return {};
}

function productCategory(product) {
  const text = [product.categories, ...(product.categories_tags || []), product.compared_to_category].join(" ").toLowerCase();
  if (text.includes("beverage") || text.includes("boisson")) return "Boissons";
  if (text.includes("frozen") || text.includes("surgele")) return "Surgeles";
  if (text.includes("dairy") || text.includes("fresh") || text.includes("frais")) return "Frais";
  if (text.includes("hygiene") || text.includes("cosmetic")) return "Hygiene";
  if (text.includes("baby") || text.includes("bebe")) return "Bebe";
  if (text.includes("pet-food") || text.includes("animal")) return "Animal";
  return "Epicerie";
}

function cleanProductText(value) {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function productTokens(value) {
  const stopwords = new Set(["de", "du", "des", "le", "la", "les", "un", "une", "en", "a", "au", "aux", "et", "pack", "lot", "x", "bio", "sans", "avec", "bouteille", "bouteilles"]);
  return cleanProductText(value).split(" ").filter((token) => token.length >= 3 && !stopwords.has(token) && !/^\d+$/.test(token));
}

function bestShoppingMatch(scannedName, product = {}) {
  const candidates = state.app.items.filter((item) => !item.checked);
  const productText = cleanProductText([scannedName, product.brands, product.categories].filter(Boolean).join(" "));
  const scannedTokens = new Set(productTokens(productText));
  const scored = candidates.map((item) => {
    const itemText = cleanProductText(item.name);
    const itemTokens = productTokens(item.name);
    let score = 0;
    if (itemText && productText && (itemText === productText || productText.includes(itemText) || itemText.includes(productText))) score += 0.78;
    const hits = itemTokens.filter((token) => scannedTokens.has(token) || productText.includes(token));
    if (itemTokens.length) score += (hits.length / itemTokens.length) * 0.62;
    if (itemTokens.length <= 2 && hits.length === itemTokens.length && hits.length > 0) score += 0.22;
    return { item, score };
  }).sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || best.score < 0.48) return null;
  return { item: best.item, confidence: best.score >= 0.82 ? "high" : "maybe", score: best.score };
}

function sameProductName(a, b) {
  const clean = cleanProductText;
  const left = clean(a);
  const right = clean(b);
  return left && right && (left === right || left.includes(right) || right.includes(left));
}

function isValidGtin(code) {
  const digits = String(code || "").replace(/\D/g, "");
  if (![8, 12, 13, 14].includes(digits.length)) return false;
  let sum = 0;
  for (let i = digits.length - 2, weight = 3; i >= 0; i--, weight = weight === 3 ? 1 : 3) {
    sum += Number(digits[i]) * weight;
  }
  return (10 - (sum % 10)) % 10 === Number(digits.at(-1));
}

async function boot() {
  if (state.access) {
    state.app = await api(`/api/access/${encodeURIComponent(state.access)}`, { method: "POST" });
    state.access = null;
    history.replaceState(null, "", "/");
    render();
    return;
  }
  await refresh();
}

boot().catch((error) => {
  document.body.innerHTML = `<pre>${escapeText(error.message)}</pre>`;
});
