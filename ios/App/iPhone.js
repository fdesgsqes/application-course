(() => {
  const bridge = window.webkit?.messageHandlers?.courses;


  const style = document.createElement('style');
  style.textContent = `
    :root {
      color-scheme: light dark;
      --bg: #f2f2f7;
      --panel: #fff;
      --ink: #17241d;
      --muted: #56625b;
      --line: #e2e7e4;
      --primary: #176345;
      --primary-dark: #104c36;
      --shadow: 0 2px 6px rgb(22 46 33 / 6%);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #101511;
        --panel: #1c2520;
        --ink: #eef5f0;
        --muted: #b7c5bc;
        --line: #35433a;
        --primary: #23805c;
        --primary-dark: #9ae5c3;
        --shadow: none;
      }
    }
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
    input, select, textarea { font-size: 16px; }
    input:not([type="hidden"]), select, button, .button-row > a { min-height: 44px; }
    input, select, textarea, .primary, .secondary, .ghost, .icon-button { border-radius: 12px; }
    .auth-shell:not(.compact) {
      display: block;
      min-height: auto;
      max-width: 520px;
      margin: 0 auto;
      padding: 18px 16px 28px;
    }
    .brand-panel {
      display: block;
      min-height: 0;
      padding: 22px;
      border-radius: 24px;
      background: linear-gradient(135deg, #123f30, #1d694d);
    }
    .brand-panel h1 {
      font-size: clamp(29px, 8vw, 36px);
      letter-spacing: -.035em;
      line-height: 1.08;
      margin: 15px 0 8px;
    }
    .brand-panel p { margin: 0; font-size: 15px; line-height: 1.4; color: #e4f2e8; }
    .brand-panel .feature-strip { display: none; }
    .auth-panel { width: 100%; margin: 14px 0 0; padding: 18px; border-radius: 22px; }
    .tabs { border-radius: 14px; }
    .tabs button { border-radius: 10px; white-space: normal; }
    .app-shell { display: block; }
    .sidebar {
      position: static;
      display: flex;
      align-items: center;
      flex-direction: row;
      min-height: 66px;
      height: auto;
      margin: 0;
      padding: 10px 16px;
      gap: 8px;
      color: var(--ink);
      background: var(--panel);
      border-bottom: 1px solid var(--line);
    }
    .sidebar .brand-row { min-width: 0; }
    .sidebar .brand-row span { color: var(--muted); }
    .sidebar #logout {
      flex-shrink: 0;
      width: auto;
      margin: 0 0 0 auto;
      padding-inline: 10px;
      color: var(--primary-dark);
      background: var(--bg);
      border-color: var(--line);
      font-size: 13px;
    }
    .workspace { padding: 18px 14px 26px; }
    .topbar h1 { font-size: clamp(28px, 8vw, 36px); letter-spacing: -.035em; }
    .topbar { gap: 14px; margin-bottom: 16px; }
    .quick-stats div, .panel, .modal-card { border-radius: 20px; }
    .quick-stats { width: 100%; }
    .quick-stats div { padding: 12px 10px; }
    .panel-head .icon-button { min-width: 44px; min-height: 44px; }
    .layout, .main-column, .side-column { gap: 14px; }
    .item { border-radius: 14px; }
    .item .icon-button { width: 44px; }
    .modal { -webkit-overflow-scrolling: touch; }
    @media (max-width: 760px) {
      #itemForm {
        grid-template-columns: minmax(0, .7fr) minmax(0, 1fr) minmax(0, 1.15fr);
        gap: 8px;
      }
      #itemForm select {
        appearance: none;
        display: block;
        height: 44px;
        padding: 0 23px 0 10px;
        background-image: linear-gradient(45deg, transparent 50%, var(--muted) 50%),
                          linear-gradient(135deg, var(--muted) 50%, transparent 50%);
        background-position: calc(100% - 13px) 20px, calc(100% - 8px) 20px;
        background-size: 5px 5px;
        background-repeat: no-repeat;
        text-overflow: ellipsis;
      }
      .item { grid-template-columns: 24px 40px minmax(0, 1fr) 44px; gap: 5px 8px; }
      .item img, .item .product-placeholder { width: 40px; height: 40px; }
      .item .check { min-height: 24px; }
      .mini-form { grid-template-columns: minmax(0, 1fr) 58px 44px; }
      .access-form { grid-template-columns: minmax(0, 1fr) 44px; }
    }
    /* Design iPhone : cartes plus douces et hiérarchie plus lisible. */
    :root {
      --bg: #f4f6f2;
      --panel: #ffffff;
      --ink: #17251d;
      --muted: #65746b;
      --line: #e0e8e1;
      --primary: #176b4b;
      --primary-dark: #0e4d36;
      --accent: #d86555;
      --gold: #b98628;
      --blue: #39759a;
      --soft-primary: #eaf5ee;
      --soft-gold: #fbf3e3;
      --soft-blue: #edf4f8;
      --shadow: 0 12px 30px rgba(23, 55, 38, 0.08);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0f1512;
        --panel: #18221c;
        --ink: #f0f7f2;
        --muted: #b6c6bb;
        --line: #2c3b31;
        --primary: #55c99a;
        --primary-dark: #a2e9c8;
        --accent: #ff8b78;
        --gold: #e2b65e;
        --blue: #8bc4e2;
        --soft-primary: #1d3529;
        --soft-gold: #332b1d;
        --soft-blue: #1d2c35;
        --shadow: 0 12px 30px rgba(0, 0, 0, 0.25);
      }
    }
    body {
      background: radial-gradient(circle at 8% 0%, rgba(31, 122, 90, 0.08), transparent 32%), var(--bg);
    }
    button, input, select, textarea { transition: background-color .18s ease, border-color .18s ease, box-shadow .18s ease, transform .18s ease; }
    .sidebar {
      margin: 12px 12px 0;
      padding: 12px 14px;
      border: 1px solid var(--line);
      border-radius: 20px;
      box-shadow: var(--shadow);
    }
    .sidebar .brand-mark { border-radius: 14px; box-shadow: 0 5px 14px rgba(23, 55, 38, 0.14); }
    .sidebar #logout { border-radius: 999px; font-weight: 600; }
    .workspace { padding: 18px 16px calc(110px + env(safe-area-inset-bottom)); }
    .topbar { gap: 14px; }
    .topbar > div:first-child {
      position: relative;
      overflow: hidden;
      padding: 20px;
      border-radius: 24px;
      color: #fff;
      background: linear-gradient(135deg, #123d2d 0%, #1d6d4e 60%, #2b8b65 100%);
      box-shadow: 0 14px 30px rgba(18, 61, 45, 0.18);
    }
    .topbar > div:first-child::after {
      content: "";
      position: absolute;
      width: 150px;
      height: 150px;
      right: -60px;
      top: -70px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.09);
      pointer-events: none;
    }
    .topbar .eyebrow { position: relative; color: #c4ead7; font-size: 11px; font-weight: 700; letter-spacing: .12em; }
    .topbar h1 { position: relative; margin: 8px 0 6px; color: #fff; font-size: 30px; line-height: 1.08; }
    .topbar .muted { position: relative; color: #d9eee3; }
    .topbar .shopping-day-button { box-shadow: 0 7px 16px rgba(23, 107, 75, 0.18); }
    .quick-stats { gap: 8px; }
    .quick-stats div {
      padding: 13px 11px;
      border: 1px solid var(--line);
      border-radius: 17px;
      background: var(--panel);
      box-shadow: 0 5px 16px rgba(23, 55, 38, 0.05);
    }
    .quick-stats div:nth-child(1) { background: var(--soft-primary); }
    .quick-stats div:nth-child(2) { background: var(--soft-gold); }
    .quick-stats div:nth-child(3) { background: var(--soft-blue); }
    .quick-stats strong { color: var(--ink); font-size: 17px; }
    .quick-stats span { color: var(--muted); }
    .panel, .modal-card { border: 1px solid var(--line); border-radius: 24px; box-shadow: var(--shadow); }
    .panel { padding: 18px; }
    .panel h2 { font-size: 18px; letter-spacing: -.02em; }
    .panel-head .icon-button { border: 1px solid var(--line); background: var(--bg); color: var(--primary-dark); border-radius: 14px; }
    .item { border: 1px solid var(--line); border-radius: 17px; background: var(--panel); box-shadow: 0 4px 12px rgba(23, 55, 38, 0.04); }
    .item.checked { opacity: .62; }
    .item.urgent { border-left: 3px solid var(--accent); }
    input, select, textarea { border: 1px solid var(--line); border-radius: 14px; background: var(--panel); color: var(--ink); }
    input:focus, select:focus, textarea:focus { outline: 3px solid rgba(31, 122, 90, .16); border-color: var(--primary); }
    .primary { border: 0; background: linear-gradient(135deg, var(--primary-dark), var(--primary)); color: #fff; box-shadow: 0 7px 16px rgba(23, 107, 75, 0.18); }
    .primary:disabled { opacity: .45; box-shadow: none; }
    .secondary, .ghost { border-radius: 14px; }
    .tabs { background: var(--bg); border: 1px solid var(--line); }
    .tabs button.active { background: var(--primary); color: #fff; box-shadow: 0 4px 10px rgba(23, 107, 75, 0.18); }
    .auth-panel { border: 1px solid var(--line); box-shadow: var(--shadow); }
    .brand-panel { border-radius: 28px; background: linear-gradient(145deg, #123d2d, #1f7a5a); box-shadow: 0 16px 34px rgba(18, 61, 45, 0.18); }
    .modal { padding: 12px; }
    .modal-card { padding: 20px; }
    .shopping-header, .shopping-progress, .store-item { border: 1px solid var(--line); border-radius: 20px; }
    .shopping-header { background: var(--panel); box-shadow: var(--shadow); }
    .shopping-progress { background: linear-gradient(135deg, var(--primary-dark), var(--primary)); color: #fff; }
    .shopping-scan-fab { background: linear-gradient(135deg, var(--primary-dark), var(--primary)); color: #fff; box-shadow: 0 10px 24px rgba(23, 107, 75, 0.25); }
    .toast { border-radius: 14px; box-shadow: var(--shadow); }
    @media (max-width: 760px) {
      .sidebar { margin: 10px 10px 0; }
      .workspace { padding: 16px 12px calc(105px + env(safe-area-inset-bottom)); }
      .topbar > div:first-child { padding: 18px; }
      .topbar h1 { font-size: 28px; }
      .panel, .modal-card { padding: 16px; }
      .modal-card { padding: 18px; }
    }
  `;
  document.head.append(style);

  const root = document.querySelector('#app');
  if (!root) return;

  if (!bridge) { window.coursesIOS = {}; return; }
  const shareSelector = 'button[data-copy], #copyAccessLink, #copyPdfLink';

  let lastDashboard;

  function report() {
    if (!root.isConnected) {
      const error = document.body.querySelector('pre');
      bridge?.postMessage({
        event: 'error',
        message: error?.textContent?.trim().slice(0, 300) || 'Le serveur de courses n’a pas répondu.'
      });
      return;
    }
    if (!root.firstElementChild) return;
    for (const [selector, label] of [
      ['#itemForm [name="name"]', 'Produit'],
      ['#itemForm [name="quantity"]', 'Quantité'],
      ['#itemForm [name="unit"]', 'Unité'],
      ['#itemForm [name="priority"]', 'Priorité'],
      ['#itemForm [name="note"]', 'Note'],
      ['#barcodeForm [name="barcode"]', 'Code-barres manuel']
    ]) {
      const field = root.querySelector(selector);
      if (field && !field.hasAttribute('aria-label')) field.setAttribute('aria-label', label);
    }
    const unitPlaceholder = root.querySelector('#itemForm select[name="unit"] option');
    if (unitPlaceholder && unitPlaceholder.value === '' && unitPlaceholder.textContent !== 'Unité') {
      unitPlaceholder.value = '';
      unitPlaceholder.textContent = 'Unité';
    }
    const logout = root.querySelector('#logout');
    if (logout && logout.textContent === 'Deconnexion') logout.textContent = 'Déconnexion';

    root.querySelectorAll(shareSelector).forEach(button => {
      const label = button.lastChild;
      if (label?.nodeType === Node.TEXT_NODE && label.textContent !== ' Partager') {
        label.textContent = ' Partager';
      }
      button.setAttribute('aria-label', 'Partager le lien');
    });
    const dashboard = Boolean(root.querySelector('.app-shell, .shopping-page'));
    if (dashboard !== lastDashboard) {
      lastDashboard = dashboard;
      bridge?.postMessage({ event: 'ready', dashboard });
    }
  }

  new MutationObserver(report).observe(document.body, { childList: true });
  new MutationObserver(report).observe(root, { subtree: true, childList: true });
  report();

  const selectorBySection = {
    planning: '#planningForm',
    family: '#createInvite'
  };
  window.coursesIOS = {
    move(section) {
      if (root.querySelector('.modal:not([hidden])')) return;
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
      if (root.querySelector('.shopping-page') && typeof state !== 'undefined' && typeof render === 'function') {
        state.view = 'app';
        render();
      }
      if (section === 'list') {
        window.scrollTo({ top: 0, behavior });
      } else {
        const panel = root.querySelector(selectorBySection[section])?.closest('.panel');
        panel?.scrollIntoView({ behavior, block: 'start' });
      }
    },
    async refresh() {
      if (root.querySelector('.modal:not([hidden])') || typeof refresh !== 'function') return;
      try {
        await refresh();
      } catch {
        if (typeof toast === 'function') toast('Actualisation impossible. Réessaie dans un instant.', 'error');
      }
    }
  };

  document.addEventListener('click', event => {
    const share = event.target.closest(shareSelector);
    if (share) {
      const url = share.dataset.copy || share.closest('.qr-card')?.querySelector('.qr-link')?.href;
      if (!url) return;
      event.preventDefault();
      event.stopPropagation();
      bridge?.postMessage({ event: 'share', url });
      return;
    }
    if (!event.target.closest('#printList, #shoppingPrint') || typeof printList !== 'function') return;
    event.preventDefault();
    event.stopPropagation();

    const open = window.open;
    let html = '';
    window.open = () => ({
      document: { write: content => { html += content; }, close() {} },
      print: () => { if (html) bridge?.postMessage({ event: 'print', html }); }
    });
    try {
      printList();
    } finally {
      window.open = open;
    }
  }, true);
})();

(() => {
  const style = document.createElement('style');
  style.textContent = `
    .app-shell[data-page] { padding-bottom: 90px }
    [data-page=list] .side-column, [data-page=list] .main-column > :last-child,
    [data-page=family] .main-column, [data-page=family] .side-column > :nth-child(-n+2),
    [data-page=planning] .main-column > :first-child, [data-page=planning] .side-column > :nth-child(n+3),
    [data-page]:not([data-page=list]) .topbar, [data-page]:not([data-page=list]) #addProduct,
    [data-page]:not([data-page=family]) .sidebar, .main-column #itemForm, #openScanner,
    #showAllItems, .app-shell .item .check, .app-shell .item-meta { display:none }
    [data-page=planning] .side-column { order:-1 }
    .app-shell .topbar { gap:8px }
    .topbar .eyebrow {display:none}
    .app-shell .topbar h1 {font-size:32px}
    .app-shell .quick-stats {display:grid;grid-template-columns:repeat(3,1fr)}
    .app-shell .quick-stats div {border-radius:14px}
    .main-column > :first-child {background:none;border:none;padding:0;box-shadow:none}
    .main-column > :first-child .panel-head {flex-wrap:nowrap;margin-bottom:8px}
    .main-column > :first-child .button-row {width:auto;gap:4px}
    .app-shell .item {grid-template-columns:42px minmax(0,1fr) 44px 44px;gap:4px;min-height:68px;background:var(--panel)}
    .app-shell .item > * {grid-column:auto!important;grid-row:auto!important}
    .item-main {overflow-wrap:anywhere}
    #addProduct {position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:25;
      width:68px;height:68px;border:0;border-radius:50%;background:#13734f;color:white;
      box-shadow:0 6px 20px #06392444;display:grid;place-items:center}
    #addProduct svg {width:34px;height:34px}
    #addProduct:active {transform:translateX(-50%) scale(.94)}
    .app-shell:has(.modal:not([hidden])) #addProduct, body:has(input:focus) #addProduct {display:none}
    #scannerModal .scanner-card {display:block;max-height:94dvh;overflow:auto}
    #scannerModal .barcode-scanner {aspect-ratio:16/9;min-height:0;height:175px;margin:12px 0}
    #scannerModal .panel-head {display:flex;flex-wrap:nowrap}
    #scannerModal .button-row {width:auto}
    #scannerModal .panel-head p, #scanDebug {display:none}
    #scannerModal #itemForm {display:grid;margin:10px 0}
    #scannerModal #itemForm:not(.details) > :not([name=name]):not(button) {display:none}
    #suggestions {grid-column:1/-1;display:grid}
    #suggestions button {text-align:left;background:none;color:var(--ink);border:0;border-bottom:1px solid var(--line)}
    #suggestions:empty {display:none}
    #scannerModal:has(#itemForm.details) :is(#barcodeScanner,#barcodeForm,#scanResult,#switchCamera) {display:none}
    #scannerModal #itemForm:not(.details) button {display:none}
    #scannerModal #itemForm.details ~ .scan-feedback-overlay {display:none}
  `;
  document.head.append(style);
  let page = 'list';
  let query = '';
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const root = document.querySelector('#app');
  if (!root || !window.coursesIOS) return;

  window.coursesIOS.move = section => {
    if (document.querySelector('.modal:not([hidden])')) return;
    page = section;
    document.querySelector('.app-shell').dataset.page = page;
    window.scrollTo(0,0);
  };

  function setup() {
    const shell = root.querySelector('.app-shell');
    if (!shell) {
      page = 'list';
      query = '';
      return;
    }
    if (shell.dataset.page) return;
    shell.dataset.page = page;
    const nav = document.createElement('nav');
    nav.style.cssText = 'display:flex;justify-content:space-around;position:sticky;top:0;background:var(--panel);z-index:23';
    for (const [key,label] of Object.entries({list:'Courses',planning:'Planning',family:'Famille'})) {
      const button = document.createElement('button');
      button.className = 'ghost';
      button.textContent = label;
      button.onclick = () => window.coursesIOS.move(key);
      nav.append(button);
    }
    shell.prepend(nav);
    const form = shell.querySelector('#itemForm');
    const groups = shell.querySelector('.groups');
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Rechercher dans la liste';
    search.setAttribute('aria-label',search.placeholder);
    search.value = query;
    groups.before(search);
    function filter() {
      query = search.value;
      const matches = state.app.items.filter(item =>
        normalize([item.name,item.note,item.category,item.barcode].join(' ')).includes(normalize(query)));
      const grouped = new Map();
      for (const item of matches) {
        const key = item.category || 'Autre';
        if (!grouped.has(key)) grouped.set(key,[]);
        grouped.get(key).push(item);
      }
      groups.innerHTML = Array.from(grouped, ([name,items]) =>
        '<div class="group"><h3>'+escapeText(name)+'</h3>'+items.map(itemRow).join('')+'</div>'
      ).join('') || '<div class="empty">'+(query ? 'Aucun article trouvé' : 'Ta liste est vide. Touche + pour commencer.')+'</div>';
      groups.querySelectorAll('[data-edit]').forEach(button => button.onclick = () => editItem(button.dataset.edit));
      groups.querySelectorAll('[data-delete]').forEach(button => button.onclick = () => confirmDeleteItem(button.dataset.delete));
    }
    search.oninput = filter;
    filter();
    const title = shell.querySelector('.topbar h1');
    shell.querySelector('.muted').textContent = (state.app.list.shoppingDate ? title.textContent+' · ' : '') + shell.querySelector('.muted').textContent.replace('A definir','À définir');
    title.textContent = state.app.family.name;
    const labels = ['achetés','estimé','budget'];
    shell.querySelectorAll('.quick-stats span').forEach((el,i) => el.textContent = labels[i]);
    const scan = shell.querySelector('#openScanner');
    if (scan.disabled) return;
    const plus = document.createElement('button');
    plus.id = 'addProduct';
    plus.setAttribute('aria-label','Ajouter un article');
    plus.innerHTML = icon('plus');
    shell.append(plus);
    plus.onclick = () => {
      query = search.value = '';
      filter();
      const old = shell.querySelector('#scannerModal');
      old.replaceWith(old.cloneNode(false));
      scan.click();
      if (state.app.list.mode === 'shopping') return;
      const modal = shell.querySelector('#scannerModal');
      const card = modal.querySelector('.scanner-card');
      card.querySelector('h2').textContent = 'Ajouter un article';
      const entry = form.cloneNode(true);
      form.remove();
      card.querySelector('.panel-head').after(entry);
      const input = entry.elements.namedItem('name');
      input.placeholder = 'Nom ou produit déjà utilisé';
      input.removeAttribute('list');
      const suggestions = document.createElement('div');
      suggestions.id = 'suggestions';
      input.after(suggestions);
      const catalog = new Map();
      for (const product of [...state.app.recurringItems,...state.app.trips.flatMap(t => t.items),...state.app.items]) {
        if (product.name && !catalog.has(normalize(product.name))) catalog.set(normalize(product.name),product);
      }
      let selected;
      function suggest() {
        selected = null;
        entry.classList.add('details');
        stopScannerEngine();
        suggestions.replaceChildren();
        const key = normalize(input.value);
        for (const product of [...catalog.values()].filter(p => normalize(p.name).includes(key) || p.barcode?.includes(key)).slice(0,5)) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = product.name;
          button.onclick = () => {
            selected = product;
            input.value = product.name;
            entry.elements.quantity.value = product.quantity || 1;
            entry.elements.unit.value = product.unit || '';
            entry.elements.note.value = product.note || '';
            suggestions.replaceChildren();
          };
          suggestions.append(button);
        }
      }
      input.onfocus = suggest;
      input.oninput = suggest;
      entry.onsubmit = async event => {
        event.preventDefault();
        const body = enrichProductBody(formBody(entry));
        if (selected) {
          body.barcode = selected.barcode || '';
          body.imageUrl = selected.imageUrl || '';
          body.category = selected.category || body.category;
        }
        const duplicate = findListDuplicate(body.name);
        if (duplicate) {
          modal.hidden = true;
          confirmAddDuplicate(body,duplicate);
          shell.querySelector('#confirmModal').addEventListener('click', () => {modal.hidden=false}, {once:true});
          return;
        }
        const submit = entry.querySelector('[type=submit]');
        submit.disabled = true;
        await addListItem(body);
        submit.disabled = false;
      };
      modal.querySelector('#closeScanner').addEventListener('click', () => groups.before(form));
    };
  }
  new MutationObserver(setup).observe(root,{childList:true});
  setup();
})();
