// Desenha cada tela com os dados de exemplo para pegar erros de execução.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosExemplo, estadoVazio } from '../js/store.js';
import { chaveMes } from '../js/util.js';
import * as calendario from '../js/views/calendario.js';
import * as dia from '../js/views/dia.js';
import * as plantao from '../js/views/plantao.js';
import * as recebimentos from '../js/views/recebimentos.js';
import * as servicos from '../js/views/servicos.js';
import * as servico from '../js/views/servico.js';
import * as ajustes from '../js/views/ajustes.js';
import * as inicio from '../js/views/inicio.js';

const HOJE = '2026-11-20';
let visita = 0;
function ctx(st, nome, arg = '') {
  visita++;
  return { st, rota: { nome, arg }, visita, hoje: HOJE, mesAtual: chaveMes(HOJE) };
}

test('todas as telas desenham com dados de exemplo', () => {
  const st = dadosExemplo(HOJE);
  const p = st.plantoes.find((x) => x.recorrenciaId);
  const avulso = st.plantoes.find((x) => !x.recorrenciaId);
  const casos = [
    [calendario, 'calendario', ''], [calendario, 'calendario', '2026-12'], [calendario, 'calendario', '2027-02'],
    [dia, 'dia', HOJE], [dia, 'dia', p.data],
    [plantao, 'novo', HOJE], [plantao, 'novo', `${HOJE}-noite`], [plantao, 'plantao', p.id], [plantao, 'plantao', avulso.id], [plantao, 'plantao', 'naoexiste'],
    [recebimentos, 'recebimentos', ''], [recebimentos, 'recebimentos', '2027-01'],
    [servicos, 'servicos', ''], [servico, 'servico', ''], [servico, 'servico', st.servicos[1].id],
    [ajustes, 'ajustes', ''], [inicio, 'inicio', ''],
  ];
  for (const [tela, nome, arg] of casos) {
    const html = tela.render(ctx(st, nome, arg));
    assert.ok(html.length > 200, `${nome}-${arg}`);
    assert.ok(!/undefined|NaN/.test(html.replace(/data-[a-z-]+="[^"]*"/g, '')), `texto estranho em ${nome}-${arg}: ${(html.match(/.{60}(undefined|NaN).{60}/) || [])[0]}`);
  }
});

test('telas desenham com o app vazio', () => {
  const st = estadoVazio();
  st.iniciado = true;
  for (const [tela, nome] of [[calendario, 'calendario'], [recebimentos, 'recebimentos'], [servicos, 'servicos'], [plantao, 'novo'], [ajustes, 'ajustes']]) {
    const html = tela.render(ctx(st, nome, ''));
    assert.ok(!/undefined|NaN/.test(html), nome);
  }
});

test('calendário de dezembro de 2026 tem 5 ou 6 semanas e marca feriado', () => {
  const st = dadosExemplo(HOJE);
  const html = calendario.render(ctx(st, 'calendario', '2026-12'));
  const dias = (html.match(/class="dia[ "]/g) || []).length;
  assert.ok(dias === 35 || dias === 42, String(dias));
  assert.match(html, /feriado: Natal/);
});
