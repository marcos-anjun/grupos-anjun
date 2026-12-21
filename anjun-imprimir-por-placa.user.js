// ==UserScript==
// @name         Anjun MG-32 · Imprimir documentos de carregamento por placa
// @namespace    mg32-anjun
// @version      3.5
// @description  Placa (+ bases da SM) → imprime os Documentos de carregamento (um por NIV) e o Código de devolução da placa, com o nome do PDF já preenchido.
// @match        https://manage.anjunexpress.com/*
// @updateURL    https://marcos-anjun.github.io/grupos-anjun/anjun-imprimir-por-placa.user.js
// @downloadURL  https://marcos-anjun.github.io/grupos-anjun/anjun-imprimir-por-placa.user.js
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(function () {
  'use strict';
  if (window.__ajPlaca) return; window.__ajPlaca = true;

  const API = 'https://newmanage.anjunexpress.com/admin/loadUnloadSum/pageQuery';
  const ROTA_DOC = '/expressDataCenter/sortingManagement/SortingOperation/loadingDocument';
  const ROTA_DEV = '/expressDataCenter/sortingManagement/SortingOperation/returnCodePrinting';
  const SUFIXO_DEV = ' DEV'; // nome do PDF do código de devolução: "MG-39 20.12 DEV" (o sufixo evita substituir o PDF do documento de carregamento)
  const PONTO = 'MG-32';
  const MONITORAMENTO = 'https://marcos-anjun.github.io'; // só essa página recebe a carga da SM
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const hojeISO = () => iso(new Date());
  const ontemDe = s => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() - 1); return iso(d); };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normBase = s => String(s || '').toUpperCase().replace(/\s+/g, '');

  // ---- nome do arquivo na janela de impressão ----
  // A tela imprime por um iframe (print-js). O Chrome sugere o nome do PDF pelo <title>; troco o título do iframe e da página.
  window.__ajNome = null;
  const nomeAtual = () => { try { return typeof window.__ajNome === 'function' ? window.__ajNome() : window.__ajNome; } catch (e) { return null; } };
  const sd = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'srcdoc');
  if (sd && sd.set) Object.defineProperty(HTMLIFrameElement.prototype, 'srcdoc', {
    configurable: true, get() { return sd.get.call(this); },
    set(v) {
      const nome = nomeAtual();
      if (nome && typeof v === 'string') {
        const t = '<title>' + esc(nome) + '</title>';
        v = /<title>[\s\S]*?<\/title>/i.test(v) ? v.replace(/<title>[\s\S]*?<\/title>/i, t) : v.replace(/<head>/i, '<head>' + t);
      }
      sd.set.call(this, v);
    }
  });
  new MutationObserver(ms => {
    if (!window.__ajNome) return;
    ms.forEach(m => m.addedNodes.forEach(n => {
      if (n.tagName === 'IFRAME') {
        const fix = () => { try { const nm = nomeAtual(); if (nm && n.contentDocument) { n.contentDocument.title = nm; document.title = nm; } } catch (e) {} };
        fix(); n.addEventListener('load', fix, true);
      }
    }));
  }).observe(document.documentElement, { childList: true, subtree: true });

  // ---- painel ----
  const css = `
  #ajp-btn{position:fixed;right:18px;bottom:84px;z-index:99999;background:#00A649;color:#fff;border:0;border-radius:24px;padding:10px 16px;font:600 14px Barlow,Arial,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer}
  #ajp{position:fixed;right:18px;bottom:134px;z-index:99999;width:600px;max-width:calc(100vw - 36px);max-height:80vh;overflow:auto;background:#EEF2EF;border:2px solid #007A36;border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.3);font:14px Barlow,Arial,sans-serif;color:#1b2a21;display:none}
  #ajp header{background:#007A36;color:#fff;padding:10px 14px;font:700 16px 'Barlow Condensed',Barlow,Arial;display:flex;justify-content:space-between;align-items:center}
  #ajp .c{padding:12px 14px}
  #ajp label{font-size:12px;color:#4b5f52;display:block;margin-top:6px}
  #ajp input{padding:7px 9px;border:1px solid #9bb3a3;border-radius:6px;font:15px Barlow,Arial;box-sizing:border-box}
  #ajp button.b{background:#00A649;color:#fff;border:0;border-radius:6px;padding:9px 14px;font:600 14px Barlow,Arial;cursor:pointer;margin:8px 4px 0 0}
  #ajp button.s{background:#fff;color:#007A36;border:1px solid #007A36}
  #ajp button:disabled{opacity:.5;cursor:default}
  #ajp table{width:100%;border-collapse:collapse;margin-top:10px;font-size:13px}
  #ajp th,#ajp td{border-bottom:1px solid #c9d6cd;padding:4px 3px;text-align:left}
  #ajp th{font-family:'Barlow Condensed',Barlow,Arial;color:#007A36}
  #ajp tr.fora td{color:#8a9a90}
  #ajp .warn{color:#b45309;font-weight:600}
  #ajp .ok{color:#007A36;font-weight:600}
  #ajp .msg{margin-top:8px;font-size:13px;white-space:pre-line}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'ajp-btn'; btn.textContent = '🖨️ Docs por placa';
  const box = document.createElement('div'); box.id = 'ajp';
  box.innerHTML = `<header><span>Documentos de carregamento · ${PONTO}</span><span style="cursor:pointer" id="ajp-x">✕</span></header>
  <div class="c">
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <div><label>Placa(s)</label><input id="ajp-placa" style="width:170px;text-transform:uppercase" placeholder="ONG6C52"></div>
      <div><label>Dia da carga</label><input id="ajp-data" type="date"></div>
    </div>
    <label>Bases da SM (opcional; marca só os NIVs dessas paragens)</label>
    <input id="ajp-bases" style="width:100%;text-transform:uppercase" placeholder="MG-39, MG-W-D008">
    <button class="b s" id="ajp-buscar">Buscar NIVs</button>
    <div id="ajp-lista"></div>
    <div id="ajp-acoes" style="display:none">
      <div style="margin-top:10px"><label style="display:inline;font-size:14px;color:#1b2a21"><input type="checkbox" id="ajp-o-doc" checked> Documentos de carregamento (NIVs marcados)</label><br>
      <label style="display:inline;font-size:14px;color:#1b2a21"><input type="checkbox" id="ajp-o-dev" checked> Código de devolução da placa</label>
      <label style="margin-top:4px">Nome do PDF da devolução (se não mexer, usa as rotas que vierem no código de devolução)</label>
      <textarea id="ajp-n-dev" rows="2" style="width:100%;box-sizing:border-box;padding:5px 7px;font:13px Barlow,Arial;border:1px solid #9bb3a3;border-radius:6px;resize:vertical" title="Nome do PDF do código de devolução"></textarea></div>
      <button class="b" id="ajp-imp">🖨️ Imprimir</button></div>
    <div class="msg" id="ajp-msg"></div>
    <div class="msg" id="ajp-sm"></div>
  </div>`;
  document.body.appendChild(btn); document.body.appendChild(box);
  const $ = id => box.querySelector('#' + id);
  $('ajp-data').value = hojeISO();
  btn.onclick = () => { box.style.display = box.style.display === 'block' ? 'none' : 'block'; if (box.style.display === 'block') $('ajp-placa').focus(); };
  $('ajp-x').onclick = () => box.style.display = 'none';
  ['ajp-placa', 'ajp-bases'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') buscar(); }));
  $('ajp-buscar').onclick = buscar;
  $('ajp-n-dev').addEventListener('input', () => { devEditado = true; });
  $('ajp-placa').addEventListener('input', () => { smId = null; smHora = null; $('ajp-sm').textContent = ''; }); // placa digitada à mão não é da SM
  $('ajp-imp').onclick = imprimir;
  const msg = (t, cls) => { const m = $('ajp-msg'); m.className = 'msg ' + (cls || ''); m.textContent = t; };

  let itens = [], devInfo = null, smId = null, smHora = null, devEditado = false;
  // nome do PDF da devolução: todas as rotas; com muitas, junta sem espaço para caber
  function nomeDev(bases, dDM) {
    const bs = [...new Set(bases.filter(Boolean))];
    const j = bs.length > 3 ? bs.join('+') : bs.join(' + ');
    return (j || 'DEVOLUCAO') + ' ' + dDM + SUFIXO_DEV;
  }

  // ---- manda a carga (NIVs marcados) para a SM no Monitoramento que abriu esta aba ----
  function enviarCarga() {
    if (!smId || !window.opener || !itens.length) return;
    const nivs = itens.filter(x => x._sel).map(x => ({ niv: x.vehicleTagNumber, base: x.nextSiteName || '', lacre: x.sealNumber || '', sacas: x.loadBagNumber || 0, pct: x.loadPackageNumber || 0, hora: x.loadTime || '' }));
    try { window.opener.postMessage({ tipo: 'ajdoc-carga', sm: smId, placa: itens[0].vehicleNumber || '', motorista: itens[0].vehicleDriver || '', nivs }, MONITORAMENTO); } catch (e) {}
  }
  window.addEventListener('message', e => {
    if (e.origin !== MONITORAMENTO || !e.data || e.data.tipo !== 'ajdoc-ok') return;
    const el = $('ajp-sm'); if (el) { el.textContent = String(e.data.msg || ''); el.className = 'msg ' + (e.data.ok ? 'ok' : 'warn'); }
  });
  const token = () => localStorage.getItem('vue_admin_template_token-management');
  const fmtDT = d => iso(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':00';
  async function consultar(placas, dia, fim) {
    const ini = fim ? dia : dia + ' 00:00:00'; fim = fim || dia + ' 23:59:59';
    const body = { params: { loadStartTime: ini, loadEndTime: fim, queryType: 1, loadSiteIdList: [], nextSiteIdList: [], numberList: placas, loadUserIdList: [], loadSiteStates: [], loadSiteDepartmentIds: [], scanNumberType: 1, scanNumberList: [] }, pageSize: 50, pageNumber: 1 };
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', token: token(), 'Accept-Language': 'pu' }, body: JSON.stringify(body) }).then(r => r.json());
    if (r.code !== 200) throw new Error(r.msg || ('código ' + r.code));
    return (((r.data || {}).loadUnloadSumVO || {}).records || []).filter(x => x.loadSiteName === PONTO && x.vehicleTagNumber);
  }

  async function buscar() {
    const placas = [...new Set($('ajp-placa').value.toUpperCase().split(/[^A-Z0-9]+/).filter(p => p.length >= 7))];
    $('ajp-placa').value = placas.join(' / ');
    const dia = $('ajp-data').value || hojeISO();
    const bases = $('ajp-bases').value.split(/[,;>\s]+/).map(normBase).filter(Boolean);
    if (!placas.length) return msg('Digite a placa.', 'warn');
    if (!token()) return msg('Sem login no sistema Anjun. Entre e tente de novo.', 'warn');
    msg('Buscando…'); $('ajp-lista').innerHTML = ''; $('ajp-acoes').style.display = 'none';
    try {
      let recs = [], obs = '';
      // Vindo da SM: só a carga perto do horário da saída (12 h antes até 3 h depois). Evita pegar outra viagem da mesma placa no dia.
      if (smHora && /^\d{2}:\d{2}$/.test(smHora)) {
        const sai = new Date(dia + 'T' + smHora + ':00');
        recs = await consultar(placas, fmtDT(new Date(sai - 12 * 3600e3)), fmtDT(new Date(+sai + 3 * 3600e3)));
        if (!recs.length) obs = `Nada carregado perto do horário da SM (${smHora}); mostrando o dia todo. `;
      }
      if (!recs.length) recs = await consultar(placas, dia);
      if (!recs.length) { recs = await consultar(placas, ontemDe(dia)); if (recs.length) obs = 'Nada no dia escolhido; mostrando a carga do dia anterior. '; }
      // o mesmo NIV pode vir em várias linhas (uma por próxima paragem): junta numa só e soma sacas/pacotes
      const porNiv = new Map();
      recs.forEach(x => { const k = x.vehicleTagNumber; let y = porNiv.get(k); if (!y) { y = { ...x, _bases: [], loadBagNumber: 0, loadPackageNumber: 0 }; porNiv.set(k, y); } y.loadBagNumber += x.loadBagNumber || 0; y.loadPackageNumber += x.loadPackageNumber || 0; if (x.nextSiteName && !y._bases.includes(x.nextSiteName)) y._bases.push(x.nextSiteName); });
      recs = [...porNiv.values()];
      if (bases.length) recs.forEach(x => { const m = x._bases.find(b => bases.includes(normBase(b))); if (m) x.nextSiteName = m; });
      recs.forEach(x => { x._outras = x._bases.filter(b => b !== x.nextSiteName); });
      if (!recs.length) return msg(`Nenhum NIV carregado no ${PONTO} para ${placas.join(' / ')} nesse dia.`, 'warn');
      // mais antigo primeiro? mantém a ordem do sistema (mais novo primeiro), igual ao passo a passo
      recs.forEach(x => { x._base = normBase(x.nextSiteName); x._sel = !bases.length || bases.includes(x._base); });
      const marcados = recs.filter(x => x._sel);
      const cont = {}; marcados.forEach(x => cont[x._base] = (cont[x._base] || 0) + 1);
      const seq = {};
      recs.forEach(x => {
        const dDM = (x.loadTime || dia).slice(8, 10) + '.' + (x.loadTime || dia).slice(5, 7);
        if (x._sel) { seq[x._base] = (seq[x._base] || 0) + 1; x._nome = x.nextSiteName + ' ' + dDM + (cont[x._base] > 1 ? ' (' + seq[x._base] + ')' : ''); }
        else x._nome = x.nextSiteName + ' ' + dDM;
      });
      itens = recs;
      let sacas = 0, pct = 0; marcados.forEach(x => { sacas += x.loadBagNumber || 0; pct += x.loadPackageNumber || 0; });
      const linhas = recs.map((x, i) => `<tr class="${x._sel ? '' : 'fora'}"><td><input type="checkbox" data-i="${i}" ${x._sel ? 'checked' : ''}></td><td>${esc(x.vehicleTagNumber)}</td><td>${esc(x.nextSiteName)}${x._outras.length ? `<br><span style="font-size:11px;color:#6b7c71" title="${esc(x._outras.join(', '))}">+${x._outras.length} outra(s)</span>` : ''}</td><td>${esc(x.sealNumber || '')}</td><td>${x.loadBagNumber || 0}</td><td>${(x.loadPackageNumber || 0).toLocaleString('pt-BR')}</td><td>${esc((x.loadTime || '').slice(11, 16))}</td><td><input data-n="${i}" value="${esc(x._nome)}" style="width:150px;padding:3px 5px;font-size:13px"></td><td data-st="${i}"></td></tr>`).join('');
      $('ajp-lista').innerHTML = `<div style="margin-top:10px"><b>${esc(recs[0].vehicleNumber)}</b> · ${esc(recs[0].vehicleDriver || '')} · ${marcados.length} de ${recs.length} NIV(s) marcados · ${sacas} sacas · ${pct.toLocaleString('pt-BR')} pacotes</div>
        <table><tr><th></th><th>NIV</th><th>Paragem</th><th>Lacre</th><th>Sacas</th><th>Pct</th><th>Hora</th><th>Nome do PDF</th><th></th></tr>${linhas}</table>`;
      $('ajp-lista').querySelectorAll('input[type=checkbox]').forEach(cb => cb.onchange = () => itens[+cb.dataset.i]._sel = cb.checked);
      $('ajp-lista').querySelectorAll('input[data-n]').forEach(inp => inp.oninput = () => itens[+inp.dataset.n]._nome = inp.value.trim());
      $('ajp-acoes').style.display = 'block';
      const dDev = (recs[0].loadTime || dia); devInfo = { placas, dDM: dDev.slice(8, 10) + '.' + dDev.slice(5, 7) };
      const basesDev = [...new Set(marcados.map(x => x.nextSiteName))];
      $('ajp-n-dev').value = nomeDev(basesDev, devInfo.dDM); devEditado = false;
      $('ajp-lista').querySelectorAll('input[type=checkbox]').forEach(cb => cb.addEventListener('change', enviarCarga));
      enviarCarga();
      const faltam = bases.filter(b => !recs.some(x => x._base === b));
      msg(obs + (faltam.length ? `Atenção: nenhuma carga para ${faltam.join(', ')} (base da SM). ` : '') + (bases.length && marcados.length < recs.length ? `${recs.length - marcados.length} NIV(s) de outra paragem ficaram desmarcados. ` : '') + 'Confira e clique em Imprimir.', faltam.length || obs ? 'warn' : 'ok');
    } catch (e) { msg('Erro ao buscar: ' + e.message, 'warn'); }
  }

  // acha o componente da tela pelo método que só ela tem
  function acharTela(metodo) {
    for (const el of document.querySelectorAll('button')) {
      let c = el.__vue__;
      while (c) { if (c.$options.methods && c.$options.methods[metodo] && !c._isDestroyed) return c; c = c.$parent; }
    }
    return null;
  }
  const rotaDoc = { rota: ROTA_DOC, metodo: 'clickPdf', nome: 'Documentos de carregamento' };
  const rotaDev = { rota: ROTA_DEV, metodo: 'printReturnCodeFun', nome: 'Impressão de Código de Devolução' };
  function qualquerVue() { const el = [...document.querySelectorAll('body *')].find(e => e.__vue__ && e.__vue__.$router); return el && el.__vue__; }
  async function abrirTelaDoc(t) {
    let vm = acharTela(t.metodo); if (vm && vm.$route && vm.$route.path === t.rota) return vm;
    const v = qualquerVue(); if (!v) throw new Error('não achei o sistema na página');
    try { const r = v.$router.push(t.rota); if (r && typeof r.catch === 'function') r.catch(() => {}); } catch (e) {}
    for (let i = 0; i < 40; i++) { await sleep(250); vm = acharTela(t.metodo); if (vm) { await sleep(500); return vm; } }
    throw new Error('a tela ' + t.nome + ' não abriu');
  }

  // Código de devolução: lupa → Impressão de Código de Devolução → Imprimir código → placa → Confirmar → imprimir
  async function imprimirDevolucao() {
    if (!devInfo) return false;
    msg('Código de devolução: abrindo a tela…');
    const vm = await abrirTelaDoc(rotaDev);
    const dlg = vm.$refs.printReturnCodeRef;
    if (!dlg) { msg('Não achei a janela "Imprimir Código de Devolução".', 'warn'); return false; }
    vm.showPrintReturnCodeHtml = false; vm.paramDataList = [];
    dlg.showAddDialog();
    // espera a lista inicial do sistema chegar, para ela não sobrescrever a busca da placa
    for (let k = 0; k < 12 && !(dlg.vehicleNumberList || []).length; k++) await sleep(250);
    await sleep(300);
    // acha a placa como o sistema escreve (pode vir "CAVALO/CARRETA")
    let escolhida = null;
    for (const p of devInfo.placas) {
      dlg.getVehicleNumber(p);
      for (let k = 0; k < 16 && !escolhida; k++) {
        await sleep(250);
        const lista = (dlg.vehicleNumberList || []).map(v => typeof v === 'string' ? v : (v && (v.vehicleNumber || v.number || v.label || v.value)) || '');
        escolhida = lista.find(v => v.toUpperCase().replace(/[^A-Z0-9]/g, '') === p) || lista.find(v => v.toUpperCase().replace(/[^A-Z0-9/]/g, '').split('/').includes(p)) || null;
      }
      if (escolhida) break;
    }
    if (!escolhida) { try { dlg.addDialog = false; } catch (e) {} msg(`Código de devolução: a placa ${devInfo.placas.join(' / ')} não aparece na lista do sistema.`, 'warn'); return false; }
    await vm.$nextTick();
    dlg.ruleForm.vehicleNumber = escolhida;
    await sleep(300);
    const nomeFixo = devEditado ? ($('ajp-n-dev').value || '').replace(/\s+/g, ' ').trim() : '';
    window.__ajNome = () => {
      if (nomeFixo) return nomeFixo;
      const bs = (vm.paramDataList || []).map(x => x.nextSiteIdName);
      const nm = bs.filter(Boolean).length ? nomeDev(bs, devInfo.dDM) : ($('ajp-n-dev').value || '').trim();
      $('ajp-n-dev').value = nm;
      return nm;
    };
    msg(`Código de devolução da placa ${escolhida} → o nome do PDF já vem preenchido com as rotas do código`);
    dlg.submitForm('ruleForm');
    // espera o sistema responder e a janela de impressão abrir e fechar (a página "congela" enquanto ela está aberta)
    let pediu = false, fechou = false, ant = Date.now();
    const ini = Date.now();
    while (Date.now() - ini < 90000) {
      await sleep(250); const agora = Date.now();
      if (agora - ant > 1500) { fechou = true; break; }
      ant = agora;
      if (vm.showPrintReturnCodeHtml || (vm.paramDataList || []).length) pediu = true;
      if (!pediu && agora - ini > 10000) break;
    }
    if (!fechou) { msg(pediu ? 'Código de devolução: a janela de impressão não abriu.' : 'Código de devolução: o sistema não devolveu código para essa placa (veja a mensagem do sistema no topo).', 'warn'); return false; }
    try { vm.enterSearch && vm.enterSearch(); } catch (e) {}
    return true;
  }
  const marca = (i, t) => { const td = $('ajp-lista').querySelector(`[data-st="${i}"]`); if (td) td.textContent = t; };

  // A janela de impressão do Chrome trava a página enquanto está aberta: quando o relógio "pula", ela fechou.
  async function esperarJanela(maxMs) {
    const ini = Date.now(); let ant = Date.now();
    while (Date.now() - ini < maxMs) { await sleep(250); const agora = Date.now(); if (agora - ant > 1500) return true; ant = agora; }
    return false;
  }

  let rodando = false;
  async function imprimir() {
    if (rodando) return; rodando = true; $('ajp-imp').disabled = true;
    const tituloOrig = document.title;
    try {
      const fazDoc = $('ajp-o-doc').checked, fazDev = $('ajp-o-dev').checked;
      if (!fazDoc && !fazDev) throw new Error('marque o que imprimir');
      const fila = fazDoc ? itens.map((x, i) => [x, i]).filter(([x]) => x._sel) : [];
      if (fazDoc && !fila.length) throw new Error('nenhum NIV marcado');
      let feitos = 0, parou = false;
      const vm = fila.length ? await abrirTelaDoc(rotaDoc) : null;
      for (const [x, i] of fila) {
        marca(i, '🖨️'); msg(`(${feitos + 1}/${fila.length}) ${x.vehicleTagNumber} → salve como "${x._nome}" (o nome já vem preenchido)`);
        window.__ajNome = x._nome; document.title = x._nome;
        vm.printObj = { printCount: 1, vehicleTagNumber: x.vehicleTagNumber };
        vm.clickPrint();
        const fechou = await esperarJanela(90000);
        marca(i, fechou ? '✅' : '⚠️');
        if (!fechou) { msg(`A janela de impressão de ${x.vehicleTagNumber} não abriu. Parei aqui.`, 'warn'); parou = true; break; }
        feitos++;
        await sleep(1500);
      }
      if (vm) try { vm.enterSearch && vm.enterSearch(); } catch (e) {}
      let devOk = null;
      if (fazDev && !parou) devOk = await imprimirDevolucao();
      if (!parou && devOk !== false) msg(`Pronto: ${fila.length ? feitos + ' documento(s) de carregamento' : ''}${fila.length && fazDev ? ' + ' : ''}${fazDev ? 'código de devolução' : ''}. Confira os registros no sistema.`, 'ok');
    } catch (e) { msg('Parou: ' + e.message, 'warn'); }
    finally { window.__ajNome = null; document.title = tituloOrig; rodando = false; $('ajp-imp').disabled = false; }
  }

  // Vindo do Monitoramento: ...anjunexpress.com/...#ajdoc&placa=ABC1D23/DEF4G56&bases=MG-39,MG-W-D008&data=2026-12-20
  function lerHash() {
    if (!/ajdoc/.test(location.hash)) return;
    const p = new URLSearchParams(location.hash.replace(/^#/, ''));
    box.style.display = 'block';
    $('ajp-placa').value = (p.get('placa') || '').toUpperCase();
    $('ajp-bases').value = (p.get('bases') || '').toUpperCase();
    smId = /^[A-Za-z0-9_-]{1,80}$/.test(p.get('sm') || '') ? p.get('sm') : null;
    smHora = /^\d{2}:\d{2}$/.test(p.get('hora') || '') ? p.get('hora') : null;
    $('ajp-sm').textContent = '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(p.get('data') || '')) $('ajp-data').value = p.get('data');
    history.replaceState(null, '', location.pathname + location.search);
    setTimeout(buscar, 600);
  }
  lerHash(); window.addEventListener('hashchange', lerHash);
})();
