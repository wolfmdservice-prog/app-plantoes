// Cadastro e edição de serviço (#servico-novo, #servico-<id>).

import { store, salvarServico, arquivarServico, novoServico, PALETA, TIPOS_PAGAMENTO, nomeTipoPagamento } from '../store.js';
import { TIPOS_REGRA, AJUSTES, descreverRegra, dataPagamento } from '../regras.js';
import { esc, lerValor, valorEditavel, dataBR, SEMANA, hoje, somaDias, arred } from '../util.js';
import { ICONES, CIRCUITO, topoInterno, bolinha, barraInferior, dialogo, aviso } from '../ui.js';

let f = null;

function iniciar(ctx) {
  const chave = ctx.rota.arg + '#' + ctx.visita;
  if (f && f.chave === chave) return;
  const existente = ctx.rota.arg ? ctx.st.servicos.find((s) => s.id === ctx.rota.arg) : null;
  if (ctx.rota.arg && !existente) { f = { chave, naoAchou: true }; return; }
  const usadas = new Set(ctx.st.servicos.map((s) => s.cor.toUpperCase()));
  const livre = PALETA.find((c) => !usadas.has(c.hex.toUpperCase()));
  const base = existente ? JSON.parse(JSON.stringify(existente)) : novoServico({ cor: (livre || PALETA[0]).hex });
  const v = base.valores || {};
  f = {
    chave,
    novo: !existente,
    s: base,
    txt: {
      dia: v.dia ? valorEditavel(v.dia) : '',
      noite: v.noite ? valorEditavel(v.noite) : '',
      h24: v.h24 ? valorEditavel(v.h24) : '',
      adicional: v.adicional ? valorEditavel(v.adicional) : '',
      hora: v.hora ? valorEditavel(v.hora) : '',
      desconto: base.descontoPct ? String(base.descontoPct).replace('.', ',') : '',
    },
    original: existente ? JSON.stringify({ r: existente.regra, a: existente.ajuste, v: existente.valores }) : null,
  };
}

function campoValor(id, rotulo, ph = '0,00') {
  return `<div class="mini"><label for="sv-${id}">${rotulo}</label><input id="sv-${id}" class="entrada mono" inputmode="decimal" placeholder="${ph}" value="${esc(f.txt[id])}" data-valor="${id}"></div>`;
}

function camposRegra() {
  const r = f.s.regra;
  const num = (campo, rot, min, max) => `<div class="mini"><label for="rg-${campo}">${rot}</label><input id="rg-${campo}" class="entrada mono" type="number" inputmode="numeric" min="${min}" max="${max}" value="${esc(r[campo])}" data-regra="${campo}"></div>`;
  switch (r.tipo) {
    case 'diaFixo': return `<div class="linha2">${num('dia', 'Dia do pagamento', 1, 31)}</div>`;
    case 'nMeses': return `<div class="linha2">${num('dia', 'Dia do pagamento', 1, 31)}${num('meses', 'Meses depois', 0, 12)}</div>`;
    case 'fechamento': return `<div class="linha2">${num('fecha', 'Dia do fechamento', 1, 31)}${num('dia', 'Dia do pagamento', 1, 31)}</div>
      <span class="peq sec">Plantões até o dia ${esc(r.fecha)} são pagos no dia ${esc(r.dia)} do mês seguinte; depois do fechamento, um mês mais tarde.</span>`;
    case 'nDias': return `<div class="linha2">${num('dias', 'Dias após o plantão', 1, 180)}</div>`;
    case 'semanal': return `<div class="campo"><label for="rg-ds">Dia da semana</label><select id="rg-ds" class="entrada" data-regra="diaSemana">
      ${SEMANA.map((n, i) => `<option value="${i}" ${Number(r.diaSemana) === i ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <span class="peq sec">Pago nesse dia da semana seguinte ao plantão.</span></div>`;
    default: return '';
  }
}

export function render(ctx) {
  iniciar(ctx);
  const { st } = ctx;
  if (f.naoAchou) {
    return `<div class="app">${topoInterno('SERVIÇO', '#servicos')}<div class="conteudo"><div class="aviso">Esse serviço não existe mais.</div></div>${barraInferior('servicos', `#novo-${ctx.hoje}`)}</div>`;
  }
  const s = f.s;
  const outros = st.servicos.filter((x) => x.id !== s.id);
  const corUsada = (hex) => outros.find((x) => x.cor.toUpperCase() === hex.toUpperCase());
  const naPaleta = PALETA.some((c) => c.hex.toUpperCase() === s.cor.toUpperCase());
  const cores = PALETA.map((c) => {
    const u = corUsada(c.hex);
    return `<button type="button" class="cor" role="radio" aria-checked="${c.hex.toUpperCase() === s.cor.toUpperCase()}" aria-label="${c.nome}${u ? `, usada por ${esc(u.nome)}` : ''}" data-cor="${c.hex}" style="color:${c.hex}">
      <span class="c"></span><small>${u ? esc(u.sigla) : ''}</small></button>`;
  }).join('');
  const exData = hoje();
  const pg = dataPagamento(exData, s, st.feriadosExtras);
  const ex2 = somaDias(exData.slice(0, 8) + '28', 0);
  const pg2 = s.regra.tipo === 'fechamento' ? dataPagamento(ex2, s, st.feriadosExtras) : null;
  const mapa = [s.endereco, s.cidade].filter(Boolean).join(', ');

  return `<div class="app">
    ${CIRCUITO}
    ${topoInterno(f.novo ? 'NOVO SERVIÇO' : 'EDITAR SERVIÇO', '#servicos', `<button type="button" class="etiqueta-alvo" data-acao="salvar"><span class="etiqueta">SALVAR</span></button>`)}
    <form class="conteudo" novalidate>
      <div style="display:flex;gap:12px;align-items:center">
        <div class="dia" style="width:52px;flex:none" aria-hidden="true">
          <span class="num"><span>24</span></span>
          <span class="faixa d"><span class="ic">${ICONES.solMini}</span></span>
          <span class="faixa n">${bolinha(s.cor)}<span class="ic">${ICONES.luaMini}</span></span>
        </div>
        <div><div><b class="mono" style="color:${esc(s.cor)}">${esc(s.sigla || 'SIG')}</b> ${esc(s.nome || 'Nome do serviço')}</div>
          <div class="peq sec">Prévia: assim um plantão noturno deste serviço aparece no calendário.</div></div>
      </div>

      <div class="linha2" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)">
        <div class="campo"><label for="sv-nome">NOME</label><input id="sv-nome" class="entrada" value="${esc(s.nome)}" data-campo="nome" placeholder="Hospital ou clínica" autocomplete="off"></div>
        <div class="campo"><label for="sv-sigla">SIGLA</label><input id="sv-sigla" class="entrada mono" value="${esc(s.sigla)}" data-campo="sigla" maxlength="3" placeholder="ABC" autocapitalize="characters" autocomplete="off"></div>
      </div>

      <div class="campo"><span class="rotulo">COR</span>
        <div class="cores" role="radiogroup" aria-label="Cor">${cores}
          <label class="cor" style="color:${naPaleta ? '#8FB8A5' : esc(s.cor)}">
            <span class="c" style="${naPaleta ? 'background:conic-gradient(#00E5FF,#FF4FD8,#FFB300,#C6FF00,#00E5FF);box-shadow:none' : ''}"></span><small>LIVRE</small>
            <input type="color" value="${esc(s.cor)}" data-cor-livre style="position:absolute;opacity:0;width:1px;height:1px" aria-label="Cor livre">
          </label>
        </div>
        <span class="peq sec">A sigla embaixo da cor mostra que ela já é usada por outro serviço.</span>
      </div>

      <div class="campo"><span class="rotulo">LOCAL</span>
        <input class="entrada" value="${esc(s.endereco)}" data-campo="endereco" placeholder="Endereço" aria-label="Endereço">
        <input class="entrada" value="${esc(s.cidade)}" data-campo="cidade" placeholder="Cidade" aria-label="Cidade">
        ${mapa ? `<a class="peq" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapa)}" target="_blank" rel="noopener">${ICONES.mapa} Abrir no mapa</a>` : ''}
      </div>

      <div class="campo"><span class="rotulo">TIPO DE PAGAMENTO</span>
        <div class="seg" role="radiogroup" aria-label="Tipo de pagamento">${TIPOS_PAGAMENTO.map((t) => `<button type="button" role="radio" aria-checked="${s.tipoPagamento === t}" data-tipo="${t}">${t.toUpperCase()}</button>`).join('')}</div>
        ${s.tipoPagamento === 'Dividendos' ? '<span class="peq sec">Dividendos (Sociedade Médica): você recebe pela sociedade, como distribuição de lucros. Use o desconto % para estimar impostos e taxas da sociedade.</span>' : ''}
      </div>

      <div class="campo"><span class="rotulo">VALORES PADRÃO (R$)</span>
        <div class="linha3">${campoValor('dia', 'Diurno 12 h')}${campoValor('noite', 'Noturno 12 h')}${campoValor('h24', '24 h', 'dia+noite')}</div>
        <div class="linha3">${campoValor('adicional', 'Adicional FDS/feriado')}${campoValor('hora', 'Por hora')}
          <div class="mini"><label for="sv-desconto">Desconto (%)</label><input id="sv-desconto" class="entrada mono" inputmode="decimal" placeholder="0" value="${esc(f.txt.desconto)}" data-valor="desconto"></div></div>
        <span class="peq sec">O valor por hora vale para plantões com horário personalizado. O desconto gera o valor líquido. Se o 24 h ficar vazio, vale dia + noite.</span>
      </div>

      <div class="campo"><span class="rotulo">REGRA DE PAGAMENTO</span>
        <select class="entrada" data-regra="tipo" aria-label="Tipo de regra">${TIPOS_REGRA.map((t) => `<option value="${t.id}" ${s.regra.tipo === t.id ? 'selected' : ''}>${t.titulo}</option>`).join('')}</select>
        ${camposRegra()}
        <div class="pagto"><span class="cifra">$</span><div>${esc(descreverRegra(s.regra))}<br>
          <span class="peq sec">Exemplo: plantão de ${esc(dataBR(exData))} → pago em <b>${esc(dataBR(pg))}</b>${pg2 ? `; plantão de ${esc(dataBR(ex2))} → <b>${esc(dataBR(pg2))}</b>` : ''}</span></div></div>
      </div>

      <div class="campo"><span class="rotulo">SE A DATA CAIR EM FIM DE SEMANA OU FERIADO</span>
        <div class="seg" role="radiogroup">${AJUSTES.map((a) => `<button type="button" role="radio" aria-checked="${(s.ajuste || 'manter') === a.id}" data-ajuste="${a.id}">${a.nome.toUpperCase()}</button>`).join('')}</div>
      </div>

      ${f.novo ? '' : `<div class="interruptor"><div><div>Arquivar serviço</div><div class="peq sec">Some das listas; o histórico continua.</div></div>
        <button type="button" role="switch" aria-checked="${s.ativo === false}" aria-label="Arquivar serviço" data-acao="arquivar"></button></div>`}
    </form>
    <div class="rodape-form"><button type="button" class="btn" data-acao="salvar">SALVAR SERVIÇO</button></div>
    ${barraInferior('servicos', `#novo-${ctx.hoje}`)}
  </div>`;
}

function redesenhar(raiz, ctx) {
  const y = window.scrollY;
  raiz.innerHTML = render({ ...ctx, st: store.state });
  ligar(raiz, ctx);
  window.scrollTo(0, y);
}

export function ligar(raiz, ctx) {
  if (f.naoAchou) return;
  const app = raiz.firstElementChild;
  app.querySelectorAll('[data-campo]').forEach((el) => {
    el.addEventListener('input', () => {
      const c = el.dataset.campo;
      f.s[c] = c === 'sigla' ? el.value.toUpperCase().slice(0, 3) : el.value;
      if (c === 'sigla' && el.value !== f.s.sigla) el.value = f.s.sigla;
    });
    el.addEventListener('change', () => redesenhar(raiz, ctx));
  });
  app.querySelectorAll('[data-valor]').forEach((el) => {
    el.addEventListener('input', () => { f.txt[el.dataset.valor] = el.value; });
  });
  app.querySelectorAll('[data-regra]').forEach((el) => {
    el.addEventListener('change', () => {
      const c = el.dataset.regra;
      f.s.regra = { ...f.s.regra, [c]: c === 'tipo' ? el.value : Number(el.value) };
      redesenhar(raiz, ctx);
    });
  });
  const livre = app.querySelector('[data-cor-livre]');
  livre.addEventListener('change', () => { f.s.cor = livre.value.toUpperCase(); redesenhar(raiz, ctx); });
  app.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const ds = b.dataset;
    if (ds.cor) { f.s.cor = ds.cor; return redesenhar(raiz, ctx); }
    if (ds.tipo) { f.s.tipoPagamento = ds.tipo; return redesenhar(raiz, ctx); }
    if (ds.ajuste) { f.s.ajuste = ds.ajuste; return redesenhar(raiz, ctx); }
    if (ds.acao === 'arquivar') { f.s.ativo = f.s.ativo === false; return redesenhar(raiz, ctx); }
    if (ds.acao === 'salvar') salvar();
  });
  app.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); salvar(); });
}

async function salvar() {
  const s = f.s;
  s.nome = (s.nome || '').trim();
  s.sigla = (s.sigla || '').trim().toUpperCase();
  if (!s.nome) return aviso('Dê um nome ao serviço.');
  if (!s.sigla) s.sigla = s.nome.replace(/[^A-Za-zÀ-ú]/g, '').slice(0, 3).toUpperCase();
  const r = s.regra;
  const dentro = (v, a, b) => Number.isFinite(Number(v)) && Number(v) >= a && Number(v) <= b;
  if ((r.tipo === 'diaFixo' || r.tipo === 'nMeses' || r.tipo === 'fechamento') && !dentro(r.dia, 1, 31)) return aviso('O dia do pagamento vai de 1 a 31.');
  if (r.tipo === 'fechamento' && !dentro(r.fecha, 1, 31)) return aviso('O dia do fechamento vai de 1 a 31.');
  if (r.tipo === 'nDias' && !dentro(r.dias, 1, 365)) return aviso('Informe quantos dias após o plantão.');
  s.valores = {
    dia: arred(lerValor(f.txt.dia)), noite: arred(lerValor(f.txt.noite)), h24: arred(lerValor(f.txt.h24)),
    adicional: arred(lerValor(f.txt.adicional)), hora: arred(lerValor(f.txt.hora)),
  };
  s.descontoPct = Math.min(100, Math.max(0, lerValor(f.txt.desconto)));

  let recalcular = false;
  const mudou = f.original && f.original !== JSON.stringify({ r: s.regra, a: s.ajuste, v: s.valores });
  if (mudou) {
    const pendentes = store.state.plantoes.filter((p) => p.servicoId === s.id && p.status !== 'pago').length;
    if (pendentes) {
      const escolha = await dialogo({
        titulo: 'APLICAR AOS PLANTÕES JÁ LANÇADOS?',
        texto: `Você mudou valores ou a regra de pagamento. Há ${pendentes} ${pendentes === 1 ? 'plantão ainda não pago' : 'plantões ainda não pagos'} deste serviço.`,
        opcoes: [
          { valor: 'sim', texto: 'Recalcular os não pagos' },
          { valor: 'nao', texto: 'Só para os próximos lançamentos', estilo: 'sec2' },
        ],
      });
      if (!escolha) return;
      recalcular = escolha === 'sim';
    }
  }
  const ativo = s.ativo !== false;
  const salvo = store.mudar((st) => {
    const x = salvarServico(st, { ...s }, { recalcular });
    arquivarServico(st, x.id, !ativo);
    return x;
  });
  f = null;
  aviso(recalcular ? 'Serviço salvo e plantões recalculados.' : 'Serviço salvo.');
  location.hash = '#servicos';
  return salvo;
}
