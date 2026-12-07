// ========== CLIENTE DE API ==========
const API = {
  async req(method, url, body) {
    const r = await fetch(url, { method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Error del servidor');
    return data;
  }
};

    // ========== DATOS DE PRODUCTOS ==========
    let products = [];   // se carga desde /api/products

    // ========== ESTADO ==========
    let cart = JSON.parse(localStorage.getItem('regalandia_cart') || '[]');
    let wishlist = [];   // ids de productos en la mesa (guardados en el servidor)
    let mesaSlug = '';
    let currentFilter = 'all';

    // ========== RENDER PRODUCTOS ==========
    function renderProducts() {
      const grid = document.getElementById('productsGrid');
      const filtered = currentFilter === 'all'
        ? products
        : products.filter(p => p.cat === currentFilter);

      if (filtered.length === 0) {
        grid.innerHTML = '<p class="empty-msg">No hay productos en esta categoría.</p>';
        return;
      }

      grid.innerHTML = filtered.map(p => `
        <article class="product-card" data-id="${p.id}" data-cat="${p.cat}">
          <div class="product-image">
            <img src="${p.img}" alt="${p.name}" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
            <span class="product-emoji fallback-emoji">${p.emoji}</span>
            <span class="product-badge">${labelCat(p.cat)}</span>
          </div>
          <div class="product-body">
            <h3 class="product-name">${p.name}</h3>
            <p class="product-desc">${p.desc}</p>
            <div class="product-footer">
              <span class="product-price">$${p.price.toLocaleString('es-MX')}</span>
              <div class="product-actions">
                <button class="btn-icon" title="Agregar a mi lista de deseos" onclick="addToWishlist(${p.id})" type="button">♡</button>
                <button class="btn-add" onclick="addToCart(${p.id})" type="button">Al carrito</button>
              </div>
            </div>
          </div>
        </article>
      `).join('');
    }

    function labelCat(cat) {
      const map = {
        boda: 'Boda', graduacion: 'Graduación', xv: 'XV Años', bautizos: 'Bautizos',
        infantiles: 'Infantiles', 'para-el': 'Para él', 'para-ella': 'Para ella'
      };
      return map[cat] || cat;
    }

    // ========== CARRITO ==========
    function addToCart(id) {
      const product = products.find(p => p.id === id);
      if (!product) return;
      const existing = cart.find(i => i.id === id);
      if (existing) {
        existing.qty += 1;
      } else {
        cart.push({ ...product, qty: 1 });
      }
      saveCart();
      updateCartUI();
      openCart();
    }

    function removeFromCart(id) {
      cart = cart.filter(i => i.id !== id);
      saveCart();
      updateCartUI();
    }

    function changeQty(id, delta) {
      const item = cart.find(i => i.id === id);
      if (!item) return;
      item.qty += delta;
      if (item.qty <= 0) removeFromCart(id);
      else {
        saveCart();
        updateCartUI();
      }
    }

    function saveCart() {
      localStorage.setItem('regalandia_cart', JSON.stringify(cart));
    }

    function updateCartUI() {
      const count = cart.reduce((s, i) => s + i.qty, 0);
      const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
      document.getElementById('cartCount').textContent = count;
      document.getElementById('cartTotal').textContent = '$' + total.toLocaleString('es-MX');

      const body = document.getElementById('cartBody');
      if (cart.length === 0) {
        body.innerHTML = '<p class="cart-empty">Tu carrito está vacío.<br>Agrega regalos para el festejado.</p>';
        return;
      }
      body.innerHTML = cart.map(i => `
        <div class="cart-item">
          <img class="cart-item-img" src="${i.img}" alt="${i.name}" onerror="this.outerHTML='<span class=\\'cart-item-emoji\\'>${i.emoji}</span>'">
          <div class="cart-item-info">
            <strong>${i.name}</strong>
            <span>$${i.price.toLocaleString('es-MX')} c/u</span>
          </div>
          <div class="cart-item-qty">
            <button type="button" onclick="changeQty(${i.id}, -1)">−</button>
            <span>${i.qty}</span>
            <button type="button" onclick="changeQty(${i.id}, 1)">+</button>
          </div>
          <button class="cart-item-remove" type="button" onclick="removeFromCart(${i.id})" aria-label="Quitar">×</button>
        </div>
      `).join('');
    }

    function openCart() {
      document.getElementById('cartSidebar').classList.add('open');
      document.getElementById('cartOverlay').classList.add('visible');
      document.getElementById('cartSidebar').setAttribute('aria-hidden', 'false');
    }

    function closeCart() {
      document.getElementById('cartSidebar').classList.remove('open');
      document.getElementById('cartOverlay').classList.remove('visible');
      document.getElementById('cartSidebar').setAttribute('aria-hidden', 'true');
    }

    // ========== MESA DE REGALOS INTERACTIVA ==========
    const EVENT_INFO = {
      boda:{label:'Boda',theme:'boda',category:'boda'},
      xv:{label:'XV años',theme:'xv',category:'xv'},
      graduacion:{label:'Graduación',theme:'graduacion',category:'graduacion'},
      bautizo:{label:'Bautizo',theme:'bautizo',category:'bautizos'},
      infantil:{label:'Fiesta infantil',theme:'infantil',category:'infantiles'},
      cumpleanos:{label:'Cumpleaños',theme:'cumpleanos',category:'infantiles'},
      otro:{label:'Celebración especial',theme:'otro',category:'all'}
    };
    const EMPTY_MESA = {event:'',name:'',date:'',place:'',message:'',listMode:'individual',groupName:'',groupMembers:''};
    let mesaData = { ...EMPTY_MESA };
    let mesaStep = mesaData.event && mesaData.name ? 2 : 1;
    let toastTimer;

    function escapeHTML(value) {
      return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
    }
    function money(value) { return '$' + Number(value || 0).toLocaleString('es-MX'); }
    let mesaSaveTimer;
    function saveMesaData() { clearTimeout(mesaSaveTimer); mesaSaveTimer = setTimeout(() => { if (window.regalandiaAuth?.session()) API.req('PUT', '/api/mesa', mesaData).catch(() => {}); }, 500); }
    function selectedProducts() { return wishlist.map(id => products.find(p => p.id === Number(id))).filter(Boolean); }
    function mesaTotal() { return selectedProducts().reduce((sum,p) => sum + p.price, 0); }
    function showMesaToast(message) {
      const toast = document.getElementById('mesaToast'); toast.textContent = message; toast.classList.add('show');
      clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2300);
    }
    function formatMesaDate(value) {
      if (!value) return 'Fecha por confirmar';
      const d = new Date(value + 'T12:00:00');
      return d.toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'});
    }
    function setMesaStep(step) {
      mesaStep = step;
      ['mesaStep1','mesaStep2','mesaStep3'].forEach((id,i) => document.getElementById(id).hidden = (i+1 !== step));
      [1,2,3].forEach(n => document.getElementById('mesaProgress'+n).classList.toggle('active', n <= step));
      if (step >= 2) renderMesaSummary();
      updateWishlistUI();
    }
    function readMesaForm() {
      mesaData.name = document.getElementById('mesaNombre').value.trim();
      mesaData.date = document.getElementById('mesaFecha').value;
      mesaData.place = document.getElementById('mesaLugar').value.trim();
      mesaData.message = document.getElementById('mesaMensaje').value.trim();
      mesaData.listMode = document.querySelector('[data-list-mode].selected')?.dataset.listMode || mesaData.listMode || 'individual';
      mesaData.groupName = document.getElementById('mesaGroupName')?.value.trim() || '';
      mesaData.groupMembers = document.getElementById('mesaGroupMembers')?.value.trim() || '';
      saveMesaData();
    }
    function renderMesaSummary() {
      const info = EVENT_INFO[mesaData.event] || EVENT_INFO.otro;
      const groupLine = mesaData.listMode === 'grupal' ? `<span>Lista grupal · ${escapeHTML(mesaData.groupName || 'Grupo organizador')}</span>` : '';
      const summary = `<strong>${escapeHTML(info.label)} · ${escapeHTML(mesaData.name || 'Tu celebración')}</strong><span>${escapeHTML(formatMesaDate(mesaData.date))}${mesaData.place ? ' · '+escapeHTML(mesaData.place) : ''}</span>${groupLine}`;
      document.getElementById('mesaStepSummary').innerHTML = summary;
      document.getElementById('mesaFinalSummary').innerHTML = summary;
      const live = document.getElementById('mesaLiveEvent'); live.classList.toggle('empty', !mesaData.event || !mesaData.name);
      live.innerHTML = mesaData.event && mesaData.name ? summary : '<strong>Tu evento aparecerá aquí</strong><span>Primero elige una celebración y personaliza sus datos.</span>';
    }
    function updateWishlistUI() {
      const container = document.getElementById('wishlistItems');
      const shareButton = document.getElementById('btnCopyLink');
      const previewButton = document.getElementById('btnSidePreview');
      const items = selectedProducts();
      const count = items.length;
      const total = mesaTotal();
      document.getElementById('mesaCount').textContent = count + (count === 1 ? ' regalo' : ' regalos');
      document.getElementById('mesaTotal').textContent = money(total);
      document.getElementById('mesaFloatingText').textContent = 'Tu mesa · ' + count + (count === 1 ? ' regalo' : ' regalos');
      document.getElementById('mesaFloating').classList.toggle('visible', !!(mesaData.event && mesaData.name));
      if (!count) {
        container.innerHTML = '<div class="mesa-empty"><div class="mesa-empty-mark">♡</div>Todavía no agregas regalos.<br>Explora el catálogo y pulsa el corazón de tus favoritos.</div>';
      } else {
        container.innerHTML = items.map(p => `<div class="wishlist-item"><img class="wl-img" src="${escapeHTML(p.img)}" alt="${escapeHTML(p.name)}" onerror="this.style.opacity='.25'"><span class="wl-name">${escapeHTML(p.name)}</span><span class="wl-price">${money(p.price)}</span><button type="button" class="btn-remove-wl" onclick="removeFromWishlist(${p.id})" title="Quitar ${escapeHTML(p.name)}" aria-label="Quitar ${escapeHTML(p.name)}">×</button></div>`).join('');
      }
      shareButton.disabled = !(mesaData.event && mesaData.name && count);
      previewButton.disabled = !(mesaData.event && mesaData.name && count);
      document.getElementById('mesaSideHint').textContent = !mesaData.event ? 'Completa los datos del evento y selecciona al menos un regalo para generar tu mesa.' : !count ? 'Tu evento ya está configurado. Ahora agrega tus regalos favoritos desde el catálogo.' : 'Tu mesa ' + (mesaData.listMode === 'grupal' ? 'grupal' : '') + ' ya tiene ' + count + (count === 1 ? ' regalo.' : ' regalos.') + ' Puedes revisar la vista previa.';
      if (mesaStep >= 2) renderMesaSummary();
    }
    function addToWishlist(id) {
      if (!window.regalandiaAuth.requireUser()) return;
      if (wishlist.includes(id)) { showMesaToast('Ese regalo ya está en tu mesa.'); return; }
      wishlist.push(id);
      API.req('POST', '/api/mesa/items/' + id).catch(e => showMesaToast(e.message));
      updateWishlistUI();
      showMesaToast('Regalo agregado a tu mesa');
    }
    function removeFromWishlist(id) {
      wishlist = wishlist.filter(wid => Number(wid) !== Number(id));
      API.req('DELETE', '/api/mesa/items/' + id).catch(e => showMesaToast(e.message));
      updateWishlistUI();
      showMesaToast('Regalo eliminado de tu mesa');
    }
    function buildMesaPayload() {
      readMesaFormIfPresent();
      return {version:2,event:mesaData.event,name:mesaData.name,date:mesaData.date,place:mesaData.place,message:mesaData.message,listMode:mesaData.listMode || 'individual',groupName:mesaData.groupName || '',groupMembers:mesaData.groupMembers || '',products:selectedProducts().map(p=>({id:p.id,name:p.name,price:p.price,img:p.img,desc:p.desc}))};
    }
    function readMesaFormIfPresent() {
      if (document.getElementById('mesaNombre')) {
        mesaData.name = document.getElementById('mesaNombre').value.trim() || mesaData.name;
        mesaData.date = document.getElementById('mesaFecha').value || mesaData.date;
        mesaData.place = document.getElementById('mesaLugar').value.trim() || mesaData.place;
        mesaData.message = document.getElementById('mesaMensaje').value.trim() || mesaData.message;
        mesaData.listMode = document.querySelector('[data-list-mode].selected')?.dataset.listMode || mesaData.listMode || 'individual';
        mesaData.groupName = document.getElementById('mesaGroupName')?.value.trim() || mesaData.groupName || '';
        mesaData.groupMembers = document.getElementById('mesaGroupMembers')?.value.trim() || mesaData.groupMembers || '';
        saveMesaData();
      }
    }
    function encodeMesa(payload) { return btoa(unescape(encodeURIComponent(JSON.stringify(payload)))); }
    function mesaShareUrl() {
      const base = window.location.href.split('?')[0].split('#')[0];
      return base + '?mesa=' + encodeURIComponent(mesaSlug);
    }
    function openMesaPreview(payload, guestMode=false) {
      const data = payload || buildMesaPayload();
      const info = EVENT_INFO[data.event] || EVENT_INFO.otro;
      document.getElementById('mesaPublicHero').dataset.theme = info.theme;
      document.getElementById('mesaPublicKicker').textContent = 'Mesa de regalos · ' + info.label;
      document.getElementById('mesaPublicTitle').textContent = data.name ? 'Celebramos contigo, ' + data.name : '¡Celebremos juntos!';
      document.getElementById('mesaPublicMessage').textContent = data.message || 'Tu compañía es el mejor regalo. Si deseas tener un detalle, aquí puedes elegir uno de nuestros favoritos.';
      document.getElementById('mesaPublicDate').textContent = [formatMesaDate(data.date),data.place].filter(Boolean).join(' · ');
      const groupBox = document.getElementById('mesaPublicGroup');
      if (data.listMode === 'grupal') {
        const members = String(data.groupMembers || '').split(',').map(x=>x.trim()).filter(Boolean);
        groupBox.classList.add('visible');
        groupBox.innerHTML = `<strong>Lista grupal · ${escapeHTML(data.groupName || 'Grupo organizador')}</strong><span>${members.length ? 'Organizada por: ' + members.map(escapeHTML).join(', ') : 'Una lista compartida para organizar los regalos en equipo.'}</span>`;
      } else { groupBox.classList.remove('visible'); groupBox.innerHTML = ''; }
      const guestProducts = data.products || [];
      document.getElementById('mesaPublicProducts').innerHTML = guestProducts.length ? guestProducts.map(p => `<article class="mesa-public-product"><img src="${escapeHTML(p.img)}" alt="${escapeHTML(p.name)}" onerror="this.style.opacity='.25'"><div><strong>${escapeHTML(p.name)}</strong><span>${money(p.price)}</span></div></article>`).join('') : '<p class="mesa-empty">Aún no hay regalos agregados a esta mesa.</p>';
      document.getElementById('mesaPublicFooter').textContent = data.name ? 'Gracias por acompañar a ' + data.name + ' en este día tan especial.' : 'Gracias por formar parte de este día tan especial.';
      document.getElementById('mesaModalActions').style.display = 'flex';
      document.getElementById('btnShareMesaPreview').style.display = guestMode ? 'none' : 'inline-flex';
      document.getElementById('btnCloseMesaPreview').textContent = guestMode ? 'Cerrar' : 'Cerrar vista previa';
      document.getElementById('mesaPreviewModal').classList.add('open');
      document.body.style.overflow = 'hidden';
    }
    function closeMesaPreview() {
      document.getElementById('mesaPreviewModal').classList.remove('open');
      document.body.style.overflow = '';
    }
    async function copyMesaLink() {
      if (!mesaData.event || !mesaData.name || !wishlist.length) { showMesaToast('Completa tu mesa y agrega al menos un regalo.'); return; }
      readMesaFormIfPresent();
      try { await API.req('PUT', '/api/mesa', mesaData); } catch (e) { showMesaToast(e.message); return; }
      const link = mesaShareUrl();
      try { await navigator.clipboard.writeText(link); }
      catch(e) { const temp=document.createElement('textarea'); temp.value=link; document.body.appendChild(temp); temp.select(); document.execCommand('copy'); temp.remove(); }
      showMesaToast('Enlace de tu mesa copiado');
    }

    document.getElementById('eventChoiceGrid').addEventListener('click', e => {
      const button = e.target.closest('[data-event]'); if (!button) return;
      mesaData.event = button.dataset.event;
      document.querySelectorAll('.event-choice').forEach(b => b.classList.toggle('selected', b === button));
      saveMesaData(); renderMesaSummary();
    });
    document.querySelectorAll('[data-list-mode]').forEach(button => button.addEventListener('click', () => {
      document.querySelectorAll('[data-list-mode]').forEach(b => { const active = b === button; b.classList.toggle('selected', active); b.setAttribute('aria-pressed', active ? 'true' : 'false'); });
      document.getElementById('mesaGroupFields').classList.toggle('visible', button.dataset.listMode === 'grupal');
      readMesaForm(); renderMesaSummary();
      showMesaToast(button.dataset.listMode === 'grupal' ? 'Modo de lista grupal activado' : 'Modo de lista individual activado');
    }));
    document.getElementById('btnAbrirMesa').addEventListener('click', () => {
      readMesaForm();
      if (!mesaData.event) { showMesaToast('Selecciona primero el tipo de evento.'); return; }
      if (!mesaData.name) { document.getElementById('mesaNombre').focus(); showMesaToast('Escribe el nombre del festejado.'); return; }
      setMesaStep(2);
      document.getElementById('mesa').scrollIntoView({behavior:'smooth'});
    });
    document.getElementById('btnExploreCatalog').addEventListener('click', () => {
      setMesaStep(2);
      const info = EVENT_INFO[mesaData.event] || EVENT_INFO.otro;
      currentFilter = info.category;
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.toggle('active', b.dataset.filter === currentFilter));
      renderProducts();
      document.getElementById('productos').scrollIntoView({behavior:'smooth'});
    });
    document.getElementById('btnBackToDetails').addEventListener('click', () => setMesaStep(1));
    document.getElementById('btnContinueShopping').addEventListener('click', () => document.getElementById('btnExploreCatalog').click());
    document.getElementById('btnPreviewMesa').addEventListener('click', () => { setMesaStep(3); openMesaPreview(); });
    document.getElementById('btnSidePreview').addEventListener('click', () => { setMesaStep(3); openMesaPreview(); });
    document.getElementById('btnCloseMesaPreview').addEventListener('click', closeMesaPreview);
    document.getElementById('mesaPreviewModal').addEventListener('click', e => { if (e.target.id === 'mesaPreviewModal') closeMesaPreview(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMesaPreview(); });
    document.getElementById('btnShareMesaPreview').addEventListener('click', copyMesaLink);
    document.getElementById('btnCopyLink').addEventListener('click', copyMesaLink);
    document.getElementById('btnFloatingMesa').addEventListener('click', () => { document.getElementById('mesa').scrollIntoView({behavior:'smooth'}); if (wishlist.length) setMesaStep(3); });
    document.getElementById('btnCrearLista').addEventListener('click', () => document.getElementById('mesa').scrollIntoView({behavior:'smooth'}));

    // ========== FILTROS ==========
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.dataset.filter;
        renderProducts();
      });
    });

    // Click en tarjetas de categoría
    document.querySelectorAll('.cat-card, .dropdown-menu a').forEach(el => {
      el.addEventListener('click', (e) => {
        const cat = el.dataset.cat;
        if (cat) {
          e.preventDefault();
          currentFilter = cat;
          document.querySelectorAll('.filter-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.filter === cat);
          });
          renderProducts();
          document.getElementById('productos').scrollIntoView({ behavior: 'smooth' });
        }
      });
    });

    // ========== EVENTOS UI ==========
    document.getElementById('btnCart').addEventListener('click', openCart);
    document.getElementById('btnCloseCart').addEventListener('click', closeCart);
    document.getElementById('cartOverlay').addEventListener('click', closeCart);

    // ========== CHECKOUT / MÉTODOS DE PAGO (PROTOTIPO) ==========
    const checkoutModal = document.getElementById('checkoutModal');
    const paymentTotal = () => cart.reduce((sum, item) => sum + item.price * item.qty, 0);
    const checkoutMoney = value => '$' + value.toLocaleString('es-MX', {minimumFractionDigits:0, maximumFractionDigits:0}) + ' MXN';
    function openCheckout(){
      if (!cart.length) { alert('El carrito está vacío.'); return; }
      if (!window.regalandiaAuth.requireUser()) { closeCart(); return; }
      document.getElementById('checkoutTotal').textContent = checkoutMoney(paymentTotal());
      checkoutModal.classList.add('open'); checkoutModal.setAttribute('aria-hidden','false');
      closeCart(); setPaymentMethod('card');
    }
    function closeCheckout(){ checkoutModal.classList.remove('open'); checkoutModal.setAttribute('aria-hidden','true'); document.getElementById('checkoutFormView').hidden=false; document.getElementById('checkoutSuccessView').hidden=true; }
    function setPaymentMethod(method){
      document.querySelectorAll('.payment-option').forEach(option=>{
        const active=option.dataset.method===method; option.classList.toggle('selected',active); option.querySelector('input').checked=active;
      });
      document.getElementById('cardPane').hidden=method!=='card';
      document.getElementById('speiPane').hidden=method!=='spei';
      document.getElementById('confirmPayment').textContent=method==='spei'?'Simular pago SPEI':'Simular pago con tarjeta';
    }
    document.getElementById('btnCheckout').addEventListener('click',openCheckout);
    document.getElementById('closeCheckout').addEventListener('click',closeCheckout);
    document.getElementById('backToCart').addEventListener('click',()=>{closeCheckout();openCart();});
    checkoutModal.addEventListener('click',e=>{if(e.target===checkoutModal)closeCheckout();});
    document.querySelectorAll('.payment-option').forEach(option=>option.addEventListener('click',()=>setPaymentMethod(option.dataset.method)));
    document.getElementById('payCardNumber').addEventListener('input',e=>{const digits=e.target.value.replace(/\D/g,'').slice(0,16);e.target.value=digits.replace(/(.{4})/g,'$1 ').trim();});
    document.getElementById('payExpiry').addEventListener('input',e=>{let v=e.target.value.replace(/\D/g,'').slice(0,4);if(v.length>2)v=v.slice(0,2)+'/'+v.slice(2);e.target.value=v;});
    document.getElementById('payCvv').addEventListener('input',e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,4);});
    document.getElementById('finishDemo').addEventListener('click',closeCheckout);
    document.getElementById('confirmPayment').addEventListener('click',async()=>{
      const method=document.querySelector('input[name="paymentMethod"]:checked').value;
      if(method==='card'){
        const name=document.getElementById('payCardName').value.trim();
        const number=document.getElementById('payCardNumber').value.replace(/\D/g,'');
        const expiry=document.getElementById('payExpiry').value.trim();
        const cvv=document.getElementById('payCvv').value.trim();
        if(!name||number.length!==16||!/^\d{2}\/\d{2}$/.test(expiry)||cvv.length<3){alert('Completa los campos de tarjeta de demostración. No utilices datos reales.');return;}
      }
      let order;
      try { order = await API.req('POST','/api/orders',{ items: cart.map(i=>({id:i.id,qty:i.qty})), method, mesaSlug }); }
      catch(err){ alert(err.message); return; }
      const methodName=method==='card'?'tarjeta':'SPEI';
      document.getElementById('checkoutSuccessMessage').textContent='Has probado la opción '+methodName+'. Esta es una simulación de Regalandia: no se realizó ningún cargo ni transferencia. Tu pedido simulado #'+order.orderId+' quedó guardado en la base de datos.';
      document.getElementById('checkoutSuccessTotal').textContent='Total de demostración: '+checkoutMoney(paymentTotal());
      document.getElementById('checkoutFormView').hidden=true;
      document.getElementById('checkoutSuccessView').hidden=false;
      cart=[]; saveCart(); updateCartUI();

    });


    ['mesaNombre','mesaFecha','mesaLugar','mesaMensaje','mesaGroupName','mesaGroupMembers'].forEach(id => {
      document.getElementById(id).addEventListener('input', () => { readMesaForm(); renderMesaSummary(); });
    });

    // Menú móvil
    document.getElementById('menuToggle').addEventListener('click', () => {
      document.querySelector('.nav').classList.toggle('open');
      document.querySelector('.header-actions').classList.toggle('open');
    });

    // ========== INIT ==========
    renderProducts();
    updateCartUI();
    document.getElementById('mesaNombre').value = mesaData.name || '';
    document.getElementById('mesaFecha').value = mesaData.date || '';
    document.getElementById('mesaLugar').value = mesaData.place || '';
    document.getElementById('mesaMensaje').value = mesaData.message || '';
    document.getElementById('mesaGroupName').value = mesaData.groupName || '';
    document.getElementById('mesaGroupMembers').value = mesaData.groupMembers || '';
    document.querySelectorAll('[data-list-mode]').forEach(b => { const active = b.dataset.listMode === (mesaData.listMode || 'individual'); b.classList.toggle('selected', active); b.setAttribute('aria-pressed', active ? 'true' : 'false'); });
    document.getElementById('mesaGroupFields').classList.toggle('visible', mesaData.listMode === 'grupal');
    document.querySelectorAll('.event-choice').forEach(b => b.classList.toggle('selected', b.dataset.event === mesaData.event));
    renderMesaSummary();
    updateWishlistUI();
    setMesaStep(mesaStep);

    // Vista de invitados: ?mesa=<slug>
    const sharedParams = new URLSearchParams(window.location.search);
    if (sharedParams.has('mesa')) {
      API.req('GET', '/api/mesa/public/' + encodeURIComponent(sharedParams.get('mesa')))
        .then(m => openMesaPreview(m, true))
        .catch(() => showMesaToast('No se pudo abrir esta mesa. Verifica que el enlace esté completo.'));
    }

    // ========== CARGA DEL CATÁLOGO DESDE LA BD ==========
    function applyMesaToForm() {
      document.getElementById('mesaNombre').value = mesaData.name || '';
      document.getElementById('mesaFecha').value = mesaData.date || '';
      document.getElementById('mesaLugar').value = mesaData.place || '';
      document.getElementById('mesaMensaje').value = mesaData.message || '';
      document.getElementById('mesaGroupName').value = mesaData.groupName || '';
      document.getElementById('mesaGroupMembers').value = mesaData.groupMembers || '';
      document.querySelectorAll('[data-list-mode]').forEach(b => { const a = b.dataset.listMode === (mesaData.listMode || 'individual'); b.classList.toggle('selected', a); b.setAttribute('aria-pressed', a ? 'true' : 'false'); });
      document.getElementById('mesaGroupFields').classList.toggle('visible', mesaData.listMode === 'grupal');
      document.querySelectorAll('.event-choice').forEach(b => b.classList.toggle('selected', b.dataset.event === mesaData.event));
      setMesaStep(mesaData.event && mesaData.name ? 2 : 1);
    }
    async function loadMesaFromServer() {
      try {
        const m = await API.req('GET', '/api/mesa');
        mesaSlug = m.slug;
        mesaData = { event: m.event, name: m.name, date: m.date, place: m.place, message: m.message, listMode: m.listMode, groupName: m.groupName, groupMembers: m.groupMembers };
        wishlist = m.products.map(p => p.id);
      } catch {}
      applyMesaToForm();
    }
    function resetMesaLocal() { mesaSlug = ''; mesaData = { ...EMPTY_MESA }; wishlist = []; applyMesaToForm(); }

    API.req('GET', '/api/products').then(list => {
      products = list;
      cart.forEach(i => { const p = products.find(x => x.id === i.id); if (p) { i.img = p.img; i.price = p.price; } });
      saveCart(); renderProducts(); updateCartUI(); updateWishlistUI();
    }).catch(() => { document.getElementById('productsGrid').innerHTML = '<p class="empty-msg">No se pudo cargar el catálogo. ¿Está encendido el servidor?</p>'; });
  

// ===== Siguiente bloque JavaScript del HTML original =====


    (() => {
      const slides = Array.from(document.querySelectorAll('#eventDiamond .event-slide'));
      const dotsWrap = document.getElementById('eventDots');
      if (!slides.length || !dotsWrap) return;
      let current = 0;
      let timer;
      const dots = slides.map((slide, index) => {
        const dot = document.createElement('button');
        dot.type = 'button'; dot.className = 'event-dot' + (index === 0 ? ' active' : '');
        dot.setAttribute('aria-label', 'Mostrar ' + slide.dataset.title);
        dot.addEventListener('click', () => show(index, true));
        dotsWrap.appendChild(dot);
        return dot;
      });
      function show(index, resetTimer) {
        current = (index + slides.length) % slides.length;
        slides.forEach((slide, i) => {
          slide.classList.toggle('active', i === current);
          slide.setAttribute('aria-hidden', i === current ? 'false' : 'true');
          dots[i].classList.toggle('active', i === current);
        });
        if (resetTimer) restart();
      }
      function restart() { clearInterval(timer); timer = setInterval(() => show(current + 1, false), 4200); }
      document.querySelector('.event-prev').addEventListener('click', () => show(current - 1, true));
      document.querySelector('.event-next').addEventListener('click', () => show(current + 1, true));
      const carousel = document.querySelector('.hero-carousel-wrap');
      carousel.addEventListener('mouseenter', () => clearInterval(timer));
      carousel.addEventListener('mouseleave', restart);
      show(0, false); restart();
    })();
  

// ===== Siguiente bloque JavaScript del HTML original =====


(() => {
  const $ = id => document.getElementById(id);
  const modal = $('authModal'), form = $('authForm');
  if (!modal || !form) return;
  let mode = 'register', currentUser = null;
  const OPTIONAL = ['authInstagram', 'authFacebook', 'authTikTok'];

  function showAuth(next = 'register') {
    setMode(next); modal.classList.add('open'); document.body.style.overflow = 'hidden';
    setTimeout(() => (next === 'login' ? $('authEmail') : $('authName')).focus(), 50);
  }
  function closeAuth() { modal.classList.remove('open'); document.body.style.overflow = ''; form.reset(); }
  function setMode(next) {
    mode = next; const reg = next === 'register';
    $('authTabRegister').classList.toggle('active', reg); $('authTabLogin').classList.toggle('active', !reg);
    $('authExtraFields').style.display = reg ? 'grid' : 'none';
    $('authExtraFields').querySelectorAll('input').forEach(i => i.required = reg && !OPTIONAL.includes(i.id));
    $('authPassword').autocomplete = reg ? 'new-password' : 'current-password';
    $('authPassword').placeholder = reg ? 'Mínimo 6 caracteres' : 'Tu contraseña';
    $('authTitle').textContent = reg ? 'Crea tu cuenta' : 'Qué gusto verte de nuevo';
    $('authSubtitle').textContent = reg ? 'Regístrate para crear y administrar tus mesas de regalos.' : 'Inicia sesión para continuar con tus celebraciones.';
    $('authSubmit').textContent = reg ? 'Crear mi cuenta' : 'Iniciar sesión';
  }
  function paintSession() {
    const u = currentUser;
    $('btnLogin').style.display = u ? 'none' : 'inline-flex';
    $('btnRegister').style.display = u ? 'none' : 'inline-flex';
    $('authUser').style.display = u ? 'inline-flex' : 'none';
    if (u) { $('authUserName').textContent = u.name.split(' ')[0]; $('authAvatar').textContent = u.name.trim().charAt(0).toUpperCase(); }
  }
  const requireUser = () => { if (currentUser) return true; showAuth('register'); return false; };
  window.regalandiaAuth = { requireUser, session: () => currentUser };

  $('btnLogin').addEventListener('click', () => showAuth('login'));
  $('btnRegister').addEventListener('click', () => showAuth('register'));
  $('authTabRegister').addEventListener('click', () => setMode('register'));
  $('authTabLogin').addEventListener('click', () => setMode('login'));
  $('authClose').addEventListener('click', closeAuth);
  modal.addEventListener('click', e => { if (e.target === modal) closeAuth(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('open')) closeAuth(); });

  $('btnLogout').addEventListener('click', async () => {
    try { await API.req('POST', '/api/auth/logout'); } catch {}
    currentUser = null; resetMesaLocal(); paintSession(); alert('Has cerrado sesión.');
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('authEmail').value.trim().toLowerCase(), password = $('authPassword').value;
    try {
      let r;
      if (mode === 'register') {
        r = await API.req('POST', '/api/auth/register', {
          name: $('authName').value.trim(), email, password, phone: $('authPhone').value.trim(),
          address: { street: $('authStreet').value.trim(), colonia: $('authColonia').value.trim(), postalCode: $('authCp').value.trim(), municipality: $('authMunicipio').value.trim(), state: $('authEstado').value.trim() },
          emergencyContact: { name: $('authEmergencyName').value.trim(), phone: $('authEmergencyPhone').value.trim() },
          social: { instagram: $('authInstagram').value.trim(), facebook: $('authFacebook').value.trim(), tiktok: $('authTikTok').value.trim() }
        });
      } else {
        r = await API.req('POST', '/api/auth/login', { email, password });
      }
      currentUser = r.user;
      await loadMesaFromServer();
      paintSession(); closeAuth();
      alert(mode === 'register' ? '¡Cuenta creada! Ya puedes comenzar tu Mesa de Regalos.' : '¡Bienvenido de nuevo, ' + r.user.name + '!');
    } catch (err) {
      alert(err.message);
      if (/Inicia sesión/.test(err.message) && mode === 'register') setMode('login');
    }
  });

  // Exigir cuenta antes de usar el creador de mesas
  ['btnCrearLista', 'btnAbrirMesa', 'btnExploreCatalog', 'btnPreviewMesa', 'btnSidePreview', 'btnCopyLink', 'btnShareMesaPreview'].forEach(id => {
    const el = $(id); if (!el) return;
    el.addEventListener('click', e => { if (!requireUser()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  });
  document.querySelectorAll('a[href="#mesa"]').forEach(el => el.addEventListener('click', e => { if (!requireUser()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true));

  // ¿Ya había una sesión abierta (cookie)?
  API.req('GET', '/api/auth/me').then(async r => { currentUser = r.user; await loadMesaFromServer(); }).catch(() => {}).finally(paintSession);
})();
