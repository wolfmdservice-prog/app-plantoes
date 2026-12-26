// Tela principal: resumo do mês, calendário com faixas DIA/NOITE e legenda.

import { store, salvarPlantao, servicoPorId, excluirPlantao, tirarPeriodo, unirNasDatas, textoUniao } from '../store.js';
import { resumoMes, lotes, faixaDoPlantao, contaNoTotal, mapaServicos, contarPlantoes, eh6h, horarioDoPeriodo } from '../calculos.js';
import { nomeFeriado } from '../feriados.js';
import { parseData, ymd, inicioSemana, difDias, diasNoMes, somaDias, somaMesChave, chaveMes, SEMANA_CURTA, MESES, reais, reaisCurto, esc, dataBR, somaHoras } from '../util.js';
import { ICONES, CIRCUITO, bolinha, barraInferior, aviso } from '../ui.js';

// Serviço usado no toque longo: o escolhido na faixa LANÇAMENTO RÁPIDO,
// ou o último usado, ou o primeiro ativo.
function servicoRapido(st) {
  const ok = (id) => { const x = id && servicoPorId(st, id); return x && x.ativo !== false ? x : null; };
  return ok(st.ajustes.rapidoServico) || ok(st.ajustes.ultimoServico) || st.servicos.find((x) => x.ativo !== false) || null;
}

// Modo EXCLUIR da faixa rápida: vale só enquanto o app está aberto, neste aparelho
// (não sincroniza, para outro aparelho não abrir já excluindo).
let modoExcluir = false;

function mesDaRota(ctx) {
  return /^\d{4}-\d{2}$/.test(ctx.rota.arg) ? ctx.rota.arg : ctx.mesAtual;
}

export function blocoResumo(r, titulo, modo = 'bruto') {
  const a = r.aReceber;
  const [int, dec] = reais(a.total).split(',');
  const pedaco = (v, cor) => (v > 0 ? `<span style="flex:${v};background:${cor}"></span>` : '');
  const barra = a.total > 0
    ? pedaco(a.recebido, 'var(--verde)') + pedaco(a.vencido, 'var(--erro)') + pedaco(a.previsto, 'var(--trilha2)')
    : '<span style="flex:1;background:var(--trilha)"></span>';
  return `<section class="chip" aria-label="${esc(titulo)}">
    <div class="pinos" aria-hidden="true"></div>
    <div class="borda"><div class="miolo">
      <div style="display:flex;justify-content:space-between"><span class="rotulo">${esc(titulo)}</span><span class="rotulo">${modo === 'liquido' ? 'LÍQUIDO' : 'BRUTO'}</span></div>
      <div class="total">${esc(int)}<small>,${esc(dec)}</small></div>
      <div class="barra" aria-hidden="true">${barra}</div>
      <div class="legendas">
        <span>${reaisCurto(a.recebido)} recebido</span>
        ${a.vencido > 0 ? `<span class="venc">${reaisCurto(a.vencido)} vencido</span>` : ''}
        <span>${reaisCurto(a.previsto)} previsto</span>
      </div>
      <div class="tracejado" aria-hidden="true"></div>
      <div class="trio">
        <div><span class="rotulo">PRODUZIDO</span><b>${reaisCurto(r.produzido)}</b></div>
        <div><span class="rotulo">PLANTÕES</span><b>${r.plantoes}</b></div>
        <div><span class="rotulo">HORAS</span><b>${Number(r.horas.toFixed(1)).toLocaleString('pt-BR')} h</b></div>
      </div>
    </div></div>
    <div class="pinos" aria-hidden="true"></div>
  </section>`;
}

// Cada item: { cor, meia } — meia: 'a' (6 h que começa no início do período, metade esquerda)
// ou 'b' (6 h que começa depois, metade direita); sem meia, círculo inteiro.
function bolinhasFaixa(lista) {
  const max = 3;
  const vis = lista.slice(0, max).map((c) => (c.meia
    ? `<span class="bol meia${c.meia === 'b' ? ' m2' : ''}" style="color:${esc(c.cor)}"></span>`
    : bolinha(c.cor))).join('');
  return vis + (lista.length > max ? `<span class="mais">+${lista.length - max}</span>` : '');
}

export function render(ctx) {
  const { st } = ctx;
  const chave = mesDaRota(ctx);
  const [y, m] = chave.split('-').map(Number);
  const primeiro = ymd(y, m, 1);
  const semanaComeca = Number(st.ajustes.semanaComeca) || 0;
  const inicio = inicioSemana(primeiro, semanaComeca);
  const semanas = Math.ceil((difDias(inicio, primeiro) + diasNoMes(y, m)) / 7);

  const ocultos = new Set(st.ajustes.ocultos || []);
  const servs = mapaServicos(st);
  const porDia = new Map();
  for (const p of st.plantoes) {
    if (!contaNoTotal(p) || ocultos.has(p.servicoId)) continue;
    if (!porDia.has(p.data)) porDia.set(p.data, []);
    porDia.get(p.data).push(p);
  }
  const diasPagamento = new Set(lotes(st, ctx.hoje).filter((l) => !ocultos.has(l.servicoId)).map((l) => l.data));

  const cab = [];
  for (let i = 0; i < 7; i++) cab.push(`<span>${SEMANA_CURTA[(semanaComeca + i) % 7]}</span>`);

  const celulas = [];
  for (let i = 0; i < semanas * 7; i++) {
    const d = somaDias(inicio, i);
    const { d: num } = parseData(d);
    const fora = chaveMes(d) !== chave;
    const lista = (porDia.get(d) || []).slice().sort((a, b) => (a.inicio || '').localeCompare(b.inicio || ''));
    const dia = [], noite = [];
    let cor24 = null;
    for (const p of lista) {
      const cor = (servs.get(p.servicoId) || {}).cor || '#8FB8A5';
      const f = faixaDoPlantao(p, st.ajustes);
      const meia = eh6h(p) ? (p.inicio === horarioDoPeriodo(p.periodo, st.ajustes).inicio ? 'a' : 'b') : null;
      const item = { cor, meia };
      if (f === '24h') { dia.push(item); noite.push(item); cor24 = cor24 || cor; }
      else if (f === 'dia') dia.push(item);
      else noite.push(item);
    }
    const fer = nomeFeriado(d, st.feriadosExtras);
    const pg = diasPagamento.has(d);
    const cal = lista.some((p) => p.calote);
    const descr = [`${num} de ${MESES[parseData(d).m - 1]}`];
    const nPl = contarPlantoes(lista.filter(contaNoTotal));
    if (nPl) descr.push(`${nPl} ${nPl === 1 ? 'plantão' : 'plantões'}`);
    if (fer) descr.push(`feriado: ${fer}`);
    if (pg) descr.push('dia de pagamento');
    if (cal) descr.push('calote');
    if (d === ctx.hoje) descr.push('hoje');
    celulas.push(`<a class="dia${fora ? ' fora' : ''}${d === ctx.hoje ? ' hoje' : ''}" href="#dia-${d}" data-data="${d}" aria-label="${esc(descr.join(', '))}">
      <span class="num"><span class="${fer ? 'fer' : ''}">${num}</span>${pg || cal ? `<span class="marcas">${cal ? `<span class="cal">${ICONES.caloteMini}</span>` : ''}${pg ? '<span class="pg">$</span>' : ''}</span>` : ''}</span>
      <span class="faixa d" data-faixa="dia">${bolinhasFaixa(dia)}<span class="ic">${ICONES.solMini}</span></span>
      <span class="faixa n" data-faixa="noite">${bolinhasFaixa(noite)}<span class="ic">${ICONES.luaMini}</span></span>
      ${cor24 ? `<span class="liga" style="left:8px;background:${esc(cor24)}" aria-hidden="true"></span>` : ''}
    </a>`);
  }

  const ativos = st.servicos.filter((s) => s.ativo !== false);
  const legenda = ativos.map((s) => `<button type="button" class="serv-chip" data-alternar="${esc(s.id)}" aria-pressed="${!ocultos.has(s.id)}">
      ${bolinha(s.cor)}<b>${esc(s.sigla || '?')}</b><span class="sec">${esc(s.nome)}</span></button>`).join('');

  const sr = servicoRapido(st);
  const contaSigla = new Map();
  for (const s of ativos) contaSigla.set(s.sigla || '?', (contaSigla.get(s.sigla || '?') || 0) + 1);
  const nomeChip = (s) => (contaSigla.get(s.sigla || '?') > 1 ? `<span class="sec">${esc(s.nome)}</span>` : '');
  const ocultosAtivos = ativos.filter((s) => ocultos.has(s.id));
  const avisoOculto = ocultosAtivos.length ? `<div class="aviso amarelo oculto-aviso">
      <span>Escondido no calendário: ${ocultosAtivos.map((s) => esc(s.nome)).join(', ')}. Os plantões continuam salvos.</span>
      <button type="button" class="btn sec2 peq" data-mostrar-todos>MOSTRAR</button></div>` : '';
  const rp = ['faixa', 'faixa6', '24h'].includes(st.ajustes.rapidoPeriodo) ? st.ajustes.rapidoPeriodo : 'faixa';
  const p24 = rp === '24h';
  const rapido = sr ? `<section class="rapido${modoExcluir ? ' excluindo' : ''}" aria-label="Lançamento rápido">
      <span class="rotulo">${modoExcluir ? 'TOQUE LONGO EXCLUI' : 'TOQUE LONGO LANÇA'}</span>
      <div class="servs" role="radiogroup" aria-label="O que o toque longo faz">${ativos.map((s) => `<button type="button" class="serv-chip" role="radio" data-rapido="${esc(s.id)}" aria-checked="${!modoExcluir && s.id === sr.id}">
        ${bolinha(s.cor)}<b>${esc(s.sigla || '?')}</b>${nomeChip(s)}${ocultos.has(s.id) ? '<span class="sec">(escondido)</span>' : ''}</button>`).join('')}<button type="button" class="serv-chip chip-excluir" role="radio" data-rapido-excluir aria-checked="${modoExcluir}">${ICONES.lixo}<b>EXCLUIR</b></button></div>
      ${modoExcluir ? `<span class="peq sec">Segure a faixa de dia ou de noite para excluir só aquele período; num 24h, o outro período continua. Plantão pago não sai por aqui. Toque num serviço para voltar a lançar.</span>` : `<div class="seg" role="radiogroup" aria-label="Período do lançamento rápido">
        <button type="button" role="radio" aria-checked="${rp === 'faixa'}" data-rapido-periodo="faixa">${ICONES.sol}${ICONES.lua} 12H</button>
        <button type="button" role="radio" aria-checked="${rp === 'faixa6'}" data-rapido-periodo="faixa6">${ICONES.sol}${ICONES.lua} 6H</button>
        <button type="button" role="radio" aria-checked="${p24}" data-rapido-periodo="24h">24H</button>
      </div>
      <span class="peq sec">${esc(sr.sigla || '?')} · ${p24 ? '24h em qualquer faixa' : rp === 'faixa6' ? '6 horas de dia ou de noite, conforme a faixa que você segurar, pela metade do valor de 12 h' : '12 horas de dia ou de noite, conforme a faixa que você segurar'}</span>`}
    </section>` : '';

  const r = resumoMes(st, chave, ctx.hoje);
  const ehAtual = chave === ctx.mesAtual;
  const diaNovo = ehAtual ? ctx.hoje : primeiro;

  return `<div class="app">
    ${CIRCUITO}
    <header class="topo">
      <div class="marca">${ICONES.chip}<div><b>PLANTÃOZÃO</b><small>ESCALA · RECEBIMENTOS</small></div></div>
      <a class="etiqueta-alvo" href="#calendario-${ctx.mesAtual}" aria-label="Ir para o mês atual"><span class="etiqueta">HOJE</span></a>
    </header>
    <div class="navmes">
      <a class="btn-icone" href="#calendario-${somaMesChave(chave, -1)}" aria-label="Mês anterior">${ICONES.voltar}</a>
      <div class="titulo" aria-live="polite">${MESES[m - 1].toUpperCase()} <span>${y}</span></div>
      <a class="btn-icone" href="#calendario-${somaMesChave(chave, 1)}" aria-label="Próximo mês">${ICONES.avancar}</a>
    </div>
    ${st.exemplo ? `<div class="dica" style="padding-top:0;padding-bottom:8px">Você está vendo dados de exemplo. Para começar do zero, vá em Ajustes.</div>` : ''}
    ${blocoResumo(r, `A RECEBER EM ${MESES[m - 1].toUpperCase()}`)}
    ${avisoOculto}
    <section class="cal" aria-label="Calendário de ${MESES[m - 1]} de ${y}">
      <div class="semana" aria-hidden="true">${cab.join('')}</div>
      <div class="grade">${celulas.join('')}</div>
    </section>
    ${rapido}
    <section class="legenda" aria-label="Legenda">
      ${legenda ? `<div class="servs">${legenda}</div>` : `<a class="vazio" href="#servico-novo">${ICONES.mais} Cadastrar o primeiro serviço</a>`}
      <div class="simbolos">
        <span><span style="color:var(--rotulo)">${ICONES.sol}</span> DIA</span>
        <span><span style="color:var(--rotulo)">${ICONES.lua}</span> NOITE</span>
        <span><span aria-hidden="true" style="display:inline-block;width:2px;height:11px;background:var(--sec)"></span> 24H</span>
        <span><span class="bol meia" aria-hidden="true" style="color:var(--sec)"></span> 6H</span>
        <span><span aria-hidden="true" style="font-weight:700;color:var(--verde)">$</span> PAGAMENTO</span>
        <span><span aria-hidden="true" style="color:var(--texto);text-decoration:underline dashed;text-underline-offset:3px">15</span> FERIADO</span>
      </div>
    </section>
    <p class="dica">Toque num dia para ver os plantões. Segure a faixa de dia ou de noite para lançar um plantão rápido; o que ele lança você escolhe logo abaixo do calendário. Na legenda, tocar num serviço esconde ou mostra os plantões dele no calendário.</p>
    ${barraInferior('calendario', `#novo-${diaNovo}`)}
  </div>`;
}

export function ligar(raiz, ctx) {
  const chave = mesDaRota(ctx);

  raiz.querySelectorAll('[data-rapido]').forEach((b) => b.addEventListener('click', () => {
    modoExcluir = false;
    store.mudar((st) => {
      st.ajustes.rapidoServico = b.dataset.rapido;
      st.ajustes.ocultos = (st.ajustes.ocultos || []).filter((id) => id !== b.dataset.rapido);
    });
  }));
  const bx = raiz.querySelector('[data-rapido-excluir]');
  if (bx) bx.addEventListener('click', () => {
    modoExcluir = !modoExcluir;
    store.mudar(() => {});
  });
  raiz.querySelectorAll('[data-rapido-periodo]').forEach((b) => b.addEventListener('click', () => {
    store.mudar((st) => { st.ajustes.rapidoPeriodo = b.dataset.rapidoPeriodo; });
  }));

  const mt = raiz.querySelector('[data-mostrar-todos]');
  if (mt) mt.addEventListener('click', () => store.mudar((st) => { st.ajustes.ocultos = []; }));

  raiz.querySelectorAll('[data-alternar]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.alternar;
    store.mudar((st) => {
      const o = new Set(st.ajustes.ocultos || []);
      if (o.has(id)) o.delete(id); else o.add(id);
      st.ajustes.ocultos = [...o];
    });
  }));

  // Segurar uma faixa: lançamento rápido com o último serviço usado.
  let timer = null, alvo = null, segurou = false, x0 = 0, y0 = 0;
  const cancelar = () => {
    clearTimeout(timer);
    timer = null;
    if (alvo) alvo.classList.remove('press');
    alvo = null;
  };
  const grade = raiz.querySelector('.grade');
  grade.addEventListener('pointerdown', (e) => {
    const faixa = e.target.closest('[data-faixa]');
    if (!faixa) return;
    segurou = false;
    alvo = faixa;
    x0 = e.clientX; y0 = e.clientY;
    faixa.classList.add('press');
    timer = setTimeout(() => {
      segurou = true;
      const data = faixa.closest('[data-data]').dataset.data;
      const periodo = faixa.dataset.faixa;
      cancelar();
      if (modoExcluir) exclusaoRapida(data, periodo);
      else lancamentoRapido(data, periodo);
    }, 550);
  });
  grade.addEventListener('pointermove', (e) => {
    if (timer && (Math.abs(e.clientX - x0) > 10 || Math.abs(e.clientY - y0) > 10)) cancelar();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => grade.addEventListener(ev, cancelar));
  grade.addEventListener('contextmenu', (e) => e.preventDefault());
  grade.addEventListener('click', (e) => {
    if (segurou) { e.preventDefault(); segurou = false; }
  });

  // Deslizar para trocar de mês.
  const cal = raiz.querySelector('.cal');
  let tx = null, ty = null;
  cal.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  cal.addEventListener('touchend', (e) => {
    if (tx === null) return;
    const dx = e.changedTouches[0].clientX - tx;
    const dy = e.changedTouches[0].clientY - ty;
    tx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && !segurou) {
      location.hash = `#calendario-${somaMesChave(chave, dx < 0 ? 1 : -1)}`;
    }
  }, { passive: true });
}

function lancamentoRapido(data, periodo) {
  const st = store.state;
  const s = servicoRapido(st);
  if (st.ajustes.rapidoPeriodo === '24h') periodo = '24h';
  const seis = st.ajustes.rapidoPeriodo === 'faixa6' && periodo !== '24h';
  if (!s) {
    location.hash = '#servico-novo';
    return;
  }
  const antes = store.foto();
  const { p, unidos } = store.mudar((stt) => {
    let ini6 = null;
    if (seis) {
      const comeco = horarioDoPeriodo(periodo, stt.ajustes).inicio;
      const ocupado = stt.plantoes.some((x) => x.servicoId === s.id && x.data === data && contaNoTotal(x) && eh6h(x) && x.periodo === periodo && x.inicio === comeco);
      if (ocupado) ini6 = somaHoras(comeco, 6);
    }
    if ((stt.ajustes.ocultos || []).includes(s.id)) stt.ajustes.ocultos = stt.ajustes.ocultos.filter((id) => id !== s.id);
    const novo = salvarPlantao(stt, { servicoId: s.id, data, periodo, ...(seis ? { duracao: 6 } : {}), ...(ini6 ? { inicio: ini6 } : {}) });
    const u = unirNasDatas(stt, [{ servicoId: novo.servicoId, data: novo.data }]);
    return { p: u.length ? u[u.length - 1].p : novo, unidos: u };
  });
  const unido = unidos.length > 0;
  if (navigator.vibrate) navigator.vibrate(20);
  const quando = dataBR(data).slice(0, 5);
  aviso(unido
    ? `${s.sigla}: ${textoUniao(unidos)} ${reaisCurto(p.valor)}`
    : `${s.sigla} ${periodo === 'dia' ? 'dia' : periodo === '24h' ? '24h' : 'noite'}${seis ? ' 6h' : ''} em ${quando} · ${reaisCurto(p.valor)}`, {
    texto: 'DESFAZER',
    fazer: () => (unido ? store.voltar(antes) : store.mudar((stt) => excluirPlantao(stt, p.id))),
  });
}

// Segurar uma faixa no modo EXCLUIR: tira só aquela faixa. Um 24h perde só o período tocado e vira 12h.
function exclusaoRapida(data, faixa) {
  const st = store.state;
  const ocultos = new Set(st.ajustes.ocultos || []);
  const naFaixa = st.plantoes.filter((p) => {
    if (p.data !== data || !contaNoTotal(p) || ocultos.has(p.servicoId)) return false;
    const f = faixaDoPlantao(p, st.ajustes);
    return f === faixa || f === '24h';
  });
  const quando = dataBR(data).slice(0, 5);
  const alvos = naFaixa.filter((p) => p.status !== 'pago');
  if (!alvos.length) {
    aviso(naFaixa.length ? `O plantão de ${quando} já foi pago. Para excluir, abra o plantão.` : `Nenhum plantão nessa faixa em ${quando}.`);
    return;
  }
  const antes = store.foto();
  const itens = alvos.map((p) => ({ id: p.id, sigla: ((servicoPorId(st, p.servicoId) || {}).sigla) || '?', era24: faixaDoPlantao(p, st.ajustes) === '24h' }));
  store.mudar((stt) => { for (const it of itens) tirarPeriodo(stt, it.id, faixa); });
  if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
  const nome = faixa === 'dia' ? 'dia' : 'noite';
  const resto = faixa === 'dia' ? 'noite' : 'dia';
  const partes = itens.map((it) => (it.era24 ? `${it.sigla} ${nome} (ficou só a ${resto})` : `${it.sigla} ${nome}`));
  aviso(`Excluído: ${partes.join(', ')} em ${quando}`, { texto: 'DESFAZER', fazer: () => store.voltar(antes) });
}
