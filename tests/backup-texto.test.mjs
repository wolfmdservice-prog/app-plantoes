import test from 'node:test';
import assert from 'node:assert/strict';
import { estadoVazio, dadosExemplo, textoBackup, validarBackup, exportar } from '../js/store.js';

test('backup em texto tem cabeçalho legível e volta igual na importação', () => {
  const st = dadosExemplo ? dadosExemplo() : estadoVazio();
  const txt = textoBackup(st, new Date(2026, 11, 13, 0, 21));
  assert.match(txt, /^BACKUP DO APP DE PLANTÕES\n/);
  assert.match(txt, /Para restaurar: Ajustes > Backup > Importar backup/);
  const cab = txt.slice(0, txt.indexOf('{'));
  assert.ok(!cab.includes('}'));
  const volta = validarBackup(txt);
  assert.equal(volta.servicos.length, st.servicos.length);
  assert.equal(volta.plantoes.length, st.plantoes.length);
  assert.deepEqual(volta.plantoes.map((p) => p.id), st.plantoes.map((p) => p.id));
});

test('importação ainda aceita o .json antigo e recusa texto qualquer', () => {
  const st = dadosExemplo ? dadosExemplo() : estadoVazio();
  assert.equal(validarBackup(exportar(st)).plantoes.length, st.plantoes.length);
  assert.throws(() => validarBackup('lista de compras: arroz, feijão'));
});
