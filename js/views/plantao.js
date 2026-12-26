// Formulário de plantão: novo (#novo-AAAA-MM-DD[-periodo]) e edição (#plantao-<id>).
// Inclui "Repetir" (plantão fixo) e as escolhas "só este / este e os próximos / todos".

import {
  store, salvarPlantao, servicoPorId, duplicarPlantao, criarRecorrencia, editarSerie, excluirSerie, excluirPlantao,
  unirNasDatas, textoUniao, marcarSeparados, alvosDoServico, unir24hLigado, podeCalote, marcarCalote, tirarCalote,
} from '../store.js';
import { valorSugerido, horarioDoPeriodo, conflitos, horasDoPlantao, PERIODOS, STATUS, mapaServicos, eh6h, faixaDoPlantao } from '../calculos.js';
import { dataPagamento, descreverRegra } from '../regras.js';
import { descreverRecorrencia, descreverTermino } from '../recorrencia.js';
import {
  parseData, diaSemana, somaDias, chaveMes, SEMANA, SEMANA_CURTA, SEMANA_LETRA, MESES_CURTOS, dataBR, reais, esc, pad2,
  lerValor, valorEditavel, duracaoHoras, hoje, somaHoras,
} from '../util.js';
import { ICONES, CIRCUITO, topoInterno, bolinha, barraInferior, dialogo, confirmar, aviso } from '../ui.js';

let f = null; // estado do formulário

const CAMPOS_REC = ['padrao', 'intervalo', 'diasSemana', 'cicloDias', 'mensalModo', 'diaMes', 'ordem', 'diaSemanaMes', 'terminoTipo', 'dataFim', 'ocorrencias'];

function recPadrao(data) {
  const { d } = parseData(data);
  const dw = diaSemana(data);
  return {
    padrao: 'semanal', intervalo: 1, diasSemana: [dw], cicloDias: 2, mensalModo: 'dia', diaMes: d,
    ordem: Math.min(5, Math.ceil(d / 7)), diaSemanaMes: dw, dataInicio: data, terminoTipo: 'nunca', dataFim: '', ocorrencias: 10,
  };
}

function iniciar(ctx) {
  const { st, rota } = ctx;
  const chave = rota.nome + '-' + rota.arg + '#' + ctx.visita;
  if (f && f.chave === chave) return;
  if (rota.nome === 'plantao') {
    const p = st.plantoes.find((x) => x.id === rota.arg);
    if (!p) { f = { chave, naoAchou: true }; return; }
    const rec = p.recorrenciaId ? st.recorrencias.find((r) => r.id === p.recorrenciaId) : null;
    const base = recPadrao(p.data);
    const recForm = rec ? { ...base, ...Object.fromEntries(CAMPOS_REC.map((c) => [c, rec[c]])), dataInicio: rec.dataInicio, dataFim: rec.dataFim || '' } : base;
    f = {
      chave, id: p.id, servicoId: p.servicoId, data: p.data, dataOriginal: p.data, servicoOriginal: p.servicoId, dataSerie: p.dataOrigem || p.data, periodo: p.periodo, duracao: eh6h(p) ? 6 : 12, inicio: p.inicio, fim: p.fim,
      valorManual: !!p.valorManual, valorTxt: valorEditavel(p.valor), status: p.status, trocadoCom: p.trocadoCom || '',
      observacao: p.observacao || '', recorrenciaId: rec ? rec.id : null, repetir: !!rec, rec: recForm,
      recOriginal: rec ? JSON.stringify(Object.fromEntries(CAMPOS_REC.map((c) => [c, recForm[c]]))) : null,
      calote: !!p.calote, caloteTinha: !!p.calote, caloteObs: (p.calote && p.calote.obs) || '', caloteGrupo: (p.calote && p.calote.grupoId) || null,
    };
    return;
  }
  const partes = rota.arg.split('-');
  const data = /^\d{4}-\d{2}-\d{2}/.test(rota.arg) ? partes.slice(0, 3).join('-') : ctx.hoje;
  const periodo = ['dia', 'noite', '24h'].includes(partes[3]) ? partes[3] : 'dia';
  const ativos = st.servicos.filter((s) => s.ativo !== false);
  const ult = ativos.find((s) => s.id === st.ajustes.ultimoServico) || ativos[0];
  const h = horarioDoPeriodo(periodo, st.ajustes);
  f = {
    chave, id: null, servicoId: ult ? ult.id : null, data, periodo, duracao: 12, inicio: h.inicio, fim: h.fim,
    valorManual: false, valorTxt: '', status: data < ctx.hoje ? 'realizado' : 'agendado', trocadoCom: '', observacao: '',
    recorrenciaId: null, repetir: false, rec: recPadrao(data), calote: false, caloteTinha: false, caloteObs: '', caloteGrupo: null,
  };
}

// O formulário está num plantão de 6 horas?
function seisF() {
  return f.duracao === 6 && (f.periodo === 'dia' || f.periodo === 'noite');
}

function sugerido(st) {
  const s = servicoPorId(st, f.servicoId);
  return valorSugerido(s, f.periodo, f.data, f.inicio, f.fim, st.feriadosExtras, seisF() ? 6 : null);
}

function valorAtual(st) {
  return f.valorManual ? lerValor(f.valorTxt) : sugerido(st);
}

function contador(acaoMenos, acaoMais, texto) {
  return `<div class="contador"><button type="button" data-acao="${acaoMenos}" aria-label="Diminuir">−</button><b>${texto}</b><button type="button" data-acao="${acaoMais}" aria-label="Aumentar">+</button></div>`;
}

function blocoRepeticao(st) {
  const r = f.rec;
  const sem = SEMANA_LETRA.map((l, i) => {
    const dw = (Number(st.ajustes.semanaComeca) + i) % 7;
    const on = r.diasSemana.includes(dw);
    return `<button type="button" data-dia-semana="${dw}" aria-pressed="${on}" aria-label="${SEMANA[dw]}">${SEMANA_LETRA[dw]}</button>`;
  }).join('');
  const { d } = parseData(f.data);
  const dw = diaSemana(f.data);
  const fem = dw >= 1 && dw <= 5;
  const ordem = Math.min(5, Math.ceil(d / 7));
  const ordTxt = ordem >= 5 ? (fem ? 'última' : 'último') : `${ordem}${fem ? 'ª' : 'º'}`;
  const escalas = { 2: '12x36', 3: '24x48', 4: '24x72' };
  return `<div class="caixa-rep">
    <div class="campo"><span class="rotulo">PADRÃO</span>
      <div class="seg" role="radiogroup" aria-label="Padrão">
        ${[['semanal', 'Semanal'], ['ciclo', 'A cada N dias'], ['mensal', 'Mensal']].map(([v, t]) => `<button type="button" role="radio" aria-checked="${r.padrao === v}" data-padrao="${v}">${t}</button>`).join('')}
      </div>
    </div>
    ${r.padrao === 'semanal' ? `
      <div class="campo"><span class="rotulo">DIAS DA SEMANA</span><div class="seg dias">${sem}</div></div>
      <div class="campo"><span class="rotulo">REPETIR A CADA</span>${contador('sem-menos', 'sem-mais', `${r.intervalo} ${r.intervalo === 1 ? 'semana' : 'semanas'}`)}</div>` : ''}
    ${r.padrao === 'ciclo' ? `
      <div class="campo"><span class="rotulo">ESCALA POR CICLO</span>${contador('cic-menos', 'cic-mais', `a cada ${r.cicloDias} ${r.cicloDias === 1 ? 'dia' : 'dias'}${escalas[r.cicloDias] ? ` · ${escalas[r.cicloDias]}` : ''}`)}
        <div class="seg">${[[2, '12x36'], [3, '24x48'], [4, '24x72']].map(([n, t]) => `<button type="button" data-ciclo="${n}" aria-pressed="${r.cicloDias === n}">${t}</button>`).join('')}</div>
        <span class="peq sec">Conta a partir da data de início: um plantão, depois ${r.cicloDias - 1} ${r.cicloDias - 1 === 1 ? 'dia' : 'dias'} de folga.</span></div>` : ''}
    ${r.padrao === 'mensal' ? `
      <div class="campo"><span class="rotulo">TODO MÊS</span>
        <div class="seg" role="radiogroup" aria-label="Todo mês">
          <button type="button" role="radio" aria-checked="${r.mensalModo === 'dia'}" data-mensal="dia">No dia ${d}</button>
          <button type="button" role="radio" aria-checked="${r.mensalModo === 'posicao'}" data-mensal="posicao">${fem ? 'Na' : 'No'} ${ordTxt} ${SEMANA[dw]}</button>
        </div></div>` : ''}
    <div class="linha2">
      <div class="campo"><label for="rec-ini">INÍCIO</label><input id="rec-ini" class="entrada mono" type="date" value="${esc(r.dataInicio)}" data-rec="dataInicio" required></div>
      <div class="campo"><label for="rec-term">TÉRMINO</label>
        <select id="rec-term" class="entrada" data-rec="terminoTipo">
          <option value="nunca" ${r.terminoTipo === 'nunca' ? 'selected' : ''}>Sem data de fim</option>
          <option value="data" ${r.terminoTipo === 'data' ? 'selected' : ''}>Até uma data</option>
          <option value="ocorrencias" ${r.terminoTipo === 'ocorrencias' ? 'selected' : ''}>Nº de plantões</option>
        </select></div>
    </div>
    ${r.terminoTipo === 'data' ? `<div class="campo"><label for="rec-fim">ATÉ</label><input id="rec-fim" class="entrada mono" type="date" value="${esc(r.dataFim || '')}" data-rec="dataFim"></div>` : ''}
    ${r.terminoTipo === 'ocorrencias' ? `<div class="campo"><label for="rec-n">QUANTOS PLANTÕES</label><input id="rec-n" class="entrada mono" type="number" min="1" max="500" inputmode="numeric" value="${esc(r.ocorrencias)}" data-rec="ocorrencias"></div>` : ''}
    <p class="peq sec" style="margin:0">${esc(descreverRecorrencia({ ...r, mensalModo: r.mensalModo, ordem, diaSemanaMes: dw, diaMes: d }))}, a partir de ${esc(dataBR(r.dataInicio || f.data))}, ${esc(descreverTermino(r))}. O app gera os plantões até 12 meses à frente e renova sozinho.</p>
  </div>`;
}

export function render(ctx) {
  iniciar(ctx);
  const { st } = ctx;
  if (f.naoAchou) {
    return `<div class="app">${topoInterno('PLANTÃO', '#calendario')}<div class="conteudo"><div class="aviso">Esse plantão não existe mais.</div><a class="btn sec2" href="#calendario">Voltar ao calendário</a></div>${barraInferior('calendario', `#novo-${ctx.hoje}`)}</div>`;
  }
  const editando = !!f.id;
  const servs = st.servicos.filter((s) => s.ativo !== false || s.id === f.servicoId);
  const s = servicoPorId(st, f.servicoId);
  const dw = diaSemana(f.data);
  const { y, m, d } = parseData(f.data);
  const sug = sugerido(st);
  const valor = valorAtual(st);
  const pg = s ? dataPagamento(f.data, s, st.feriadosExtras) : null;
  const conf = s ? conflitos(st, { id: f.id, data: f.data, periodo: f.periodo, inicio: f.inicio, fim: f.fim, ...(seisF() ? { duracao: 6 } : {}) }, st.ajustes) : [];
  const mapa = mapaServicos(st);
  const h = f.periodo === '24h' ? 24 : seisF() ? 6 : duracaoHoras(f.inicio, f.fim);
  const parceiro = vaiUnir(st);

  const botoesServ = servs.map((x) => `<button type="button" data-servico="${esc(x.id)}" aria-pressed="${x.id === f.servicoId}"
      style="${x.id === f.servicoId ? `border-color:${esc(x.cor)};background:${esc(x.cor)}1f;box-shadow:0 0 10px ${esc(x.cor)}44` : ''}">
      <span class="l" style="color:${esc(x.cor)}">${bolinha(x.cor)} ${esc(x.sigla || '?')}</span><small>${esc(x.nome)}</small></button>`).join('');

  const per = PERIODOS.map((p) => `<button type="button" role="radio" aria-checked="${f.periodo === p.id}" data-periodo="${p.id}">${p.id === 'dia' ? ICONES.sol : p.id === 'noite' ? ICONES.lua : ''} ${p.rotulo}</button>`).join('');

  const statusSeg = STATUS.map((x) => `<button type="button" role="radio" aria-checked="${f.status === x.id}" data-status="${x.id}">${x.nome.toUpperCase()}</button>`).join('');

  return `<div class="app">
    ${CIRCUITO}
    ${topoInterno(editando ? 'PLANTÃO' : 'NOVO PLANTÃO', editando ? `#dia-${f.data}` : `#calendario-${chaveMes(f.data)}`,
      `<button type="button" class="etiqueta-alvo" data-acao="salvar"><span class="etiqueta">SALVAR</span></button>`)}
    <form class="conteudo" novalidate>
      ${!servs.length ? `<div class="aviso amarelo">Você ainda não tem serviços. <a href="#servico-novo">Cadastre um hospital</a> para lançar plantões.</div>` : ''}
      <div class="campo"><label for="f-data">DATA</label>
        <div style="display:flex;gap:8px;align-items:center">
          <input id="f-data" class="entrada mono" type="date" value="${esc(f.data)}" data-campo="data" required>
        </div>
        <span class="peq sec mono">${SEMANA_CURTA[dw]} · ${pad2(d)} ${MESES_CURTOS[m - 1]} ${y}</span>
        ${f.recorrenciaId ? `<span class="peq sec">${f.data !== f.dataSerie ? `Movido do dia ${esc(dataBR(f.dataSerie).slice(0, 5))} da série. ` : ''}Mudar a data move só este plantão; a série continua igual.</span>` : ''}
      </div>

      <div class="campo"><span class="rotulo">SERVIÇO</span>
        <div class="servs-form">${botoesServ}<a class="vazio" href="#servico-novo" style="min-height:60px">${ICONES.mais} Novo</a></div>
      </div>

      <div class="campo"><span class="rotulo">PERÍODO</span>
        <div class="seg" role="radiogroup" aria-label="Período">${per}</div>
        ${f.periodo === 'dia' || f.periodo === 'noite' ? `<div class="seg" role="radiogroup" aria-label="Duração">
            <button type="button" role="radio" aria-checked="${!seisF()}" data-duracao="12">12 HORAS</button>
            <button type="button" role="radio" aria-checked="${seisF()}" data-duracao="6">6 HORAS</button>
          </div>` : ''}
        ${seisF() ? `<div class="linha2">
            <div class="mini"><label for="f-ini">Início</label><input id="f-ini" class="entrada mono" type="time" value="${esc(f.inicio)}" data-campo="inicio"></div>
            <div class="mini"><span class="rotulo">Fim</span><span class="entrada mono" style="display:flex;align-items:center">${esc(f.fim)}</span></div>
          </div>` : f.periodo === 'pers' ? `<div class="linha2">
            <div class="mini"><label for="f-ini">Início</label><input id="f-ini" class="entrada mono" type="time" value="${esc(f.inicio)}" data-campo="inicio"></div>
            <div class="mini"><label for="f-fim">Fim</label><input id="f-fim" class="entrada mono" type="time" value="${esc(f.fim)}" data-campo="fim"></div>
          </div>` : `<button type="button" class="opc" data-acao="editar-horario" style="justify-content:space-between;width:100%"><span class="mono">${esc(f.inicio)} – ${esc(f.fim)}</span><span>Editar horário</span></button>`}
        <span class="peq sec">${Number(h.toFixed(1)).toLocaleString('pt-BR')} h${seisF() ? ' · metade do valor de 12 h · não vira 24h' : ''}${(f.periodo === 'noite' && f.fim <= f.inicio) || (f.periodo === 'pers' && f.fim <= f.inicio) ? ' · passa da meia-noite e conta no dia em que começa' : ''}</span>
      </div>

      ${parceiro ? `<div class="aviso" data-uniao>${parceiro.seis
        ? `Já tem ${esc((s || {}).sigla || '')} de 6 h ${parceiro.periodo === 'dia' ? 'de dia' : 'à noite'} nesse dia. Ao salvar, os dois viram um plantão de 12 h${parceiro.completa ? `, que se junta com o plantão ${parceiro.periodo === 'dia' ? 'da noite' : 'do dia'} e vira 24h` : ''}.`
        : `Já tem ${esc((s || {}).sigla || '')} ${parceiro.periodo === 'dia' ? 'de dia' : 'à noite'} nesse dia. Ao salvar, os dois viram um plantão de 24h.`}</div>` : ''}
      ${conf.length ? `<div class="aviso amarelo">Atenção: já existe ${conf.map((c) => `${esc((mapa.get(c.servicoId) || {}).sigla || '?')} ${esc(c.inicio)}–${esc(c.fim)}`).join(', ')} nesse dia e período.</div>` : ''}

      <div class="campo"><label for="f-valor">VALOR</label>
        <input id="f-valor" class="entrada mono" inputmode="decimal" value="${esc(f.valorManual ? f.valorTxt : valorEditavel(sug))}" data-campo="valor" aria-describedby="f-valor-d">
        <span id="f-valor-d" class="peq sec">${f.valorManual ? `Valor digitado. Sugerido pelo serviço: ${reais(sug)}. <button type="button" class="etiqueta-alvo" data-acao="usar-sugerido" style="min-height:32px;color:var(--verde)">Usar sugerido</button>` : 'Sugerido pelo valor do serviço. Pode mudar.'}</span>
      </div>

      ${pg ? `<div class="pagto"><span class="cifra">$</span><div>Pagamento previsto em <b>${esc(dataBR(pg))}</b><br><span class="peq sec">${esc(descreverRegra(s.regra))}${s.ajuste && s.ajuste !== 'manter' ? ` · ${s.ajuste === 'adiar' ? 'adia' : 'antecipa'} se cair em fim de semana ou feriado` : ''}</span></div></div>` : ''}

      ${editando ? `<div class="campo"><span class="rotulo">STATUS</span><div class="seg" role="radiogroup" aria-label="Status">${statusSeg}</div>
        ${f.status === 'trocado' ? `<input class="entrada" placeholder="Trocado com quem?" value="${esc(f.trocadoCom)}" data-campo="trocadoCom" aria-label="Trocado com">` : ''}
        ${f.status === 'pago' ? '<span class="peq sec">Para marcar o pagamento do lote inteiro, use Recebimentos.</span>' : ''}
      </div>` : ''}

${editando ? blocoCalote(st, ctx) : ''}

      <div class="interruptor">
        <div><div>Repetir</div><div class="peq sec">${f.recorrenciaId ? 'Plantão fixo. Mudanças aqui podem valer para a série.' : 'Plantão fixo, que se repete sozinho'}</div></div>
        <button type="button" role="switch" aria-checked="${f.repetir}" aria-label="Repetir" data-acao="repetir" ${f.recorrenciaId ? 'disabled title="Para parar a série, use Excluir ou Serviços → Plantões fixos"' : ''}></button>
      </div>
      ${f.repetir ? blocoRepeticao(st) : ''}

      <div class="campo"><label for="f-obs">OBSERVAÇÃO</label>
        <textarea id="f-obs" class="entrada" data-campo="observacao" placeholder="Opcional">${esc(f.observacao)}</textarea></div>

      ${editando ? `<div class="acoes">
        <button type="button" class="btn sec2 peq" data-acao="duplicar">${ICONES.copiar} DUPLICAR</button>
        <button type="button" class="btn perigo peq" data-acao="excluir">${ICONES.lixo} EXCLUIR</button>
      </div>` : ''}
    </form>
    <div class="rodape-form"><button type="button" class="btn" data-acao="salvar">SALVAR PLANTÃO</button></div>
    ${barraInferior('calendario', `#novo-${ctx.hoje}`)}
  </div>`;
}

// Calote: só para plantão já trabalhado (data de hoje ou antes), que conta e não está pago.
function caloteCabe(ctx) {
  return ['agendado', 'realizado'].includes(f.status) && f.data <= ctx.hoje;
}

function blocoCalote(st, ctx) {
  const cabe = caloteCabe(ctx);
  if (!cabe && !f.calote) return '';
  const grupo = f.caloteGrupo ? (st.calotes || []).find((g) => g.id === f.caloteGrupo) : null;
  return `<div class="interruptor${f.calote ? ' calote-on' : ''}">
        <div><div class="com-ic"><span class="ic-cor">${ICONES.caloteP}</span> Calote</div><div class="peq sec">Trabalhou e não recebeu. Continua contando como trabalhado, mas sai do "a receber".</div></div>
        <button type="button" role="switch" aria-checked="${f.calote}" aria-label="Calote" data-acao="calote"></button>
      </div>
      ${f.calote && !cabe ? `<span class="peq" style="color:var(--alerta)">Com o status ${esc((STATUS.find((x) => x.id === f.status) || {}).nome || f.status)}${f.data > ctx.hoje ? ' e data futura' : ''}, a marca de calote sai quando você salvar.</span>` : ''}
      ${f.calote && cabe ? `<div class="campo"><label for="f-cal-obs">OBSERVAÇÃO DO CALOTE (SÓ DESTE PLANTÃO)</label>
        <textarea id="f-cal-obs" class="entrada" data-campo="caloteObs" maxlength="300" placeholder="Ex.: cobrei por e-mail em 10/03, sem resposta">${esc(f.caloteObs)}</textarea>
        <span class="peq sec">${grupo ? `Está no grupo "${esc(grupo.titulo)}". A observação do grupo fica em <a href="#calotes">Calotes</a>.` : 'Para juntar vários plantões com uma observação em comum, use <a href="#calotes">Calotes</a>.'}</span></div>` : ''}`;
}

function redesenhar(raiz, ctx) {
  const y = window.scrollY;
  raiz.innerHTML = render(ctx);
  ligar(raiz, ctx);
  window.scrollTo(0, y);
}

export function ligar(raiz, ctx) {
  if (f.naoAchou) return;
  const st = store.state;
  const novoCtx = () => ({ ...ctx, st: store.state });

  raiz.querySelectorAll('[data-campo]').forEach((el) => {
    const campo = el.dataset.campo;
    el.addEventListener('input', () => {
      if (campo === 'valor') { f.valorManual = true; f.valorTxt = el.value; return; }
      f[campo] = el.value;
      if (campo === 'inicio' && seisF() && /^\d{2}:\d{2}$/.test(el.value)) {
        f.fim = somaHoras(el.value, 6);
      }
    });
    el.addEventListener('change', () => {
      if (campo === 'data' && el.value) {
        const antiga = f.data;
        f.data = el.value;
        if (!f.recorrenciaId) {
          if (f.rec.dataInicio === antiga) f.rec.dataInicio = f.data;
          if (f.rec.diasSemana.length === 1 && f.rec.diasSemana[0] === diaSemana(antiga)) f.rec.diasSemana = [diaSemana(f.data)];
        }
      }
      if (campo === 'valor' && el.value.trim() === '') f.valorManual = false;
      if (campo === 'inicio' && seisF() && f.inicio) f.periodo = faixaDoPlantao({ periodo: 'pers', inicio: f.inicio }, st.ajustes);
      if (['data', 'inicio', 'fim', 'valor', 'status'].includes(campo)) redesenhar(raiz, novoCtx());
    });
  });

  raiz.querySelectorAll('[data-rec]').forEach((el) => {
    el.addEventListener('change', () => {
      const c = el.dataset.rec;
      f.rec[c] = c === 'ocorrencias' ? Math.max(1, Number(el.value) || 1) : el.value;
      redesenhar(raiz, novoCtx());
    });
  });

  raiz.firstElementChild.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const ds = b.dataset;
    if (ds.servico) { f.servicoId = ds.servico; return redesenhar(raiz, novoCtx()); }
    if (ds.periodo) {
      f.periodo = ds.periodo;
      if (f.periodo !== 'pers') Object.assign(f, horarioDoPeriodo(f.periodo, st.ajustes, seisF() ? 6 : null));
      return redesenhar(raiz, novoCtx());
    }
    if (ds.duracao) {
      f.duracao = Number(ds.duracao) === 6 ? 6 : 12;
      Object.assign(f, horarioDoPeriodo(f.periodo, st.ajustes, seisF() ? 6 : null));
      return redesenhar(raiz, novoCtx());
    }
    if (ds.status) { f.status = ds.status; return redesenhar(raiz, novoCtx()); }
    if (ds.padrao) { f.rec.padrao = ds.padrao; return redesenhar(raiz, novoCtx()); }
    if (ds.diaSemana !== undefined) {
      const dw = Number(ds.diaSemana);
      const set = new Set(f.rec.diasSemana);
      if (set.has(dw)) set.delete(dw); else set.add(dw);
      f.rec.diasSemana = [...set].sort();
      return redesenhar(raiz, novoCtx());
    }
    if (ds.ciclo) { f.rec.cicloDias = Number(ds.ciclo); return redesenhar(raiz, novoCtx()); }
    if (ds.mensal) {
      f.rec.mensalModo = ds.mensal;
      const { d } = parseData(f.data);
      f.rec.diaMes = d; f.rec.ordem = Math.min(5, Math.ceil(d / 7)); f.rec.diaSemanaMes = diaSemana(f.data);
      return redesenhar(raiz, novoCtx());
    }
    switch (ds.acao) {
      case 'editar-horario': f.periodo = 'pers'; return redesenhar(raiz, novoCtx());
      case 'usar-sugerido': f.valorManual = false; f.valorTxt = ''; return redesenhar(raiz, novoCtx());
      case 'repetir': f.repetir = !f.repetir; return redesenhar(raiz, novoCtx());
      case 'calote':
        f.calote = !f.calote;
        if (f.calote && f.status === 'agendado') f.status = 'realizado';
        return redesenhar(raiz, novoCtx());
      case 'sem-menos': f.rec.intervalo = Math.max(1, f.rec.intervalo - 1); return redesenhar(raiz, novoCtx());
      case 'sem-mais': f.rec.intervalo = Math.min(8, f.rec.intervalo + 1); return redesenhar(raiz, novoCtx());
      case 'cic-menos': f.rec.cicloDias = Math.max(1, f.rec.cicloDias - 1); return redesenhar(raiz, novoCtx());
      case 'cic-mais': f.rec.cicloDias = Math.min(30, f.rec.cicloDias + 1); return redesenhar(raiz, novoCtx());
      case 'salvar': return salvar();
      case 'excluir': return excluir();
      case 'duplicar': return duplicar();
      default:
    }
  });

  raiz.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); salvar(); });
}

function pickRec(r) {
  return Object.fromEntries(CAMPOS_REC.map((c) => [c, r[c]]));
}

function dadosDoForm(st) {
  const v = valorAtual(st);
  const dados = {
    servicoId: f.servicoId, data: f.data, periodo: f.periodo, duracao: seisF() ? 6 : 12, observacao: f.observacao.trim(),
    status: f.status, trocadoCom: f.status === 'trocado' ? f.trocadoCom.trim() : '',
  };
  if (f.periodo === 'pers') { dados.inicio = f.inicio; dados.fim = f.fim; }
  if (seisF()) { dados.inicio = f.inicio; dados.fim = f.fim; }
  if (f.valorManual) { dados.valor = v; dados.valorManual = true; } else { dados.valor = undefined; dados.valorManual = false; }
  return dados;
}

function validar() {
  if (!f.servicoId) return 'Escolha o serviço.';
  if (!f.data) return 'Escolha a data.';
  if (f.periodo === 'pers' && (!f.inicio || !f.fim)) return 'Preencha o horário de início e fim.';
  if (seisF() && !f.inicio) return 'Preencha o horário de início.';
  if (f.valorManual && lerValor(f.valorTxt) < 0) return 'O valor não pode ser negativo.';
  if (f.repetir) {
    if (!f.rec.dataInicio) return 'A repetição precisa de uma data de início.';
    if (f.rec.padrao === 'semanal' && !f.rec.diasSemana.length) return 'Escolha ao menos um dia da semana.';
    if (f.rec.terminoTipo === 'data' && (!f.rec.dataFim || f.rec.dataFim < f.rec.dataInicio)) return 'A data de término precisa ser depois do início.';
  }
  return '';
}

function dadosRec() {
  const r = { ...f.rec };
  // Período, duração e horário vêm do plantão, não do padrão de repetição.
  delete r.duracao; delete r.periodo; delete r.inicio; delete r.fim; delete r.servicoId; delete r.valor; delete r.observacao;
  if (r.padrao === 'mensal') {
    const { d } = parseData(f.data);
    r.diaMes = d; r.ordem = Math.min(5, Math.ceil(d / 7)); r.diaSemanaMes = diaSemana(f.data);
  }
  r.intervalo = Number(r.intervalo) || 1;
  r.cicloDias = Number(r.cicloDias) || 2;
  r.ocorrencias = Number(r.ocorrencias) || 10;
  if (r.terminoTipo !== 'data') r.dataFim = null;
  return r;
}

// O outro período do mesmo serviço na mesma data, se o salvar for unir os dois em 24h.
function vaiUnir(st) {
  if (!unir24hLigado(st) || f.repetir) return null;
  if (f.periodo !== 'dia' && f.periodo !== 'noite') return null;
  if (f.status === 'cancelado' || f.status === 'trocado' || f.status === 'pago') return null;
  if (seisF()) {
    const atual6 = f.id ? st.plantoes.find((p) => p.id === f.id) : null;
    if (atual6 && atual6.naoUnir && f.data === f.dataOriginal) return null;
    const x = st.plantoes.find((o) => o.id !== f.id && o.servicoId === f.servicoId && o.data === f.data && eh6h(o) && o.periodo === f.periodo
      && o.status !== 'cancelado' && o.status !== 'trocado' && o.status !== 'pago' && !o.naoUnir && !o.calote
      && !(o.recorrenciaId && f.recorrenciaId));
    if (!x) return null;
    const outra = f.periodo === 'dia' ? 'noite' : 'dia';
    const completa = st.plantoes.some((o) => o.id !== f.id && o.servicoId === f.servicoId && o.data === f.data && o.periodo === outra && !eh6h(o)
      && o.status !== 'cancelado' && o.status !== 'trocado' && o.status !== 'pago' && !o.naoUnir && !o.calote);
    return { ...x, seis: true, completa };
  }
  const atual = f.id ? st.plantoes.find((p) => p.id === f.id) : null;
  if (atual && atual.naoUnir && f.data === f.dataOriginal) return null;
  const outro = f.periodo === 'dia' ? 'noite' : 'dia';
  return st.plantoes.find((x) => x.id !== f.id && x.servicoId === f.servicoId && x.data === f.data && x.periodo === outro
    && x.status !== 'cancelado' && x.status !== 'trocado' && x.status !== 'pago' && !x.naoUnir && !x.calote && !eh6h(x)
    && !(x.recorrenciaId && f.recorrenciaId)) || null;
}

// Roda a mudança e depois une dia + noite do mesmo serviço nas datas tocadas.
// `meio` guarda o estado entre os dois passos, para o botão SEPARAR.
function mudarEUnir(fn, alvos) {
  let meio = null;
  const r = store.mudar((s) => {
    const res = fn(s);
    meio = JSON.stringify(s);
    return { res, unidos: unirNasDatas(s, alvos(s, res)) };
  });
  return { ...r, meio };
}

function avisoComUniao(texto, unidos, meio) {
  if (!unidos.length) return aviso(texto);
  const extra = textoUniao(unidos);
  const ids = unidos.flatMap((u) => u.ids);
  aviso(`${texto} ${extra}`, {
    texto: 'SEPARAR',
    fazer: () => {
      const st = JSON.parse(meio);
      marcarSeparados(st, ids);
      store.substituir(st);
      aviso('Mantidos separados, como você lançou.');
    },
  });
}

// Aplica a marca de calote do formulário no plantão salvo (dentro da mesma mudança).
function comCalote(c, fn) {
  if (!c) return fn;
  return (s) => {
    const r = fn(s);
    const p = s.plantoes.find((x) => x.id === c.id);
    if (p) {
      if (c.ativo && podeCalote(p, hoje())) marcarCalote(s, [c.id], { obs: c.obs }, hoje());
      else if (p.calote) tirarCalote(s, [c.id]);
    }
    return r;
  };
}

function msgCalote(c, padrao) {
  if (!c) return padrao;
  const p = store.state.plantoes.find((x) => x.id === c.id);
  const agora = !!(p && p.calote);
  if (agora && !c.tinha) return 'Plantão salvo e marcado como calote.';
  if (!agora && c.tinha) return 'Plantão salvo, sem a marca de calote.';
  return padrao;
}

async function salvar() {
  const st = store.state;
  const erro = validar();
  if (erro) return aviso(erro);
  const dados = dadosDoForm(st);
  const cal = f.id ? { id: f.id, ativo: !!f.calote, tinha: !!f.caloteTinha, obs: String(f.caloteObs || '') } : null;
  // Depois de salvar, volta ao calendário do mês do plantão.
  const voltarPara = `#calendario-${chaveMes(f.data)}`;

  // Novo plantão
  if (!f.id) {
    if (f.repetir) {
      const r = dadosRec();
      const { res: rec, unidos, meio } = mudarEUnir((s) => criarRecorrencia(s, {
        ...dados, ...r, valor: dados.valorManual ? dados.valor : null, inicio: f.inicio, fim: f.fim, dataInicio: r.dataInicio,
      }, hoje()), (s) => alvosDoServico(s, dados.servicoId));
      const n = store.state.plantoes.filter((p) => p.recorrenciaId === rec.id).length;
      f = null;
      avisoComUniao(`Plantão fixo criado: ${n} plantões nos próximos 12 meses.`, unidos, meio);
    } else {
      const { unidos, meio } = mudarEUnir((s) => salvarPlantao(s, dados), () => [dados]);
      f = null;
      avisoComUniao('Plantão salvo.', unidos, meio);
    }
    location.hash = voltarPara;
    return;
  }

  // Edição de plantão avulso
  if (!f.recorrenciaId) {
    if (f.repetir) {
      const r = dadosRec();
      const orig = st.plantoes.find((p) => p.id === f.id);
      const manter = orig && (orig.status === 'pago' || orig.status === 'realizado');
      const id = f.id, dataAtual = f.data;
      const { unidos, meio } = mudarEUnir(comCalote(cal, (s) => {
        if (manter) salvarPlantao(s, { ...dados, id });
        else excluirPlantao(s, id);
        return criarRecorrencia(s, {
          ...dados, ...r, valor: dados.valorManual ? dados.valor : null, inicio: f.inicio, fim: f.fim,
          dataInicio: manter && r.dataInicio <= dataAtual ? somaDias(dataAtual, 1) : r.dataInicio,
        }, hoje());
      }), (s) => alvosDoServico(s, dados.servicoId));
      avisoComUniao('Virou plantão fixo.', unidos, meio);
    } else {
      const extra = f.data !== f.dataOriginal ? { naoUnir: false } : {};
      const { unidos, meio } = mudarEUnir(comCalote(cal, (s) => salvarPlantao(s, { ...dados, ...extra, id: f.id })), () => [dados]);
      avisoComUniao(msgCalote(cal, 'Plantão salvo.'), unidos, meio);
    }
    f = null;
    location.hash = voltarPara;
    return;
  }

  // Edição de plantão fixo: perguntar o alcance.
  const mudouPadrao = JSON.stringify(pickRec(f.rec)) !== f.recOriginal;
  if (f.data !== f.dataOriginal) {
    if (mudouPadrao) return aviso('Mude a data ou a repetição, uma de cada vez.');
    const ok = await confirmar('MOVER PLANTÃO FIXO', `Só este plantão vai de ${dataBR(f.dataOriginal)} para ${dataBR(f.data)}. Os outros da série continuam iguais.`, 'Mover só este');
    if (!ok) return;
    const id = f.id;
    const { unidos, meio } = mudarEUnir(comCalote(cal, (s) => editarSerie(s, id, { ...dados, naoUnir: false, inicio: dados.inicio || f.inicio, fim: dados.fim || f.fim }, null, 'este', hoje())), () => [dados]);
    f = null;
    avisoComUniao(`Plantão movido para ${dataBR(dados.data)}.`, unidos, meio);
    location.hash = voltarPara;
    return;
  }
  const opcoes = [];
  if (!mudouPadrao) opcoes.push({ valor: 'este', texto: 'Só este plantão' });
  opcoes.push({ valor: 'proximos', texto: 'Este e os próximos' });
  opcoes.push({ valor: 'todos', texto: 'Todos os plantões da série' });
  const escopo = await dialogo({
    titulo: 'ALTERAR PLANTÃO FIXO',
    texto: mudouPadrao
      ? 'Você mudou a repetição. Ela vale a partir deste plantão ou para a série toda. Plantões já realizados ou pagos não mudam.'
      : 'Onde aplicar a mudança? Plantões já realizados ou pagos não mudam.',
    opcoes,
  });
  if (!escopo) return;
  const r = dadosRec();
  const sidAntes = f.servicoOriginal || dados.servicoId;
  const { unidos, meio } = mudarEUnir(
    comCalote(cal, (s) => editarSerie(s, f.id, { ...dados, inicio: dados.inicio || f.inicio, fim: dados.fim || f.fim }, r, escopo, hoje())),
    (s) => (escopo === 'este' ? [dados] : [...alvosDoServico(s, dados.servicoId), ...alvosDoServico(s, sidAntes)]),
  );
  f = null;
  avisoComUniao(msgCalote(cal, 'Plantão salvo.'), unidos, meio);
  location.hash = voltarPara;
}

async function excluir() {
  // Depois de excluir, volta ao calendário do mês do plantão.
  const voltarPara = `#calendario-${chaveMes(f.data)}`;
  if (f.recorrenciaId) {
    const escopo = await dialogo({
      titulo: 'EXCLUIR PLANTÃO FIXO',
      texto: 'Plantões já realizados ou pagos continuam no histórico.',
      opcoes: [
        { valor: 'este', texto: 'Só este plantão', estilo: 'perigo' },
        { valor: 'proximos', texto: 'Este e os próximos', estilo: 'perigo' },
        { valor: 'todos', texto: 'Todos os plantões da série', estilo: 'perigo' },
      ],
    });
    if (!escopo) return;
    store.mudar((s) => excluirSerie(s, f.id, escopo));
  } else {
    const ok = await confirmar('EXCLUIR PLANTÃO', `Excluir o plantão de ${dataBR(f.data)}?`, 'Excluir', true);
    if (!ok) return;
    store.mudar((s) => excluirPlantao(s, f.id));
  }
  f = null;
  aviso('Plantão excluído.');
  location.hash = voltarPara;
}

async function duplicar() {
  const r = await dialogo({
    titulo: 'DUPLICAR PLANTÃO',
    texto: 'Cria um plantão igual, avulso, na data escolhida.',
    conteudo: `<input class="entrada mono" type="date" id="dup-data" value="${esc(somaDias(f.data, 7))}" aria-label="Nova data">`,
    opcoes: [{ valor: 'ok', texto: 'Duplicar' }],
    coletar: (el) => el.querySelector('#dup-data').value,
  });
  if (!r || !r.dados) return;
  const id = f.id;
  const { res: novo, unidos, meio } = mudarEUnir((s) => duplicarPlantao(s, id, r.dados), (s, p) => (p ? [p] : []));
  f = null;
  avisoComUniao(`Plantão duplicado para ${dataBR(r.dados)}.`, unidos, meio);
  location.hash = unidos.length ? `#plantao-${unidos[0].p.id}` : `#plantao-${novo.id}`;
}
