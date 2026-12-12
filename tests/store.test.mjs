import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estadoVazio, salvarServico, salvarPlantao, criarRecorrencia, excluirSerie, editarSerie,
  marcarRecebido, desmarcarRecebido, dadosExemplo, exportar, validarBackup, pausarRecorrencia, retomarRecorrencia,
} from '../js/store.js';
import { resumoMes, lotes, valorSugerido, conflitos } from '../js/calculos.js';

const HOJE = '2026-11-24';

function base() {
  const st = estadoVazio();
  const hsp = salvarServico(st, { nome: 'Hospital Aurora', sigla: 'AUR', valores: { dia: 1400, noite: 1500, h24: 2900, hora: 116.67, adicional: 0 }, regra: { tipo: 'diaFixo', dia: 10 }, ajuste: 'adiar' });
  const stp = salvarServico(st, { nome: 'Santa Clara', sigla: 'SCL', valores: { dia: 1200, noite: 1300, h24: 2500, hora: 100, adicional: 200 }, descontoPct: 10, regra: { tipo: 'fechamento', fecha: 25, dia: 15 }, ajuste: 'adiar' });
  return { st, hsp, stp };
}

test('plantão herda valor, horário e data de pagamento do serviço', () => {
  const { st, hsp } = base();
  const p = salvarPlantao(st, { servicoId: hsp.id, data: '2026-11-24', periodo: 'noite' });
  assert.equal(p.valor, 1500);
  assert.equal(p.inicio, '19:00');
  assert.equal(p.fim, '07:00');
  assert.equal(p.dataPagamento, '2026-12-10');
});

test('adicional de fim de semana e valor por hora', () => {
  const { stp, hsp } = base();
  assert.equal(valorSugerido(stp, 'dia', '2026-11-28'), 1400); // sábado
  assert.equal(valorSugerido(stp, 'dia', '2026-11-27'), 1200);
  assert.equal(valorSugerido(hsp, 'pers', '2026-11-27', '07:00', '13:00'), 700.02);
});

test('resumo do mês separa a receber e produzido', () => {
  const { st, hsp, stp } = base();
  salvarPlantao(st, { servicoId: hsp.id, data: '2026-10-20', periodo: 'dia' }); // paga 10/11
  salvarPlantao(st, { servicoId: stp.id, data: '2026-10-26', periodo: 'dia' }); // fecha 25/10 → 15/12
  salvarPlantao(st, { servicoId: hsp.id, data: '2026-11-03', periodo: 'noite' }); // paga 10/12
  const nov = resumoMes(st, '2026-11', HOJE);
  assert.equal(nov.aReceber.total, 1400);
  assert.equal(nov.aReceber.vencido, 1400);
  assert.equal(nov.produzido, 1500);
  const dez = resumoMes(st, '2026-12', HOJE);
  assert.equal(dez.aReceber.total, 2700);
  assert.equal(resumoMes(st, '2026-12', HOJE, 'liquido').aReceber.total, 1500 + 1080);
});

test('marcar lote recebido e desfazer', () => {
  const { st, hsp } = base();
  salvarPlantao(st, { servicoId: hsp.id, data: '2026-10-20', periodo: 'dia' });
  salvarPlantao(st, { servicoId: hsp.id, data: '2026-10-21', periodo: 'dia' });
  const [l] = lotes(st, HOJE);
  assert.equal(l.plantoes.length, 2);
  marcarRecebido(st, l.id, 2800, '2026-11-10');
  assert.ok(st.plantoes.every((p) => p.status === 'pago'));
  assert.equal(resumoMes(st, '2026-11', HOJE).aReceber.recebido, 2800);
  desmarcarRecebido(st, l.id, HOJE);
  assert.equal(resumoMes(st, '2026-11', HOJE).aReceber.vencido, 2800);
});

test('recorrência gera ocorrências e respeita exceções', () => {
  const { st, hsp } = base();
  criarRecorrencia(st, { servicoId: hsp.id, periodo: 'noite', padrao: 'semanal', diasSemana: [2], dataInicio: '2026-11-03' }, HOJE);
  const ocorr = st.plantoes.filter((p) => p.recorrenciaId);
  assert.ok(ocorr.length >= 54 && ocorr.length <= 57, String(ocorr.length));
  const alvo = ocorr.find((p) => p.data === '2026-11-17');
  excluirSerie(st, alvo.id, 'este');
  assert.ok(!st.plantoes.some((p) => p.data === '2026-11-17'));
  // gerar de novo não recria a exceção
  retomarRecorrencia(st, st.recorrencias[0].id, HOJE);
  assert.ok(!st.plantoes.some((p) => p.data === '2026-11-17'));
});

test('editar "este e os próximos" divide a série', () => {
  const { st, hsp, stp } = base();
  criarRecorrencia(st, { servicoId: hsp.id, periodo: 'noite', padrao: 'semanal', diasSemana: [2], dataInicio: '2026-11-03' }, HOJE);
  const alvo = st.plantoes.find((p) => p.data === '2026-12-01');
  editarSerie(st, alvo.id, { servicoId: stp.id, periodo: 'noite', data: '2026-12-01' }, { padrao: 'semanal', diasSemana: [2], intervalo: 1 }, 'proximos', HOJE);
  assert.equal(st.recorrencias.length, 2);
  assert.equal(st.plantoes.find((p) => p.data === '2026-11-24').servicoId, hsp.id);
  assert.equal(st.plantoes.find((p) => p.data === '2026-12-01').servicoId, stp.id);
  assert.equal(st.plantoes.find((p) => p.data === '2026-12-08').servicoId, stp.id);
  assert.equal(st.plantoes.filter((p) => p.data === '2026-12-08').length, 1);
});

test('excluir "todos" mantém o histórico realizado', () => {
  const { st, hsp } = base();
  criarRecorrencia(st, { servicoId: hsp.id, periodo: 'noite', padrao: 'semanal', diasSemana: [2], dataInicio: '2026-11-03' }, HOJE);
  st.plantoes.find((p) => p.data === '2026-11-03').status = 'realizado';
  excluirSerie(st, st.plantoes[0].id, 'todos');
  assert.equal(st.plantoes.length, 1);
  assert.equal(st.plantoes[0].recorrenciaId, null);
  assert.equal(st.recorrencias.length, 0);
});

test('pausar remove só os futuros agendados', () => {
  const { st, hsp } = base();
  criarRecorrencia(st, { servicoId: hsp.id, periodo: 'noite', padrao: 'semanal', diasSemana: [2], dataInicio: '2026-11-03' }, HOJE);
  pausarRecorrencia(st, st.recorrencias[0].id, HOJE);
  assert.deepEqual(st.plantoes.map((p) => p.data), ['2026-11-03', '2026-11-10', '2026-11-17']);
});

test('conflito no mesmo período do dia', () => {
  const { st, hsp, stp } = base();
  salvarPlantao(st, { servicoId: hsp.id, data: '2026-11-24', periodo: '24h' });
  assert.equal(conflitos(st, { data: '2026-11-24', periodo: 'noite', servicoId: stp.id }, st.ajustes).length, 1);
  assert.equal(conflitos(st, { data: '2026-11-25', periodo: 'noite', servicoId: stp.id }, st.ajustes).length, 0);
});

test('dados de exemplo e backup ida e volta', () => {
  const st = dadosExemplo(HOJE);
  assert.equal(st.servicos.length, 3);
  assert.ok(st.plantoes.length > 50);
  const volta = validarBackup(exportar(st));
  assert.equal(volta.plantoes.length, st.plantoes.length);
  assert.throws(() => validarBackup('{"x":1}'));
  assert.throws(() => validarBackup('não é json'));
});
