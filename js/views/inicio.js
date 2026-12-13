// Primeiro uso: começar com dados de exemplo ou vazio.

import { store, dadosExemplo, estadoVazio } from '../store.js';
import { hoje } from '../util.js';
import { ICONES, CIRCUITO } from '../ui.js';

export function render() {
  return `<div class="app" style="padding-bottom:24px">
    ${CIRCUITO}
    <div class="inicio">
      <div class="marca">${ICONES.chip}<div><b>PLANTÃOZÃO</b><small>ESCALA · RECEBIMENTOS</small></div></div>
      <h1>Seus plantões e quanto entra em cada mês.</h1>
      <p>Cadastre os hospitais com o valor e a regra de pagamento de cada um. Lance os plantões no calendário e o app mostra quanto você recebe e quando.</p>
      <p>Tudo fica guardado só neste aparelho. Dá para fazer backup em Ajustes.</p>
      <button type="button" class="btn" data-acao="exemplo">VER COM DADOS DE EXEMPLO</button>
      <button type="button" class="btn sec2" data-acao="vazio">COMEÇAR DO ZERO</button>
      <button type="button" class="btn sec2" data-acao="backup">TENHO UM BACKUP</button>
      <p class="peq">Os exemplos usam três hospitais fictícios com valores inventados. Você apaga tudo com um toque em Ajustes.</p>
    </div>
  </div>`;
}

export function ligar(raiz) {
  raiz.firstElementChild.addEventListener('click', (e) => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    if (b.dataset.acao === 'exemplo') {
      store.substituir(dadosExemplo(hoje()));
      location.hash = '#calendario';
      return;
    }
    const st = estadoVazio();
    st.iniciado = true;
    store.substituir(st);
    location.hash = b.dataset.acao === 'backup' ? '#ajustes' : '#servico-novo';
  });
}
