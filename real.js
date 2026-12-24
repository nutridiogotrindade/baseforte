/* BASE FORTE · camada do sistema real: login, banco de dados (Supabase), tempo real, IA, ditado e downloads. */
(() => {
  const CFG = window.BF_CONFIG || {};
  const PRIV = ['notas', 'consultas', 'consRasc', 'fotosCorpo'];
  const RECOMP = [{id: 'r0', nome: 'Receita exclusiva de lanche pré-jogo', pts: 200}, {id: 'r1', nome: 'Adesivos e chaveiro BASE FORTE', pts: 300}, {id: 'r2', nome: 'Squeeze BASE FORTE', pts: 600}, {id: 'r3', nome: 'Camiseta BASE FORTE', pts: 1200}, {id: 'r4', nome: '10% de desconto na renovação', pts: 1500}];
  const $r = () => document.getElementById('root');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const BFR = window.BFR = {db: null, ses: null, perfil: null, sb: null, pendente: false};
  let sb, user, perfil, snap = {c: {}, p: {}}, timer = null, salvando = false, denovo = false, erroSeq = 0, iniciado = false;

  /* ---------- telas antes do app ---------- */
  const casca = (inner) => `<div class="bfauth"><div class="bfauth-box"><img src="logo.png" alt="BASE FORTE" class="bfauth-logo">${inner}</div></div>`;
  function tela(html, bind) { $r().innerHTML = casca(html); bind && bind($r()); }
  function msg(el, t, erro) { el.textContent = t; el.className = 'bfmsg' + (erro ? ' erro' : ''); }

  function telaConfig() { tela(`<h1>Falta configurar</h1><p class="note">Preencha o arquivo <b>config.js</b> com o endereço e a chave pública do seu projeto no Supabase. O guia de instalação explica onde encontrar.</p>`); }

  function telaLogin(aviso) {
    tela(`<h1>Entrar</h1><p class="note">Use o e-mail e a senha que você recebeu do nutricionista.</p>
      <form id="lf" class="form" autocomplete="on"><label class="full">E-mail<input id="le" type="email" autocomplete="username" required></label><label class="full">Senha<input id="lp" type="password" autocomplete="current-password" required></label><button class="pri full" id="lb">Entrar</button></form>
      <p class="bfmsg" id="lm" role="status">${esc(aviso || '')}</p><button class="lnkb" id="lesq">Esqueci minha senha</button>`, r => {
      r.querySelector('#lf').onsubmit = async e => { e.preventDefault(); const b = r.querySelector('#lb'), m = r.querySelector('#lm'); b.disabled = true; msg(m, 'Entrando…');
        const {error} = await sb.auth.signInWithPassword({email: r.querySelector('#le').value.trim(), password: r.querySelector('#lp').value});
        b.disabled = false; if (error) { msg(m, /invalid/i.test(error.message) ? 'E-mail ou senha incorretos.' : 'Não foi possível entrar: ' + error.message, true); return; } iniciar(); };
      r.querySelector('#lesq').onclick = () => tela(`<h1>Esqueci minha senha</h1><p class="note">Pacientes e responsáveis: peça ao nutricionista uma nova senha provisória pelo WhatsApp.</p><p class="note">Nutricionista: informe seu e-mail para receber o link de troca.</p>
        <form id="rf" class="form"><label class="full">E-mail<input id="re" type="email" required></label><button class="pri full">Enviar link</button></form><p class="bfmsg" id="rm" role="status"></p><button class="lnkb" id="rv">Voltar</button>`, r2 => {
        r2.querySelector('#rv').onclick = () => telaLogin();
        r2.querySelector('#rf').onsubmit = async e => { e.preventDefault(); const m = r2.querySelector('#rm'); const {error} = await sb.auth.resetPasswordForEmail(r2.querySelector('#re').value.trim(), {redirectTo: location.origin + location.pathname});
          msg(m, error ? 'Não foi possível enviar agora. Tente de novo em alguns minutos.' : 'Se o e-mail estiver cadastrado, o link chega em alguns minutos.', !!error); }; });
    });
  }

  function telaSenha(primeira) {
    return new Promise(ok => tela(`<h1>${primeira ? 'Crie sua senha' : 'Nova senha'}</h1><p class="note">${primeira ? 'Este é seu primeiro acesso. Troque a senha provisória por uma só sua.' : 'Escolha uma nova senha.'}</p>
      <form id="sf" class="form"><label class="full">Nova senha<input id="s1" type="password" autocomplete="new-password" minlength="8" required></label><label class="full">Repita a senha<input id="s2" type="password" autocomplete="new-password" minlength="8" required></label><button class="pri full">Salvar senha</button></form><p class="bfmsg" id="sm" role="status">Mínimo de 8 caracteres.</p>`, r => {
      r.querySelector('#sf').onsubmit = async e => { e.preventDefault(); const a = r.querySelector('#s1').value, b = r.querySelector('#s2').value, m = r.querySelector('#sm');
        if (a.length < 8) return msg(m, 'A senha precisa ter pelo menos 8 caracteres.', true); if (a !== b) return msg(m, 'As senhas não são iguais.', true);
        const {error} = await sb.auth.updateUser({password: a, data: {trocar_senha: false}}); if (error) return msg(m, 'Não foi possível salvar: ' + error.message, true); ok(); }; }));
  }

  function telaConsentimento() {
    const menor = perfil.papel === 'resp';
    return new Promise(ok => tela(`<h1>Seus dados</h1>
      <div class="bftermo"><p>O BASE FORTE guarda dados de saúde, alimentação, treino, sono, fotos de refeições e exames para o acompanhamento nutricional feito por <b>Diogo Trindade (CRN9 35762/P)</b>.</p>
      <ul><li>Os dados são usados só para o seu acompanhamento e ficam em servidor com acesso restrito.</li><li>Só você${menor ? ', o atleta' : ''} e o nutricionista veem as informações. ${menor ? 'O responsável vê um resumo mensal.' : ''}</li><li>Anotações clínicas e transcrições de consulta ficam só com o nutricionista.</li><li>Você pode pedir uma cópia ou a exclusão dos seus dados a qualquer momento pelo WhatsApp (32) 99126-0661, respeitado o prazo legal de guarda do prontuário.</li><li>A transcrição de consultas, quando usada, só acontece com a sua autorização no momento.</li></ul></div>
      <label class="bfchk"><input type="checkbox" id="ck"><span>${menor ? 'Sou o responsável legal pelo atleta e autorizo o tratamento dos dados dele para o acompanhamento nutricional.' : 'Li e autorizo o tratamento dos meus dados de saúde para o acompanhamento nutricional. Se eu tiver menos de 18 anos, meu responsável também autorizou.'}</span></label>
      <button class="pri" id="cb" disabled style="margin-top:12px;width:100%">Continuar</button><p class="bfmsg" id="cm" role="status"></p><button class="lnkb" id="csair">Sair</button>`, r => {
      r.querySelector('#ck').onchange = e => { r.querySelector('#cb').disabled = !e.target.checked; };
      r.querySelector('#csair').onclick = sair;
      r.querySelector('#cb').onclick = async () => { const {error} = await sb.rpc('registrar_consentimento'); if (error) return msg(r.querySelector('#cm'), 'Não foi possível registrar. Tente de novo.', true); ok(); }; }));
  }

  /* ---------- carregar ---------- */
  const est = o => { const m = {}; Object.keys(o).forEach(k => { if (k !== 'id' && o[k] !== undefined) m[k] = JSON.stringify(o[k]); }); return m; };
  async function carregar() {
    if (perfil.papel === 'nutri') {
      const [c, ps, pv] = await Promise.all([sb.from('consultorio').select('dados').eq('nutri_id', user.id).maybeSingle(), sb.from('pacientes').select('id,dados').order('id'), sb.from('pacientes_priv').select('id,dados')]);
      for (const r of [c, ps, pv]) if (r.error) throw r.error;
      const priv = Object.fromEntries((pv.data || []).map(r => [r.id, r.dados]));
      const base = c.data?.dados || {};
      const db = {v: 21, recomp: RECOMP, leads: [], agenda: [], alimentosProprios: [], exVid: {}, exProprios: [], ...base, nutri: {nome: perfil.nome || 'Nutricionista', crn: 'CRN9 35762/P', ...(base.nutri || {})}};
      snap.c = est(db);
      db.pacientes = (ps.data || []).map(r => { const p = {...r.dados, ...(priv[r.id] || {}), id: r.id}; snap.p[r.id] = est(p); return p; });
      BFR.db = db; BFR.ses = {role: 'nutri'};
    } else {
      const [r, pd] = await Promise.all([sb.from('pacientes').select('id,dados').eq('id', perfil.paciente_id).maybeSingle(), sb.rpc('dados_portal')]);
      if (r.error) throw r.error; if (!r.data) throw new Error('Cadastro do paciente não encontrado.');
      const p = {...r.data.dados, id: r.data.id}; snap.p[p.id] = est(p);
      BFR.db = {v: 21, recomp: RECOMP, leads: [], agenda: [], alimentosProprios: [], exVid: {}, exProprios: [], ...(pd.data || {}), pacientes: [p]};
      BFR.ses = {role: perfil.papel === 'resp' ? 'resp' : 'paciente', pid: p.id};
    }
    if (perfil.papel !== 'resp') await recuperarLocal();
  }

  /* ---------- salvar (só o que mudou) ---------- */
  BFR.save = () => { BFR.pendente = true; clearTimeout(timer); timer = setTimeout(flush, 700); guardarLocal(); return true; };
  BFR.salvarAgora = async () => { clearTimeout(timer); await flush(); return !BFR.pendente; };
  function diff(cur, old) { const patch = {}, rem = []; let n = 0; Object.keys(cur).forEach(k => { if (cur[k] !== old[k]) { patch[k] = JSON.parse(cur[k]); n++; } }); Object.keys(old).forEach(k => { if (!(k in cur)) { rem.push(k); n++; } }); return {patch, rem, n}; }
  const parte = (d, keys, dentro) => ({patch: Object.fromEntries(Object.entries(d.patch).filter(([k]) => keys.includes(k) === dentro)), rem: d.rem.filter(k => keys.includes(k) === dentro)});
  async function flush() {
    if (salvando) { denovo = true; return; }
    salvando = true; denovo = false; const db = BFR.db, nutri = perfil.papel === 'nutri', tarefas = [];
    try {
      if (nutri) { const cur = est(Object.fromEntries(Object.entries(db).filter(([k]) => k !== 'pacientes'))), d = diff(cur, snap.c);
        const pnNovas = peneirasPublicadas(cur, snap.c);
        if (d.n) tarefas.push(sb.rpc('salvar_consultorio', {p_patch: d.patch, p_remover: d.rem}).then(r => { if (r.error) throw r.error; snap.c = cur; if (pnNovas.length) avisarPeneiras(pnNovas); })); }
      const ids = new Set();
      for (const p of db.pacientes) { ids.add(p.id); if (perfil.papel === 'resp') continue; atualizarAgenda(p); const cur = est(p), old = snap.p[p.id] || {}, d = diff(cur, old); if (!d.n) continue;
        const pub = parte(d, PRIV, false), pri = parte(d, PRIV, true), novo = !snap.p[p.id];
        const avisar = nutri ? novidades(p, old) : [];
        tarefas.push((async () => {
          if (novo || Object.keys(pub.patch).length || pub.rem.length) { const r = await sb.rpc('salvar_paciente', {p_id: p.id, p_patch: nutri ? pub.patch : d.patch, p_remover: nutri ? pub.rem : []}); if (r.error) throw r.error; }
          if (avisar.length) notificarAgora(p, avisar);
          if (nutri && (Object.keys(pri.patch).length || pri.rem.length)) { const r = await sb.rpc('salvar_priv', {p_id: p.id, p_patch: pri.patch, p_remover: pri.rem}); if (r.error) throw r.error; }
          snap.p[p.id] = cur; })()); }
      if (nutri) Object.keys(snap.p).filter(id => !ids.has(id)).forEach(id => tarefas.push(sb.rpc('excluir_paciente', {p_id: id}).then(r => { if (r.error) throw r.error; delete snap.p[id]; })));
      const res = await Promise.allSettled(tarefas), falha = res.find(r => r.status === 'rejected');
      if (falha) throw falha.reason;
      erroSeq = 0; BFR.pendente = denovo; aviso(null); if (!BFR.pendente) { clearTimeout(lTimer); idb.del(LK()).catch(() => {}); }
    } catch (e) {
      erroSeq++; BFR.pendente = true; guardarLocal(); aviso(navigator.onLine ? 'Não foi possível salvar. Tentando de novo…' : 'Sem internet. As mudanças serão salvas quando a conexão voltar.');
      console.warn('BASE FORTE: erro ao salvar', e); clearTimeout(timer); timer = setTimeout(flush, Math.min(30000, 2000 * erroSeq));
    } finally { salvando = false; if (denovo) { clearTimeout(timer); timer = setTimeout(flush, 300); } }
  }
  window.addEventListener('online', () => BFR.pendente && flush());
  window.addEventListener('beforeunload', e => { if (BFR.pendente) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && BFR.pendente) { guardarLocal(0); flush(); } });
  window.addEventListener('pagehide', () => { if (BFR.pendente) guardarLocal(0); });

  /* ---------- cópia no aparelho do que ainda não chegou ao servidor (queda de luz, internet, página fechada) ---------- */
  const LK = () => 'bf-pend-' + (user ? user.id : 'x');
  const idb = (() => { let pr; const abre = () => pr = pr || new Promise((ok, no) => { const r = indexedDB.open('baseforte', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const tx = (m, f) => abre().then(db => new Promise((ok, no) => { const t = db.transaction('kv', m), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }));
    return {get: k => tx('readonly', st => st.get(k)), set: (k, v) => tx('readwrite', st => st.put(v, k)), del: k => tx('readwrite', st => st.delete(k))}; })();
  let lTimer = null;
  function pendentes() { const db = BFR.db, nutri = perfil.papel === 'nutri', out = {t: Date.now(), p: {}, del: []};
    if (nutri) { const d = diff(est(Object.fromEntries(Object.entries(db).filter(([k]) => k !== 'pacientes'))), snap.c); if (d.n) out.c = {patch: d.patch, rem: d.rem}; }
    const ids = new Set(); for (const p of db.pacientes) { ids.add(p.id); if (perfil.papel === 'resp') continue; const d = diff(est(p), snap.p[p.id] || {}); if (d.n) out.p[p.id] = {patch: d.patch, rem: d.rem, novo: !snap.p[p.id]}; }
    if (nutri) out.del = Object.keys(snap.p).filter(id => !ids.has(id));
    return (out.c || Object.keys(out.p).length || out.del.length) ? out : null; }
  function guardarLocal(ms = 400) { clearTimeout(lTimer); lTimer = setTimeout(() => { try { if (!BFR.db || !perfil) return; const x = BFR.pendente ? pendentes() : null; (x ? idb.set(LK(), x) : idb.del(LK())).catch(e => console.warn('BASE FORTE: cópia local', e)); } catch (e) { console.warn('BASE FORTE: cópia local', e); } }, ms); }
  async function recuperarLocal() { let x; try { x = await idb.get(LK()); } catch (e) { return; } if (!x || Date.now() - x.t > 14 * 864e5) return;
    const db = BFR.db, nutri = perfil.papel === 'nutri'; let n = 0;
    if (x.c && nutri) { Object.assign(db, x.c.patch); x.c.rem.forEach(k => k !== 'pacientes' && delete db[k]); n++; }
    for (const [id, d] of Object.entries(x.p || {})) { let p = db.pacientes.find(q => q.id === id); if (!p) { if (!d.novo || !nutri) continue; p = {id}; db.pacientes.push(p); } Object.assign(p, d.patch); d.rem.forEach(k => delete p[k]); n++; }
    if (nutri) (x.del || []).forEach(id => { const i = db.pacientes.findIndex(q => q.id === id); if (i >= 0) { db.pacientes.splice(i, 1); n++; } });
    if (n) BFR.recuperado = true; }
  /* rascunhos de formulários (pequenos): ficam no aparelho */
  const RK = () => 'bf-rasc-' + (user ? user.id : 'x');
  BFR.rascLer = () => { try { return JSON.parse(localStorage.getItem(RK()) || '{}'); } catch (e) { return {}; } };
  BFR.rascGravar = o => { try { localStorage.setItem(RK(), JSON.stringify(o)); } catch (e) { console.warn('BASE FORTE: rascunho', e); } };
  function aviso(t) { let el = document.getElementById('bfsync'); if (!t) { el && el.remove(); return; } if (!el) { el = document.createElement('div'); el.id = 'bfsync'; el.setAttribute('role', 'status'); document.body.appendChild(el); } el.textContent = t; }

  // agenda de lembretes: recalcula quando o paciente mudou ou quando faltam menos de 7 dias programados
  const semAgenda = o => { const {pushAgenda, ...r} = o; return JSON.stringify(r); }, agSnap = {};
  function atualizarAgenda(p) {
    if (typeof window.agendaPush !== 'function') return;
    const base = semAgenda(p), ag = p.pushAgenda || [], fim = ag.length ? Date.parse(ag[ag.length - 1].t) : 0;
    if (agSnap[p.id] === base && fim > Date.now() + 7 * 864e5) return;
    agSnap[p.id] = base; try { p.pushAgenda = window.agendaPush(p); } catch (e) { console.warn('agenda', e); }
  }

  // o que o nutricionista acabou de mandar (questionário, recordatório ou aviso) vira notificação na hora
  function novidades(p, old) {
    const hj = new Date(); hj.setMinutes(hj.getMinutes() - hj.getTimezoneOffset()); const hoje = hj.toISOString().slice(0, 10), ant = k => { try { return JSON.parse(old[k] || '[]').map(x => JSON.stringify(x)); } catch (e) { return []; } }, out = [];
    const fr = new Set(ant('formReq')); (p.formReq || []).filter(x => !fr.has(JSON.stringify(x)) && x.d <= hoje).forEach(x => out.push({ti: 'Novo questionário: ' + window.nomeForm?.(x.fid), co: 'Responda no app. Leva menos de 2 minutos.', url: '#portal-form-' + x.fid}));
    const rr = new Set(ant('recReq')); (p.recReq || []).filter(x => !rr.has(JSON.stringify(x)) && !x.feito && x.d <= hoje).forEach(x => out.push({ti: 'Novo registro: ' + window.nomeRec?.(x.tipo), co: 'Preencha no app quando puder.', url: '#portal-rec-' + x.id}));
    const av = new Set(ant('avisos')); (p.avisos || []).filter(x => !av.has(JSON.stringify(x)) && !x.lido && !(old.avisos || '').includes(JSON.stringify(x.id))).forEach(x => out.push({ti: 'Mensagem do seu nutricionista', co: String(x.t || '').slice(0, 140), url: '#portal-hoje'}));
    try { const pc = p.proxConsulta, oc = old.proxConsulta ? JSON.parse(old.proxConsulta) : null, fmt = c => { const [a, m, d] = c.d.split('-'); return `${d}/${m}${c.h ? ' às ' + c.h : ''}`; };
      if (pc && pc.d >= hoje && (!oc || oc.d !== pc.d || oc.h !== pc.h)) out.unshift({ti: oc && oc.d >= hoje ? 'Consulta remarcada' : 'Consulta agendada', co: `${pc.tipo || 'Consulta'} no dia ${fmt(pc)}${pc.online ? ', online' : ', presencial'}. No dia, confirme a presença pelo app.`, url: '#portal-hoje'});
      else if (!pc && oc && oc.d >= hoje) out.unshift({ti: 'Consulta desmarcada', co: `A consulta do dia ${fmt(oc)} foi desmarcada. Qualquer dúvida, me chame no WhatsApp.`, url: '#portal-hoje'});
    } catch (e) { console.warn(e); }
    return out.slice(0, 10);
  }
  /* peneira publicada agora (não estava publicada no último salvamento): avisa no celular quem é da categoria */
  function peneirasPublicadas(cur, old) {
    if (!old || old.peneiras === undefined || !cur.peneiras) return [];
    const ler = t => { try { return JSON.parse(t || '[]'); } catch (e) { return []; } }, antes = new Set(ler(old.peneiras).filter(x => !x.rasc).map(x => x.id));
    return ler(cur.peneiras).filter(x => !x.rasc && !antes.has(x.id)); }
  async function avisarPeneiras(lista) {
    if (typeof window.pnAvisos !== 'function') return; const env = window.pnAvisos(lista); if (!env.length) { toast('Peneira publicada. Nenhum paciente ativo é da categoria.'); return; }
    let ok = 0, cel = 0; await Promise.all(env.map(async ({p, itens}) => { try { const {data, error} = await sb.functions.invoke('lembretes', {body: {acao: 'agora', paciente_id: p.id, itens}}); if (!error && !data?.erro) { ok++; if (data.aparelhos) cel++; } } catch (e) { console.warn(e); } }));
    toast(`Peneira publicada. Aviso enviado para ${cel} paciente${cel === 1 ? '' : 's'} com o app no celular${ok - cel > 0 ? ` (${ok - cel} ainda sem lembretes ativados; veem no app)` : ''}.`); }
  async function notificarAgora(p, itens) {
    try { const {data, error} = await sb.functions.invoke('lembretes', {body: {acao: 'agora', paciente_id: p.id, itens}});
      const nome = (p.nome || '').split(' ')[0];
      toast(error || data?.erro ? 'Salvo no app, mas a notificação não foi enviada.' : data.aparelhos ? `Notificação enviada para o celular de ${nome}.` : `Salvo no app. ${nome} ainda não ativou os lembretes no celular.`);
    } catch (e) { console.warn(e); } }
  let toastT; function toast(t) { aviso(t); clearTimeout(toastT); toastT = setTimeout(() => aviso(null), 4500); }
  BFR.toast = t => { aviso(t); clearTimeout(toastT); toastT = setTimeout(() => aviso(null), 9000); };

  /* ---------- lembretes no celular ---------- */
  const b64u = s => { const pad = '='.repeat((4 - s.length % 4) % 4), b = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent), instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  BFR.pushCard = async (el, p) => {
    if (!el || perfil?.papel !== 'paciente') return;
    const card = (h) => { el.innerHTML = `<div class="card acaolink bfpush">${h}</div>`; };
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      if (ehIOS() && !instalado()) card('<span><b>Receba lembretes no iPhone</b><span class="note">Toque em compartilhar e em "Adicionar à Tela de Início". Depois abra o app pelo ícone e ative os lembretes.</span></span>');
      return; }
    if (Notification.permission === 'denied') { card('<span><b>Lembretes bloqueados</b><span class="note">Libere as notificações deste site nas configurações do navegador para receber os lembretes.</span></span>'); return; }
    let reg; try { reg = await navigator.serviceWorker.ready; } catch (e) { return; }
    const sub = await reg.pushManager.getSubscription();
    if (sub && Notification.permission === 'granted') { sb.rpc('salvar_push', {p_sub: sub.toJSON(), p_aparelho: navigator.userAgent}); el.innerHTML = ''; return; }
    card('<span><b>Ative os lembretes</b><span class="note">Receba no celular os avisos de questionários, treino, água e metas.</span></span><button class="sm pri" id="bfpushb">Ativar</button>');
    el.querySelector('#bfpushb').onclick = async e => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Ativando…';
      try { const perm = await Notification.requestPermission(); if (perm !== 'granted') { card('<span><b>Lembretes não ativados</b><span class="note">Você pode ativar depois nas configurações do navegador.</span></span>'); return; }
        const {data, error} = await sb.functions.invoke('lembretes', {body: {acao: 'chave'}}); if (error || !data?.chave) throw new Error('sem chave');
        const s = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64u(data.chave)});
        const r = await sb.rpc('salvar_push', {p_sub: s.toJSON(), p_aparelho: navigator.userAgent}); if (r.error) throw r.error;
        card('<span><b>Lembretes ativados ✓</b><span class="note">Você vai receber os avisos neste celular.</span></span>'); setTimeout(() => { el.innerHTML = ''; }, 4000);
      } catch (er) { console.warn(er); b.disabled = false; b.textContent = 'Tentar de novo'; } };
  };
  BFR.notifCard = async (p, el) => {
    if (!el) return; const N = {bem: true, metas: true, forms: true, treino: true, agua: true, semana: true, peneiras: true, ...(p.notif || {})}, cats = window.NOTIF_CAT || [];
    const {data: subs} = await sb.from('push_subs').select('aparelho,criado_em').eq('paciente_id', p.id);
    const prox = (typeof window.agendaPush === 'function' ? window.agendaPush(p) : []).slice(0, 4), pend = typeof window.pendHoje === 'function' ? window.pendHoje(p) : [];
    const tel = String(p.responsavel?.tel || p.tel || '').replace(/\D/g, ''), nome = (p.nome || '').split(' ')[0];
    const msgW = `Oi, ${nome}! Passando para lembrar do que falta no app BASE FORTE hoje:\n${pend.slice(0, 6).map(x => '• ' + x).join('\n')}\n\nLeva poucos minutos. Qualquer dúvida, me chama!`;
    const disp = a => /iphone|ipad/i.test(a || '') ? 'iPhone' : /android/i.test(a || '') ? 'Android' : 'computador';
    el.innerHTML = `<h3>Lembretes no celular</h3><p class="note" style="margin-top:0">${subs?.length ? `Ativos em ${subs.length} aparelho${subs.length > 1 ? 's' : ''}: ${subs.map(s => disp(s.aparelho)).join(', ')}.` : `${esc(nome)} ainda não ativou os lembretes. O botão aparece na tela Hoje do app.`}</p>
      <div class="bfnotif">${cats.map(([k, n]) => `<label class="bfchk"><input type="checkbox" data-nf="${k}" ${N[k] ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div>
      ${prox.length ? `<p class="note" style="margin:12px 0 4px"><b>Próximos:</b> ${prox.map(x => `${new Date(x.t).toLocaleString('pt-BR', {weekday: 'short', hour: '2-digit', minute: '2-digit'})} · ${esc(x.ti)}`).join('<br>')}</p>` : ''}
      <div class="row" style="margin-top:12px">${subs?.length ? '<button class="sm" id="bfteste">Enviar teste</button>' : ''}${tel && pend.length ? `<a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/55${tel}?text=${encodeURIComponent(msgW)}">Lembrar pelo WhatsApp (${pend.length})</a>` : ''}</div><p class="note" id="bftm" role="status"></p>`;
    el.querySelectorAll('[data-nf]').forEach(i => i.onchange = () => { p.notif = {...N, ...(p.notif || {}), [i.dataset.nf]: i.checked}; BFR.save(); });
    const t = el.querySelector('#bfteste'); t && (t.onclick = async () => { t.disabled = true; const {data, error} = await sb.functions.invoke('lembretes', {body: {acao: 'teste', paciente_id: p.id}}); t.disabled = false;
      el.querySelector('#bftm').textContent = error ? 'Não foi possível enviar.' : data?.erro ? data.erro : `Teste enviado para ${data.aparelhos} aparelho${data.aparelhos === 1 ? '' : 's'}.`; });
  };

  /* ---------- tempo real ---------- */
  let rerender = null; const SILENCIO = ['pushAgenda'];
  function aplicarRemoto(row, tipo) {
    const db = BFR.db; if (!db) return;
    if (tipo === 'DELETE') { const id = row?.id; if (id && perfil.papel === 'nutri') { db.pacientes = db.pacientes.filter(p => p.id !== id); delete snap.p[id]; agendarRender(); } return; }
    if (!row?.id) return; let p = db.pacientes.find(x => x.id === row.id), mudou = false;
    if (!p) { if (perfil.papel !== 'nutri') return; p = {id: row.id}; db.pacientes.push(p); snap.p[row.id] = {}; }
    const old = snap.p[row.id] || {};
    Object.entries(row.dados || {}).forEach(([k, v]) => { if (PRIV.includes(k)) return; const s = JSON.stringify(v), local = p[k] === undefined ? undefined : JSON.stringify(p[k]);
      if (s !== old[k] && local === old[k]) { p[k] = v; old[k] = s; if (!SILENCIO.includes(k)) mudou = true; } });
    snap.p[row.id] = old; if (mudou) agendarRender();
  }
  function agendarRender() { clearTimeout(rerender); rerender = setTimeout(() => { const ae = document.activeElement; if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) || document.querySelector('.modal')) { ae && ae.addEventListener('blur', agendarRender, {once: true}); return; } typeof render === 'function' && render(); }, 400); }
  function ouvir() { try { sb.channel('bf-pacientes').on('postgres_changes', {event: '*', schema: 'public', table: 'pacientes'}, pl => aplicarRemoto(pl.eventType === 'DELETE' ? pl.old : pl.new, pl.eventType)).subscribe(); } catch (e) { console.warn(e); } }

  /* ---------- IA, ditado e downloads (substituem os recursos do protótipo) ---------- */
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok({tipo: blob.type || 'image/jpeg', base64: String(r.result).split(',')[1]}); r.onerror = no; r.readAsDataURL(blob); });
  function ditado() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return null;
    const d = {onPartial: null, onFinal: null, onState: null}; let rec = null, ativo = false;
    d.start = () => { ativo = true; const novo = () => { rec = new SR(); rec.lang = 'pt-BR'; rec.continuous = true; rec.interimResults = true;
      rec.onresult = e => { let parc = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) d.onFinal && d.onFinal({text: r[0].transcript.trim()}); else parc += r[0].transcript; } d.onPartial && d.onPartial({text: parc}); };
      rec.onerror = e => { if (['not-allowed', 'service-not-allowed'].includes(e.error)) { ativo = false; d.onState && d.onState({state: 'error', reason: 'not_granted'}); } };
      rec.onend = () => { if (ativo) { try { novo(); } catch (e) {} } else d.onState && d.onState({state: 'stopped'}); };
      rec.start(); }; novo(); d.onState && d.onState({state: 'listening'}); };
    d.stop = async () => { ativo = false; try { rec && rec.stop(); } catch (e) {} };
    return d;
  }
  async function erroFn(error) { try { const j = await error.context.json(); return j.erro || error.message; } catch (e) { return error.message || 'Erro'; } }
  window.claude = {use: async nome => {
    if (nome === 'downloads') return {save: async ({filename, data}) => { const tipo = /\.pdf$/i.test(filename) ? 'application/pdf' : /\.png$/i.test(filename) ? 'image/png' : 'application/octet-stream';
      const url = URL.createObjectURL(new Blob([data], {type: tipo})), a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000); }};
    if (nome === 'sample') { if (perfil?.papel !== 'nutri') return null; return async (prompt, o = {}) => {
      const imagens = await Promise.all((o.images || []).map(b64)), {data, error} = await sb.functions.invoke('ia', {body: {prompt, imagens, nivel: o.modelTier || 'default'}});
      if (error) throw new Error(await erroFn(error)); if (data?.erro) throw new Error(data.erro); return {text: data.text}; }; }
    if (nome === 'dictation') return ditado();
    return null; }};

  /* ---------- acesso de pacientes (aba Gestão) ---------- */
  async function chamarAcesso(body) { const {data, error} = await sb.functions.invoke('acesso', {body}); if (error) return {erro: await erroFn(error)}; return data || {erro: 'Sem resposta.'}; }
  BFR.acessoCard = async (p, el, auto) => {
    if (!el) return; const tel = String(p.responsavel?.tel || p.tel || '').replace(/\D/g, ''), menor = p.nasc && (Date.now() - new Date(p.nasc)) / 3.156e10 < 18;
    const ck = p.id + (p.email || '') + (p.responsavel?.email || ''), cache = (BFR.acCache = BFR.acCache || {})[ck];
    if (!cache || Date.now() - cache.t > 300000) el.innerHTML = '<h3>Acesso ao app</h3><p class="note">Consultando…</p>';
    const pap = [['paciente', p.nome, p.email || ''], ...(p.responsavel?.nome || menor ? [['resp', p.responsavel?.nome || 'Responsável', p.responsavel?.email || '']] : [])];
    let st; if (cache && Date.now() - cache.t < 300000) st = cache.st; else {
    if (BFR.pendente && !(await BFR.salvarAgora())) { el.innerHTML = '<h3>Acesso ao app</h3><p class="note">Salvando o paciente… tente de novo em instantes.</p>'; return; }
    st = await Promise.all(pap.map(([papel]) => chamarAcesso({acao: 'status', paciente_id: p.id, papel})));
    if (!st.some(x => x.erro)) BFR.acCache[ck] = {t: Date.now(), st}; }
    if (!el.isConnected) return;
    const link = location.origin + location.pathname;
    const bloco = ([papel, nome, email], s) => `<div class="bfac" data-pap="${papel}"><b>${papel === 'resp' ? 'Responsável' : 'Paciente'}: ${esc(nome)}</b>
      ${s.erro ? `<p class="note">${esc(s.erro)}</p>` : s.tem ? `<p class="note">Login: ${esc(s.email)} · ${s.ultimo ? 'último acesso ' + new Date(s.ultimo).toLocaleDateString('pt-BR') : 'ainda não entrou'}</p><div class="row"><button class="sm" data-ac="senha">Gerar nova senha</button><button class="sm ghost danger" data-ac="remover">Remover acesso</button></div>`
        : `<div class="row"><input type="email" placeholder="E-mail de login" value="${esc(email)}" aria-label="E-mail de login" style="flex:1;min-width:180px"><button class="sm pri" data-ac="criar">Criar acesso</button></div>`}<div class="bfcred"></div></div>`;
    el.innerHTML = `<h3>Acesso ao app</h3><p class="note">Cada um entra com o próprio login. A senha provisória vai pelo WhatsApp e é trocada no primeiro acesso.</p>${pap.map((x, i) => bloco(x, st[i])).join('')}
      <div class="lock"><span>${esc(p.nome.split(' ')[0])} vê só os próprios dados. Lista de pacientes, CRM, agenda, financeiro, anotações e transcrições ficam só com você.</span></div>`;
    el.querySelectorAll('.bfac').forEach(box => { const papel = box.dataset.pap, nome = pap.find(x => x[0] === papel)[1];
      box.querySelectorAll('[data-ac]').forEach(b => b.onclick = async () => { const ac = b.dataset.ac, out = box.querySelector('.bfcred');
        if (ac === 'remover' && !b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Confirmar: remover acesso'; return; }
        const email = box.querySelector('input[type=email]')?.value.trim(); b.disabled = true; out.innerHTML = '<p class="note">Aguarde…</p>';
        const r = await chamarAcesso({acao: ac, paciente_id: p.id, papel, email, nome}); b.disabled = false;
        if (r.erro) { out.innerHTML = `<p class="note" style="color:var(--r)">${esc(r.erro)}</p>`; return; }
        if (ac === 'criar') { if (papel === 'paciente') p.email = r.email; else p.responsavel = {...(p.responsavel || {}), nome, email: r.email}; BFR.save(); }
        if (BFR.acCache) BFR.acCache = {};
        if (ac === 'remover') { BFR.acessoCard(p, el); return; }
        if (ac === 'criar') { const rw = box.querySelector('.row'); rw && rw.replaceWith(Object.assign(document.createElement('p'), {className: 'note', textContent: 'Login criado: ' + r.email})); }
        const txt = `Olá, ${nome.split(' ')[0]}! Seu acesso ao app BASE FORTE:\n${link}\n\nE-mail: ${r.email}\nSenha provisória: ${r.senha}\n\nNo primeiro acesso você cria a sua senha.${(p.recReq || []).some(q => q.tipo === 'r3d' && !q.feito) ? '\n\nAssim que entrar, preencha o Registro alimentar de 3 dias: anote tudo o que comer em 2 dias de semana e 1 dia de fim de semana. Ele já está na tela inicial do app.' : ''} Para instalar no celular, abra o link no Chrome (Android) ou no Safari (iPhone) e toque em "Adicionar à tela inicial".`;
        out.innerHTML = `<div class="bfcredbox"><p style="margin:0 0 6px"><b>Senha provisória:</b> <code>${esc(r.senha)}</code></p><p class="note" style="margin:0 0 8px">Ela não aparece de novo. Envie agora:</p><div class="row">${tel ? `<a class="btn pri sm" target="_blank" rel="noopener" href="https://wa.me/55${tel}?text=${encodeURIComponent(txt)}">Enviar pelo WhatsApp</a>` : ''}<button class="sm" data-cp>Copiar mensagem</button></div></div>`;
        out.querySelector('[data-cp]').onclick = async e => { try { await navigator.clipboard.writeText(txt); e.target.textContent = 'Copiada'; } catch (er) { e.target.textContent = 'Não foi possível copiar'; } }; }); });
    if (auto) el.querySelector('.bfac[data-pap="paciente"] [data-ac="criar"]')?.click();
  };

  /* ---------- sair ---------- */
  async function sair() { if (BFR.pendente) await BFR.salvarAgora(); await sb.auth.signOut(); location.hash = ''; location.reload(); }
  BFR.sair = sair;
  BFR.backup = () => { const d = new Date().toISOString().slice(0, 10), url = URL.createObjectURL(new Blob([JSON.stringify(BFR.db)], {type: 'application/json'})), x = document.createElement('a'); x.href = url; x.download = `baseforte-backup-${d}.json`; document.body.appendChild(x); x.click(); setTimeout(() => { URL.revokeObjectURL(url); x.remove(); }, 4000); };
  BFR.trocarSenha = async () => { await telaSenha(false); location.reload(); };

  /* ---------- início ---------- */
  async function iniciar() {
    if (iniciado) return;
    const {data: {session}} = await sb.auth.getSession(); if (!session) return telaLogin();
    user = session.user;
    if (['recovery', 'invite'].includes(LINK_TIPO)) { await telaSenha(LINK_TIPO === 'invite'); history.replaceState(null, '', location.pathname); }
    const {data: pf, error} = await sb.from('perfis').select('*').eq('id', user.id).maybeSingle();
    if (error || !pf) { tela(`<h1>Acesso não liberado</h1><p class="note">Seu login existe, mas ainda não está ligado a um cadastro. Fale com o nutricionista.</p><button class="pri" id="xs">Sair</button>`, r => r.querySelector('#xs').onclick = sair); return; }
    perfil = BFR.perfil = pf;
    if (user.user_metadata?.trocar_senha) await telaSenha(true);
    if (pf.papel !== 'nutri' && !pf.consentimento) await telaConsentimento();
    tela('<p class="note">Carregando…</p>');
    try { await carregar(); } catch (e) { tela(`<h1>Não foi possível carregar</h1><p class="note">${esc(e.message || e)}</p><button class="pri" id="xr">Tentar de novo</button>`, r => r.querySelector('#xr').onclick = () => location.reload()); return; }
    iniciado = true;
    const h = location.hash.slice(1); if (BFR.ses.role === 'resp') location.hash = 'pais'; else if (BFR.ses.role === 'paciente' && !h.startsWith('portal')) location.hash = 'portal-hoje'; else if (BFR.ses.role === 'nutri' && (!h || h.startsWith('portal') || h === 'pais')) location.hash = 'painel';
    $r().innerHTML = ''; const src = document.getElementById('bfapp'), s = document.createElement('script'); s.textContent = src.textContent; document.body.appendChild(s);
    ouvir();
    if (BFR.recuperado) { BFR.save(); const t = document.createElement('div'); t.id = 'bfrec'; t.setAttribute('role', 'status'); t.textContent = 'Recuperamos alterações que ainda não tinham sido salvas (a internet, a energia ou a página caiu). Já estão sendo salvas.'; document.body.appendChild(t); setTimeout(() => t.remove(), 9000); }
    setTimeout(() => BFR.save(), 4000);
  }
  const LINK_TIPO = new URLSearchParams(location.hash.slice(1)).get('type');
  async function boot() {
    if (!CFG.url || !CFG.anonKey || /COLE_AQUI/.test(CFG.url + CFG.anonKey)) return telaConfig();
    if (!window.supabase?.createClient) { tela('<h1>Sem conexão</h1><p class="note">Não foi possível carregar o sistema. Confira a internet e tente de novo.</p>'); return; }
    sb = BFR.sb = window.supabase.createClient(CFG.url, CFG.anonKey, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}});
    sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && iniciado) location.reload(); });
    iniciar();
  }
  /* ---------- versão nova: recarrega sozinho quando for seguro ---------- */
  const VERSAO = document.querySelector('meta[name=bf-versao]')?.content;
  async function checarVersao() {
    if (!VERSAO || document.visibilityState !== 'visible') return;
    try { const v = (await (await fetch('versao.txt?t=' + Date.now(), {cache: 'no-store'})).text()).trim();
      if (!v || v === VERSAO) return;
      const ae = document.activeElement, ocupado = document.querySelector('.modal') || (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName));
      if (ocupado) return; if (BFR.pendente && !(await BFR.salvarAgora())) return;
      location.reload(); } catch (e) {} }
  document.addEventListener('visibilitychange', checarVersao); setInterval(checarVersao, 5 * 60 * 1000);
  if ('serviceWorker' in navigator && location.protocol === 'https:') window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
})();
