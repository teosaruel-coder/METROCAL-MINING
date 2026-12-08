// MetroCal - Aplicativo de Metrologia e Calibração
// Cálculo de incerteza conforme GUM (u_A = s/√n, combinação RSS, U = k*uc com k=2)
// 4 repetições antes + 4 depois

const STORAGE_EQUIP = 'metrocal_equipments';
const STORAGE_CALIB = 'metrocal_calibrations';
const STORAGE_STD = 'metrocal_standards';

let equipments = JSON.parse(localStorage.getItem(STORAGE_EQUIP) || '[]');
let calibrations = JSON.parse(localStorage.getItem(STORAGE_CALIB) || '[]');
let standardsDB = JSON.parse(localStorage.getItem(STORAGE_STD) || '[]');

function saveEquip() { localStorage.setItem(STORAGE_EQUIP, JSON.stringify(equipments)); }
function saveCalib() { localStorage.setItem(STORAGE_CALIB, JSON.stringify(calibrations)); }
function saveStandards() { localStorage.setItem(STORAGE_STD, JSON.stringify(standardsDB)); }

function showSection(id) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  if (id === 'dashboard') updateDashboard();
  if (id === 'equipamentos') renderEquipList();
  if (id === 'padroes') renderStdList();
  if (id === 'calibracao') {
    populateEquipSelect();
    updatePointStandardSelects();
  }
  if (id === 'historico') renderHistory();
}

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stdDev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const variance = arr.reduce((sum, val) => sum + Math.pow(val - m, 2), 0) / (arr.length - 1);
  return Math.sqrt(variance);
}

function typeAUncertainty(readings) {
  const n = readings.length;
  if (n < 2) return 0;
  return stdDev(readings) / Math.sqrt(n);
}

function typeBUncertainty(value, dist, k = 2) {
  if (!value || value <= 0) return 0;
  switch (dist) {
    case 'rect': return value / Math.sqrt(3);
    case 'normal': return value / k;
    case 'triang': return value / Math.sqrt(6);
    default: return value / Math.sqrt(3);
  }
}

function combinedUncertainty(uncertainties) {
  const sumSq = uncertainties.reduce((sum, u) => sum + u * u, 0);
  return Math.sqrt(sumSq);
}

// Arredondamento metrológico: U com 2 algarismos significativos, média alinhada
function significantDigits(value, digits = 2) {
  if (value === 0) return 0;
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const factor = Math.pow(10, digits - 1 - magnitude);
  return Math.round(value * factor) / factor;
}

function decimalPlacesFromUncertainty(u) {
  if (u === 0) return 5;
  const mag = Math.floor(Math.log10(Math.abs(u)));
  return Math.max(0, 1 - mag); // 2 significant digits → decimal places
}

function formatMetrological(value, uncertainty, resolution = 0) {
  if (!isFinite(value) || !isFinite(uncertainty)) return { value: value.toFixed(4), uncertainty: uncertainty.toFixed(4) };
  let uRounded = significantDigits(uncertainty, 2);
  let decimals = decimalPlacesFromUncertainty(uRounded);
  
  // Não reportar mais casas que a resolução permite
  if (resolution > 0) {
    const resDecimals = Math.max(0, -Math.floor(Math.log10(resolution)));
    decimals = Math.min(decimals, resDecimals);
    // Reajusta U se necessário para ficar na mesma casa
    const factor = Math.pow(10, decimals);
    uRounded = Math.ceil(uRounded * factor) / factor;
  }
  
  const factor = Math.pow(10, decimals);
  const valueRounded = Math.round(value * factor) / factor;
  
  return {
    value: valueRounded.toFixed(decimals),
    uncertainty: uRounded.toFixed(decimals),
    decimals
  };
}

// Equipamentos
function setupEquipForm() {
  const form = document.getElementById('equip-form');
  if (!form) return;

  const chk = document.getElementById('equip-has420');
  const fields = document.getElementById('range420-fields');
  if (chk && fields) {
    chk.addEventListener('change', () => {
      fields.style.display = chk.checked ? 'block' : 'none';
    });
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const has420 = document.getElementById('equip-has420')?.checked || false;
    const equip = {
      id: document.getElementById('equip-id').value.trim(),
      type: document.getElementById('equip-type').value,
      range: document.getElementById('equip-range').value,
      resolution: parseFloat(document.getElementById('equip-resolution').value) || 0,
      location: document.getElementById('equip-location').value,
      serial: document.getElementById('equip-serial').value,
      has420: has420,
      processMin: has420 ? parseFloat(document.getElementById('equip-min').value) || 0 : null,
      processMax: has420 ? parseFloat(document.getElementById('equip-max').value) || 0 : null,
      unit: has420 ? document.getElementById('equip-unit').value.trim() : '',
      created: new Date().toISOString()
    };
    if (!equip.id) {
      alert('Informe a identificação do equipamento.');
      return;
    }
    if (equipments.some(e => e.id === equip.id)) {
      alert('Já existe equipamento com esta identificação.');
      return;
    }
    equipments.push(equip);
    saveEquip();
    form.reset();
    if (fields) fields.style.display = 'none';
    renderEquipList();
    updateDashboard();
    showSection('equipamentos');
    alert(`Equipamento "${equip.id}" cadastrado com sucesso!`);
  });
}

function renderEquipList() {
  const container = document.getElementById('equip-list');
  if (!container) return;
  if (!equipments.length) {
    container.innerHTML = '<p style="color:#666;">Nenhum equipamento cadastrado ainda. Preencha o formulário acima e clique em Salvar.</p>';
    return;
  }
  container.innerHTML = `
    <p><strong>${equipments.length} equipamento(s) cadastrado(s):</strong></p>
  ` + equipments.map(eq => `
    <div class="card">
      <strong>${eq.id}</strong> — ${eq.type.toUpperCase()}<br>
      Faixa: ${eq.range || '-'} | Resolução: ${eq.resolution || '-'}<br>
      Local: ${eq.location || '-'} | S/N: ${eq.serial || '-'}<br>
      ${eq.has420 ? `<strong>Saída 4-20 mA:</strong> ${eq.processMin} a ${eq.processMax} ${eq.unit || ''}` : 'Sem saída 4-20 mA'}
      <button onclick="deleteEquip('${eq.id}')" style="background:#c62828;margin-top:0.5rem;">Excluir</button>
    </div>
  `).join('');
}

function deleteEquip(id) {
  if (confirm('Excluir equipamento?')) {
    equipments = equipments.filter(e => e.id !== id);
    saveEquip();
    renderEquipList();
  }
}

function setupStdForm() {
  const form = document.getElementById('std-form');
  if (!form) return;
  form.addEventListener('submit', e => {
    e.preventDefault();
    const std = {
      id: document.getElementById('std-id').value.trim(),
      cert: document.getElementById('std-cert')?.value.trim() || '',
      validity: document.getElementById('std-validity')?.value || '',
      value: parseFloat(document.getElementById('std-value').value) || 0,
      u: parseFloat(document.getElementById('std-u').value) || 0,
      k: parseFloat(document.getElementById('std-k').value) || 2,
      created: new Date().toISOString()
    };
    if (!std.id) {
      alert('Informe a identificação do padrão.');
      return;
    }
    if (standardsDB.some(s => s.id === std.id)) {
      alert('Já existe padrão com esta identificação.');
      return;
    }
    standardsDB.push(std);
    saveStandards();
    form.reset();
    document.getElementById('std-k').value = '2';
    renderStdList();
    updatePointStandardSelects();
    alert(`Padrão "${std.id}" cadastrado com sucesso!`);
  });
}

function renderStdList() {
  const container = document.getElementById('std-list');
  if (!container) return;
  if (!standardsDB.length) {
    container.innerHTML = '<p style="color:#666;">Nenhum padrão cadastrado ainda.</p>';
    return;
  }
  container.innerHTML = `
    <p><strong>${standardsDB.length} padrão(ões) cadastrado(s):</strong></p>
  ` + standardsDB.map(s => `
    <div class="card">
      <strong>${s.id}</strong> ${s.cert ? `(Cert: ${s.cert})` : ''}<br>
      Valor: ${s.value} | U: ${s.u} (k=${s.k}) ${s.validity ? '| Validade: ' + s.validity : ''}
      <button onclick="deleteStandard('${s.id}')" style="background:#c62828;margin-top:0.5rem;">Excluir</button>
    </div>
  `).join('');
}

function deleteStandard(id) {
  if (confirm('Excluir padrão?')) {
    standardsDB = standardsDB.filter(s => s.id !== id);
    saveStandards();
    renderStdList();
    updatePointStandardSelects();
  }
}

function onEquipChange() {
  const equipId = document.getElementById('calib-equip').value;
  const equip = equipments.find(e => e.id === equipId);
  const box = document.getElementById('generate420-box');
  if (box) box.style.display = (equip && equip.has420) ? 'block' : 'none';
}

function generate420Points() {
  const equipId = document.getElementById('calib-equip').value;
  const equip = equipments.find(e => e.id === equipId);
  if (!equip || !equip.has420) return;

  const percents = [0, 25, 50, 75, 100];
  const mAValues = [4, 8, 12, 16, 20];
  const min = equip.processMin;
  const max = equip.processMax;
  const span = max - min;

  // Limpa pontos existentes
  document.getElementById('points-container').innerHTML = '';
  pointCount = 0;

  percents.forEach((p, i) => {
    const processValue = min + (span * p / 100);
    addPoint(processValue, mAValues[i], true);
  });
  alert('Pontos 4-20 mA gerados (0%, 25%, 50%, 75%, 100%).');
}

function populateEquipSelect() {
  const sel = document.getElementById('calib-equip');
  if (!sel) return;
  sel.innerHTML = '<option value="">Selecione...</option>' +
    equipments.map(e => `<option value="${e.id}">${e.id} - ${e.type}</option>`).join('');
}

// Padrões e Pontos
function removeStandard(btn) {
  btn.parentElement.remove();
}

function removeTypeB(btn) {
  btn.parentElement.remove();
}

function addStandard() {
  const cont = document.getElementById('standards-container');
  const div = document.createElement('div');
  div.className = 'standard-item';
  div.innerHTML = `
    <input type="text" placeholder="Identificação do Padrão" class="std-id">
    <input type="number" step="any" placeholder="Valor Nominal" class="std-value">
    <input type="number" step="any" placeholder="Incerteza Expandida U" class="std-u">
    <input type="number" step="any" placeholder="k" class="std-k" value="2">
    <button type="button" onclick="this.parentElement.remove(); updatePointStandardSelects();">Remover</button>
  `;
  cont.appendChild(div);
  // Atualiza selects quando o usuário digita no padrão
  div.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('input', updatePointStandardSelects);
  });
  updatePointStandardSelects();
}

function addTypeB() {
  const cont = document.getElementById('typeb-container');
  const div = document.createElement('div');
  div.className = 'typeb-item';
  div.innerHTML = `
    <input type="text" placeholder="Fonte (ex: Resolução)" class="tb-name">
    <input type="number" step="any" placeholder="Valor (meia-largura ou U)" class="tb-value">
    <select class="tb-dist">
      <option value="rect">Retangular (a/√3)</option>
      <option value="normal">Normal (U/k)</option>
      <option value="triang">Triangular (a/√6)</option>
    </select>
    <input type="number" step="any" placeholder="k" class="tb-k" value="2">
    <select class="tb-scope">
      <option value="both">Ambos (processo + mA)</option>
      <option value="proc">Só processo</option>
      <option value="ma">Só saída 4-20 mA</option>
    </select>
    <button type="button" onclick="this.parentElement.remove()">Remover</button>
  `;
  cont.appendChild(div);
}

let pointCount = 0;
function addPoint(preNominal = null, preMA = null, is420 = false) {
  pointCount++;
  const cont = document.getElementById('points-container');
  const div = document.createElement('div');
  div.className = 'point-block';
  div.dataset.point = pointCount;
  div.innerHTML = `
    <h4>Ponto ${pointCount}${is420 ? ' (4-20 mA)' : ''}</h4>
    <label>Valor do Padrão / Nominal (processo):</label>
    <input type="number" step="any" class="point-nominal" required value="${preNominal !== null ? preNominal : ''}">
    ${is420 ? `
    <label>Padrão utilizado para o PROCESSO:</label>
    <select class="point-standard-proc" onchange="autoFillNominal(this)">
      <option value="">Selecione o padrão de processo...</option>
    </select>
    <label>Padrão / Multímetro utilizado para a SAÍDA 4-20 mA:</label>
    <select class="point-standard-ma">
      <option value="">Selecione o padrão de corrente...</option>
    </select>
    <label>Valor esperado de corrente (mA):</label>
    <input type="number" step="any" class="point-expected-ma" value="${preMA !== null ? preMA : ''}" readonly style="background:#eee;">
    <div style="margin-top:0.8rem;"><strong>Leituras do instrumento (unidade de processo)</strong></div>
    <div class="readings">
      <div>
        <strong>ANTES (processo):</strong>
        ${[1,2,3,4].map(i => `<input type="number" step="any" class="before-proc" placeholder="Proc ${i}">`).join('')}
      </div>
      <div>
        <strong>DEPOIS (processo):</strong>
        ${[1,2,3,4].map(i => `<input type="number" step="any" class="after-proc" placeholder="Proc ${i}">`).join('')}
      </div>
    </div>
    <div style="margin-top:0.8rem;"><strong>Leituras da saída 4-20 mA (multímetro)</strong></div>
    <div class="readings">
      <div>
        <strong>ANTES (mA):</strong>
        ${[1,2,3,4].map(i => `<input type="number" step="any" class="before-ma" placeholder="mA ${i}">`).join('')}
      </div>
      <div>
        <strong>DEPOIS (mA):</strong>
        ${[1,2,3,4].map(i => `<input type="number" step="any" class="after-ma" placeholder="mA ${i}">`).join('')}
      </div>
    </div>
    ` : `
    <label>Padrão utilizado neste ponto:</label>
    <select class="point-standard" onchange="autoFillNominal(this)">
      <option value="">Selecione o padrão...</option>
    </select>
    <div class="readings">
      <div>
        <strong>ANTES do ajuste (4 leituras):</strong>
        ${[1,2,3,4].map(i => `<input type="number" step="any" class="before-r" placeholder="Leitura ${i}">`).join('')}
      </div>
      <div>
        <strong>DEPOIS do ajuste (4 leituras):</strong>
        ${[1,2,3,4].map(i => `<input type="number" step="any" class="after-r" placeholder="Leitura ${i}">`).join('')}
      </div>
    </div>
    `}
    <button type="button" onclick="this.parentElement.remove()">Remover Ponto</button>
  `;
  cont.appendChild(div);
  updatePointStandardSelects();
}

function autoFillNominal(select) {
  const idx = select.value;
  if (idx === '' || !standardsDB[idx]) return;
  const block = select.closest('.point-block');
  const nominalInput = block.querySelector('.point-nominal');
  if (nominalInput && !nominalInput.value) {
    nominalInput.value = standardsDB[idx].value;
  }
}

function updatePointStandardSelects() {
  const options = '<option value="">Selecione o padrão...</option>' +
    standardsDB.map((s, idx) => `<option value="${idx}">${s.id} (${s.value})</option>`).join('');

  document.querySelectorAll('.point-standard, .point-standard-proc, .point-standard-ma').forEach(sel => {
    const current = sel.value;
    sel.innerHTML = options;
    if (current) sel.value = current;
  });
}

// Cálculo principal
document.getElementById('calib-form').addEventListener('submit', e => {
  e.preventDefault();
  const equipId = document.getElementById('calib-equip').value;
  if (!equipId) { alert('Selecione um equipamento.'); return; }
  const equip = equipments.find(e => e.id === equipId);
  if (!equip) return;

  const date = document.getElementById('calib-date').value;
  const os = document.getElementById('calib-os')?.value.trim() || '';
  const tech = document.getElementById('calib-tech').value;
  const temp = document.getElementById('calib-temp').value;
  const hum = document.getElementById('calib-hum').value;

  // Fontes Tipo B globais
  const typeBSources = Array.from(document.querySelectorAll('.typeb-item')).map(item => ({
    name: item.querySelector('.tb-name').value || 'Tipo B',
    value: parseFloat(item.querySelector('.tb-value').value) || 0,
    dist: item.querySelector('.tb-dist').value,
    k: parseFloat(item.querySelector('.tb-k').value) || 2,
    scope: item.querySelector('.tb-scope')?.value || 'both'
  })).filter(tb => tb.value > 0);

  // Pontos
  const points = Array.from(document.querySelectorAll('.point-block')).map(block => {
    const nominal = parseFloat(block.querySelector('.point-nominal').value);
    const stdIdx = block.querySelector('.point-standard')?.value || block.querySelector('.point-standard-proc')?.value;
    const stdIdxMA = block.querySelector('.point-standard-ma')?.value;
    const expectedMA = block.querySelector('.point-expected-ma') ? parseFloat(block.querySelector('.point-expected-ma').value) : null;
    const is420 = !!block.querySelector('.before-ma');

    let beforeProc = [], afterProc = [], beforeMA = [], afterMA = [], before = [], after = [];
    if (is420) {
      beforeProc = Array.from(block.querySelectorAll('.before-proc')).map(i => parseFloat(i.value)).filter(v => !isNaN(v));
      afterProc = Array.from(block.querySelectorAll('.after-proc')).map(i => parseFloat(i.value)).filter(v => !isNaN(v));
      beforeMA = Array.from(block.querySelectorAll('.before-ma')).map(i => parseFloat(i.value)).filter(v => !isNaN(v));
      afterMA = Array.from(block.querySelectorAll('.after-ma')).map(i => parseFloat(i.value)).filter(v => !isNaN(v));
      before = beforeProc.length ? beforeProc : beforeMA;
      after = afterProc.length ? afterProc : afterMA;
    } else {
      before = Array.from(block.querySelectorAll('.before-r')).map(i => parseFloat(i.value)).filter(v => !isNaN(v));
      after = Array.from(block.querySelectorAll('.after-r')).map(i => parseFloat(i.value)).filter(v => !isNaN(v));
      // Para pontos normais, copia para beforeProc/afterProc para o resto do código tratar igual
      beforeProc = before.slice();
      afterProc = after.slice();
    }
    return { 
      nominal, expectedMA, is420, 
      stdIdx: stdIdx !== '' && stdIdx !== undefined ? parseInt(stdIdx) : null,
      stdIdxMA: stdIdxMA !== '' && stdIdxMA !== undefined ? parseInt(stdIdxMA) : null,
      before, after,
      beforeProc, afterProc, beforeMA, afterMA 
    };
  }).filter(p => !isNaN(p.nominal) && (p.before.length || p.after.length || p.beforeMA.length));

  if (!points.length) { alert('Adicione pelo menos um ponto com leituras.'); return; }

  // Processar cada ponto
  const results = points.map(p => {
    const processSet = (readings, refValue) => {
      if (!readings || readings.length < 2) return { mean: 0, std: 0, uA: 0, error: 0, n: readings?.length || 0, readings: readings || [] };
      const m = mean(readings);
      const s = stdDev(readings);
      const uA = typeAUncertainty(readings);
      const error = m - refValue;
      return { mean: m, std: s, uA, error, n: readings.length, readings };
    };

    // Processo
    const beforeProcRes = processSet(p.beforeProc, p.nominal);
    const afterProcRes = processSet(p.afterProc, p.nominal);
    // mA
    const beforeMARes = p.expectedMA !== null ? processSet(p.beforeMA, p.expectedMA) : null;
    const afterMARes = p.expectedMA !== null ? processSet(p.afterMA, p.expectedMA) : null;

    // Resultado principal
    const beforeRes = beforeProcRes.n >= 2 ? beforeProcRes : (beforeMARes || { mean: 0, std: 0, uA: 0, error: 0, n: 0, readings: [] });
    const afterRes = afterProcRes.n >= 2 ? afterProcRes : (afterMARes || { mean: 0, std: 0, uA: 0, error: 0, n: 0, readings: [] });

    // Incertezas Tipo B filtradas por escopo
    const uBProc = typeBSources
      .filter(tb => tb.scope === 'both' || tb.scope === 'proc')
      .map(tb => ({ name: tb.name, u: typeBUncertainty(tb.value, tb.dist, tb.k) }));

    const uBMA = typeBSources
      .filter(tb => tb.scope === 'both' || tb.scope === 'ma')
      .map(tb => ({ name: tb.name, u: typeBUncertainty(tb.value, tb.dist, tb.k) }));

    // Resolução do instrumento (aplica-se ao processo)
    if (equip.resolution > 0) {
      const halfRes = equip.resolution / 2;
      uBProc.push({
        name: 'Resolução do instrumento',
        u: halfRes / Math.sqrt(3)
      });
    }

    // Incerteza do padrão de PROCESSO
    let usedStandard = null;
    if (p.stdIdx !== null && standardsDB[p.stdIdx]) {
      usedStandard = standardsDB[p.stdIdx];
      const uStd = typeBUncertainty(usedStandard.u, 'normal', usedStandard.k);
      uBProc.push({
        name: `Padrão processo: ${usedStandard.id}${usedStandard.cert ? ' (Cert: ' + usedStandard.cert + (usedStandard.validity ? ', Val: ' + usedStandard.validity : '') + ')' : ''}`,
        u: uStd
      });
    }

    // Incerteza do padrão de CORRENTE (multímetro)
    let usedStandardMA = null;
    if (p.is420 && p.stdIdxMA !== null && standardsDB[p.stdIdxMA]) {
      usedStandardMA = standardsDB[p.stdIdxMA];
      const uStdMA = typeBUncertainty(usedStandardMA.u, 'normal', usedStandardMA.k);
      uBMA.push({
        name: `Padrão corrente: ${usedStandardMA.id}${usedStandardMA.cert ? ' (Cert: ' + usedStandardMA.cert + (usedStandardMA.validity ? ', Val: ' + usedStandardMA.validity : '') + ')' : ''}`,
        u: uStdMA
      });
    }

    // Lista combinada para exibição
    const uBList = [...uBProc, ...uBMA];

    // Cálculo de incerteza combinada SEPARADA
    const uABefore = beforeRes.uA || 0;
    const uAAfter = afterRes.uA || 0;
    const allUProcBefore = [uABefore, ...uBProc.map(b => b.u)];
    const allUProcAfter = [uAAfter, ...uBProc.map(b => b.u)];
    const ucProcBefore = combinedUncertainty(allUProcBefore);
    const ucProcAfter = combinedUncertainty(allUProcAfter);
    const UProcBefore = 2 * ucProcBefore;
    const UProcAfter = 2 * ucProcAfter;

    let ucMABefore = 0, ucMAAfter = 0, UMABefore = 0, UMAAfter = 0;
    if (p.is420 && beforeMARes && beforeMARes.n >= 2) {
      const allUMABefore = [beforeMARes.uA, ...uBMA.map(b => b.u)];
      const allUMAAfter = [afterMARes.uA, ...uBMA.map(b => b.u)];
      ucMABefore = combinedUncertainty(allUMABefore);
      ucMAAfter = combinedUncertainty(allUMAAfter);
      UMABefore = 2 * ucMABefore;
      UMAAfter = 2 * ucMAAfter;
    }

    // Mantém os valores principais baseados no processo (para compatibilidade)
    const ucBefore = ucProcBefore;
    const ucAfter = ucProcAfter;
    const UBefore = UProcBefore;
    const UAfter = UProcAfter;

    return {
      nominal: p.nominal,
      expectedMA: p.expectedMA,
      is420: p.is420,
      standard: usedStandard,
      standardMA: usedStandardMA,
      before: beforeRes,
      after: afterRes,
      beforeProc: beforeProcRes,
      afterProc: afterProcRes,
      beforeMA: beforeMARes,
      afterMA: afterMARes,
      uBList,
      uBProc,
      uBMA,
      ucBefore, UBefore,
      ucAfter, UAfter,
      ucProcBefore, UProcBefore,
      ucProcAfter, UProcAfter,
      ucMABefore, UMABefore,
      ucMAAfter, UMAAfter
    };
  });

  // Salvar calibração
  const calibRecord = {
    id: 'CAL-' + Date.now(),
    equipId,
    equipType: equip.type,
    date,
    os,
    tech,
    temp,
    hum,
    standardsUsed: standardsDB.filter((_, idx) => points.some(p => p.stdIdx === idx)),
    results,
    created: new Date().toISOString()
  };
  calibrations.unshift(calibRecord);
  saveCalib();

  // Mostrar resultados (PDF será gerado depois, sob demanda)
  displayResults(calibRecord, equip);
  // Não gera o PDF automaticamente — o usuário revisa os dados primeiro
});

function displayResults(record, equip) {
  const div = document.getElementById('results');
  div.style.display = 'block';
  let html = `<h3>Pré-visualização dos Resultados - ${record.id}</h3>`;
  html += `<p>Equipamento: ${equip.id} (${equip.type}) | Data: ${record.date} | Técnico: ${record.tech}</p>`;
  html += `<p>Condições: T=${record.temp || '-'}°C | UR=${record.hum || '-'}%</p>`;
  html += `<p style="background:#e3f2fd;padding:0.8rem;border-radius:6px;">Revise os valores abaixo (Média, Desvio Padrão e Tendência) antes de gerar o certificado.</p>`;

  record.results.forEach((r, idx) => {
    const resBefore = formatMetrological(r.before.mean, r.UBefore, equip.resolution);
    const resAfter = formatMetrological(r.after.mean, r.UAfter, equip.resolution);

    html += `<div class="card" style="border-left:5px solid #0d47a1;">`;
    html += `<h4>Ponto ${idx+1}${r.is420 ? ' (4-20 mA)' : ''} — Processo: <strong>${r.nominal}</strong>${r.expectedMA ? ` | Esperado: ${r.expectedMA} mA` : ''}</h4>`;
    const stdSource = r.uBList.find(b => b.name.startsWith('Padrão processo:'));
    const stdMASource = r.uBList.find(b => b.name.startsWith('Padrão corrente:'));
    if (stdSource) html += `<p><em>${stdSource.name}</em></p>`;
    if (stdMASource) html += `<p><em>${stdMASource.name}</em></p>`;

    if (r.is420 && r.beforeProc && r.beforeProc.n >= 2) {
      const rpB = formatMetrological(r.beforeProc.mean, r.UProcBefore || r.UBefore, equip.resolution);
      const rpA = formatMetrological(r.afterProc.mean, r.UProcAfter || r.UAfter, equip.resolution);
      html += `<h5>Processo — ANTES</h5>`;
      html += `<p>Média: ${r.beforeProc.mean.toFixed(5)} → <strong>${rpB.value} ± ${rpB.uncertainty}</strong><br>`;
      html += `s: ${r.beforeProc.std.toFixed(5)} | Tendência: ${r.beforeProc.error.toFixed(5)}<br>`;
      html += `<strong>U processo (k=2): ${r.UProcBefore ? r.UProcBefore.toFixed(5) : '-'}</strong></p>`;
      html += `<h5>Processo — DEPOIS</h5>`;
      html += `<p>Média: ${r.afterProc.mean.toFixed(5)} → <strong>${rpA.value} ± ${rpA.uncertainty}</strong><br>`;
      html += `s: ${r.afterProc.std.toFixed(5)} | Tendência: ${r.afterProc.error.toFixed(5)}<br>`;
      html += `<strong>U processo (k=2): ${r.UProcAfter ? r.UProcAfter.toFixed(5) : '-'}</strong></p>`;
    }
    if (r.is420 && r.beforeMA && r.beforeMA.n >= 2) {
      const rmB = formatMetrological(r.beforeMA.mean, r.UMABefore || r.UBefore, 0.001);
      const rmA = formatMetrological(r.afterMA.mean, r.UMAAfter || r.UAfter, 0.001);
      html += `<h5>Saída 4-20 mA — ANTES</h5>`;
      html += `<p>Média: ${r.beforeMA.mean.toFixed(5)} → <strong>${rmB.value} ± ${rmB.uncertainty} mA</strong><br>`;
      html += `s: ${r.beforeMA.std.toFixed(5)} | Tendência: ${r.beforeMA.error.toFixed(5)} mA<br>`;
      html += `<strong>U corrente (k=2): ${r.UMABefore ? r.UMABefore.toFixed(5) : '-'} mA</strong></p>`;
      html += `<h5>Saída 4-20 mA — DEPOIS</h5>`;
      html += `<p>Média: ${r.afterMA.mean.toFixed(5)} → <strong>${rmA.value} ± ${rmA.uncertainty} mA</strong><br>`;
      html += `s: ${r.afterMA.std.toFixed(5)} | Tendência: ${r.afterMA.error.toFixed(5)} mA<br>`;
      html += `<strong>U corrente (k=2): ${r.UMAAfter ? r.UMAAfter.toFixed(5) : '-'} mA</strong></p>`;
    }
    if (!r.is420) {
      html += `<h5>ANTES do ajuste</h5>`;
      html += `<p>Média: ${r.before.mean.toFixed(5)} → <strong>${resBefore.value} ± ${resBefore.uncertainty}</strong><br>`;
      html += `s: ${r.before.std.toFixed(5)} | Tendência: ${r.before.error.toFixed(5)}</p>`;
      html += `<h5>DEPOIS do ajuste</h5>`;
      html += `<p>Média: ${r.after.mean.toFixed(5)} → <strong>${resAfter.value} ± ${resAfter.uncertainty}</strong><br>`;
      html += `s: ${r.after.std.toFixed(5)} | Tendência: ${r.after.error.toFixed(5)}</p>`;
    }

    html += `<details style="margin-top:0.5rem;"><summary>Detalhes de incerteza (valores brutos)</summary>`;
    html += `<table style="margin-top:0.5rem;">
      <tr><th></th><th>u_A</th><th>u_c</th><th>U (k=2)</th></tr>
      <tr><td>ANTES (processo)</td><td>${r.before.uA.toFixed(5)}</td><td>${(r.ucProcBefore || r.ucBefore).toFixed(5)}</td><td>${(r.UProcBefore || r.UBefore).toFixed(5)}</td></tr>
      <tr><td>DEPOIS (processo)</td><td>${r.after.uA.toFixed(5)}</td><td>${(r.ucProcAfter || r.ucAfter).toFixed(5)}</td><td>${(r.UProcAfter || r.UAfter).toFixed(5)}</td></tr>
      ${r.is420 && r.UMABefore ? `<tr><td>ANTES (mA)</td><td>${r.beforeMA.uA.toFixed(5)}</td><td>${r.ucMABefore.toFixed(5)}</td><td>${r.UMABefore.toFixed(5)}</td></tr>
      <tr><td>DEPOIS (mA)</td><td>${r.afterMA.uA.toFixed(5)}</td><td>${r.ucMAAfter.toFixed(5)}</td><td>${r.UMAAfter.toFixed(5)}</td></tr>` : ''}
    </table>`;
    html += `<p><strong>Fontes Tipo B:</strong> ${r.uBList.map(b => `${b.name}: ${b.u.toFixed(5)}`).join(' | ') || 'Nenhuma'}</p>`;
    html += `<p style="font-size:0.85rem;color:#555;">Valores em negrito já estão arredondados (U com 2 algarismos significativos).</p>`;
    html += `</details></div>`;
  });

  html += `<button type="button" onclick="generateCertificatePDFFromLast()" class="primary" style="margin-top:1rem;font-size:1.1rem;padding:1rem;">Gerar Certificado de Calibração (PDF)</button>`;
  html += `<p style="font-size:0.85rem;color:#555;">O certificado será baixado automaticamente.</p>`;

  div.innerHTML = html;
  div.scrollIntoView({ behavior: 'smooth' });

  // Gera o gráfico de erro e incerteza
  renderErrorChart(record, equip);
  renderCalibrationCurveChart(record);

  // Curvas de calibração (ANTES e DEPOIS)
  const getCalibPoints = (useBefore) => record.results.map(r => {
    const set = useBefore 
      ? (r.beforeProc && r.beforeProc.n >= 2 ? r.beforeProc : r.before)
      : (r.afterProc && r.afterProc.n >= 2 ? r.afterProc : r.after);
    if (set && set.n >= 2) return { x: r.nominal, y: set.mean };
    return null;
  }).filter(p => p !== null);

  const pointsBefore = getCalibPoints(true);
  const pointsAfter = getCalibPoints(false);
  const regBefore = linearRegression(pointsBefore);
  const regAfter = linearRegression(pointsAfter);

  const chartContainer = document.getElementById('chart-container');
  if (chartContainer) {
    if (regBefore) {
      const div = document.createElement('div');
      div.className = 'card';
      div.style.cssText = 'margin-top:1rem;background:#e3f2fd;';
      div.innerHTML = `
        <h4>Curva de Calibração — ANTES</h4>
        <p><strong>Equação:</strong> y = ${regBefore.intercept.toFixed(4)} + ${regBefore.slope.toFixed(6)} · x</p>
        <p><strong>R²:</strong> ${regBefore.r2.toFixed(6)} (baseado em ${regBefore.n} pontos)</p>
      `;
      chartContainer.appendChild(div);
    }
    if (regAfter) {
      const div = document.createElement('div');
      div.className = 'card';
      div.style.cssText = 'margin-top:1rem;background:#f1f8e9;';
      div.innerHTML = `
        <h4>Curva de Calibração — DEPOIS</h4>
        <p><strong>Equação:</strong> y = ${regAfter.intercept.toFixed(4)} + ${regAfter.slope.toFixed(6)} · x</p>
        <p><strong>R²:</strong> ${regAfter.r2.toFixed(6)} (baseado em ${regAfter.n} pontos)</p>
      `;
      chartContainer.appendChild(div);
    }
  }

  // Armazena o registro atual para o botão
  window.currentCalibRecord = record;
  window.currentEquip = equip;
}

function renderCalibrationCurveChart(record) {
  const canvas = document.getElementById('calibCurveChart');
  if (!canvas || !record.results.length) return;

  if (window.calibCurveChartInstance) {
    window.calibCurveChartInstance.destroy();
  }

  const getPoints = (useBefore) => record.results.map(r => {
    const set = useBefore 
      ? (r.beforeProc && r.beforeProc.n >= 2 ? r.beforeProc : r.before)
      : (r.afterProc && r.afterProc.n >= 2 ? r.afterProc : r.after);
    if (set && set.n >= 2) return { x: r.nominal, y: set.mean };
    return null;
  }).filter(p => p !== null);

  const pointsBefore = getPoints(true);
  const pointsAfter = getPoints(false);

  if (pointsBefore.length < 2 && pointsAfter.length < 2) {
    canvas.style.display = 'none';
    return;
  }
  canvas.style.display = 'block';

  const datasets = [];
  let regBefore = null, regAfter = null;

  if (pointsBefore.length >= 2) {
    regBefore = linearRegression(pointsBefore);
    datasets.push({
      label: 'Média ANTES',
      data: pointsBefore,
      backgroundColor: '#0288d1',
      borderColor: '#01579b',
      pointRadius: 6
    });
    if (regBefore) {
      const minX = Math.min(...pointsBefore.map(p => p.x));
      const maxX = Math.max(...pointsBefore.map(p => p.x));
      datasets.push({
        label: `ANTES: y=${regBefore.intercept.toFixed(3)}+${regBefore.slope.toFixed(5)}x (R²=${regBefore.r2.toFixed(4)})`,
        data: [
          { x: minX, y: regBefore.intercept + regBefore.slope * minX },
          { x: maxX, y: regBefore.intercept + regBefore.slope * maxX }
        ],
        type: 'line',
        borderColor: '#01579b',
        borderWidth: 2,
        borderDash: [5, 5],
        pointRadius: 0,
        fill: false
      });
    }
  }

  if (pointsAfter.length >= 2) {
    regAfter = linearRegression(pointsAfter);
    datasets.push({
      label: 'Média DEPOIS',
      data: pointsAfter,
      backgroundColor: '#e65100',
      borderColor: '#bf360c',
      pointRadius: 6
    });
    if (regAfter) {
      const minX = Math.min(...pointsAfter.map(p => p.x));
      const maxX = Math.max(...pointsAfter.map(p => p.x));
      datasets.push({
        label: `DEPOIS: y=${regAfter.intercept.toFixed(3)}+${regAfter.slope.toFixed(5)}x (R²=${regAfter.r2.toFixed(4)})`,
        data: [
          { x: minX, y: regAfter.intercept + regAfter.slope * minX },
          { x: maxX, y: regAfter.intercept + regAfter.slope * maxX }
        ],
        type: 'line',
        borderColor: '#2e7d32',
        borderWidth: 2,
        pointRadius: 0,
        fill: false
      });
    }
  }

  const ctx = canvas.getContext('2d');
  window.calibCurveChartInstance = new Chart(ctx, {
    type: 'scatter',
    data: { datasets },
    options: {
      responsive: true,
      plugins: {
        title: { display: true, text: 'Curvas de Calibração (ANTES e DEPOIS)' },
        legend: { display: true, position: 'bottom' }
      },
      scales: {
        x: { title: { display: true, text: 'Valor Nominal' }, type: 'linear' },
        y: { title: { display: true, text: 'Média das Leituras' } }
      }
    }
  });
}

function renderErrorChart(record, equip) {
  const container = document.getElementById('chart-container');
  const canvas = document.getElementById('errorChart');
  if (!container || !canvas || !record.results.length) {
    if (container) container.style.display = 'none';
    return;
  }
  // Remove curvas anteriores
  container.querySelectorAll('.card').forEach(el => el.remove());
  container.style.display = 'block';

  if (window.errorChartInstance) {
    window.errorChartInstance.destroy();
  }

  const calibPoints = record.results
    .filter(r => r.after && r.after.n >= 2)
    .map(r => ({ x: r.nominal, y: r.after.mean }));
  const reg = linearRegression(calibPoints);

  const datasets = [
    {
      label: 'Erro ± U (ANTES)',
      data: record.results.map(r => ({ x: r.nominal, y: r.before.error || 0 })),
      backgroundColor: '#0288d1',
      borderColor: '#01579b',
      pointRadius: 6,
      pointHoverRadius: 8
    },
    {
      label: 'Erro ± U (DEPOIS)',
      data: record.results.map(r => ({ x: r.nominal, y: r.after.error || 0 })),
      backgroundColor: '#e65100',
      borderColor: '#bf360c',
      pointRadius: 6,
      pointHoverRadius: 8
    }
  ];

  // Calcula limites do eixo Y incluindo as barras de incerteza
  const yValues = [];
  record.results.forEach(r => {
    const eB = r.before.error || 0, uB = r.UBefore || 0;
    const eA = r.after.error || 0, uA = r.UAfter || 0;
    yValues.push(eB + uB, eB - uB, eA + uA, eA - uA);
  });
  const yMin = Math.min(...yValues);
  const yMax = Math.max(...yValues);
  const yPad = Math.max((yMax - yMin) * 0.2, 0.005);

  const ctx = canvas.getContext('2d');
  window.errorChartInstance = new Chart(ctx, {
    type: 'scatter',
    data: { datasets },
    options: {
      responsive: true,
      plugins: {
        title: { display: true, text: 'Erro de Medição com Incerteza Expandida (k=2)' },
        legend: { display: true }
      },
      scales: {
        x: { 
          title: { display: true, text: 'Valor Nominal' }, 
          type: 'linear',
          grace: '10%'
        },
        y: { 
          title: { display: true, text: 'Erro (Tendência)' }, 
          suggestedMin: yMin - yPad,
          suggestedMax: yMax + yPad
        }
      }
    },
    plugins: [{
      id: 'errorBars',
      afterDatasetsDraw(chart) {
        const { ctx, scales: { x, y } } = chart;
        record.results.forEach(r => {
          const xPos = x.getPixelForValue(r.nominal);
          const yAntes = r.before.error || 0;
          const uAntes = r.UBefore || 0;
          drawErrorBar(ctx, xPos - 4, y.getPixelForValue(yAntes), y.getPixelForValue(yAntes + uAntes), y.getPixelForValue(yAntes - uAntes), '#01579b');
          const yDepois = r.after.error || 0;
          const uDepois = r.UAfter || 0;
          drawErrorBar(ctx, xPos + 4, y.getPixelForValue(yDepois), y.getPixelForValue(yDepois + uDepois), y.getPixelForValue(yDepois - uDepois), '#bf360c');
        });
      }
    }]
  });
}

function linearRegression(points) {
  // points = [{x, y}, ...]
  const n = points.length;
  if (n < 2) return null;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
  points.forEach(p => {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumX2 += p.x * p.x;
    sumY2 += p.y * p.y;
  });
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  const rNum = (n * sumXY - sumX * sumY);
  const rDen = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
  const r = rDen === 0 ? 0 : rNum / rDen;
  const r2 = r * r;
  return { slope, intercept, r2, n };
}

function drawErrorBar(ctx, x, yCenter, yTop, yBot, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, yTop);
  ctx.lineTo(x, yBot);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 5, yTop);
  ctx.lineTo(x + 5, yTop);
  ctx.moveTo(x - 5, yBot);
  ctx.lineTo(x + 5, yBot);
  ctx.stroke();
  ctx.restore();
}

function generateCertificatePDFFromLast() {
  // Garante que os gráficos estejam visíveis antes de capturar
  const chartContainer = document.getElementById('chart-container');
  if (chartContainer) chartContainer.style.display = 'block';

  setTimeout(() => {
    if (window.currentCalibRecord && window.currentEquip) {
      generateCertificatePDF(window.currentCalibRecord, window.currentEquip);
    } else {
      alert('Nenhum resultado disponível para gerar o certificado.');
    }
  }, 600);
}

function generateCertificatePDF(record, equip) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const unit = equip.unit || '';

  // Cabeçalho
  doc.setFontSize(16);
  doc.setTextColor(13, 71, 161);
  doc.text('CERTIFICADO DE CALIBRAÇÃO', 105, 18, { align: 'center' });
  doc.setFontSize(10);
  doc.setTextColor(0);
  doc.text('MetroCal - Metrologia e Calibração para Mineração', 105, 25, { align: 'center' });

  doc.setDrawColor(13, 71, 161);
  doc.line(20, 28, 190, 28);

  doc.setFontSize(10);
  doc.text(`Certificado Nº: ${record.id}`, 20, 36);
  doc.text(`Data da Calibração: ${record.date}`, 20, 42);
  if (record.os) doc.text(`Ordem de Serviço: ${record.os}`, 20, 48);
  doc.text(`Técnico Responsável: ${record.tech}`, 110, 36);

  // Equipamento
  doc.setFontSize(11);
  doc.setTextColor(13, 71, 161);
  doc.text('DADOS DO EQUIPAMENTO', 20, 58);
  doc.setTextColor(0);
  doc.setFontSize(9);
  doc.text(`Identificação: ${equip.id}`, 20, 65);
  doc.text(`Tipo: ${equip.type}`, 20, 71);
  doc.text(`Faixa: ${equip.range || '-'} ${unit}`, 20, 77);
  doc.text(`Resolução: ${equip.resolution || '-'}`, 110, 65);
  doc.text(`Localização: ${equip.location || '-'}`, 110, 71);
  doc.text(`S/N: ${equip.serial || '-'}`, 110, 77);

  doc.text(`Condições Ambientais: T = ${record.temp || '-'} °C | UR = ${record.hum || '-'} %`, 20, 85);

  let y = 95;
  doc.setFontSize(11);
  doc.setTextColor(13, 71, 161);
  doc.text('RESULTADOS DA CALIBRAÇÃO', 20, y);
  doc.setTextColor(0);
  y += 6;

  record.results.forEach((r, i) => {
    if (y > 240) { doc.addPage(); y = 20; }
    doc.setFontSize(9);
    const unitStr = unit ? ` ${unit}` : '';
    doc.text(`Ponto ${i+1}${r.is420 ? ' (4-20 mA)' : ''} — Valor: ${r.nominal}${unitStr}${r.expectedMA ? ' | Esperado: ' + r.expectedMA + ' mA' : ''}`, 20, y);
    y += 5;

    const fb = formatMetrological(r.before.mean, r.UProcBefore || r.UBefore, equip.resolution);
    const fa = formatMetrological(r.after.mean, r.UProcAfter || r.UAfter, equip.resolution);

    let tableData = [
      ['', 'Média', 'Tendência', 'U (k=2)'],
      [`ANTES${unitStr ? ' (' + unitStr.trim() + ')' : ''}`, fb.value, r.before.error.toFixed(fb.decimals || 4), fb.uncertainty],
      [`DEPOIS${unitStr ? ' (' + unitStr.trim() + ')' : ''}`, fa.value, r.after.error.toFixed(fa.decimals || 4), fa.uncertainty]
    ];

    if (r.is420 && r.beforeMA && r.UMABefore) {
      const fmb = formatMetrological(r.beforeMA.mean, r.UMABefore, 0.001);
      const fma = formatMetrological(r.afterMA.mean, r.UMAAfter, 0.001);
      tableData = [
        ['', 'Média', 'Tendência', 'U (k=2)'],
        [`ANTES (processo)${unitStr}`, fb.value, r.before.error.toFixed(fb.decimals || 4), fb.uncertainty],
        [`DEPOIS (processo)${unitStr}`, fa.value, r.after.error.toFixed(fa.decimals || 4), fa.uncertainty],
        ['ANTES (mA)', fmb.value, r.beforeMA.error.toFixed(fmb.decimals || 4), fmb.uncertainty],
        ['DEPOIS (mA)', fma.value, r.afterMA.error.toFixed(fma.decimals || 4), fma.uncertainty]
      ];
    }

    doc.autoTable({
      startY: y,
      head: [tableData[0]],
      body: tableData.slice(1),
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 1.5 },
      headStyles: { fillColor: [13, 71, 161], textColor: 255 },
      margin: { left: 20, right: 20 },
      tableWidth: 170
    });
    y = doc.lastAutoTable.finalY + 4;

    // Leituras individuais
    doc.setFontSize(7);
    const beforeReadings = (r.before.readings || []).map(v => v.toFixed(4)).join(', ') || '-';
    const afterReadings = (r.after.readings || []).map(v => v.toFixed(4)).join(', ') || '-';
    doc.text(`Leituras ANTES: ${beforeReadings}`, 20, y);
    y += 4;
    doc.text(`Leituras DEPOIS: ${afterReadings}`, 20, y);
    y += 5;

    // Fontes Tipo B com quebra de linha
    doc.setFontSize(7);
    const sourcesText = 'Fontes Tipo B: ' + (r.uBList.map(b => `${b.name}=${b.u.toFixed(4)}`).join('; ') || 'Nenhuma');
    const splitSources = doc.splitTextToSize(sourcesText, 170);
    doc.text(splitSources, 20, y);
    y += splitSources.length * 3.5 + 4;
  });

  if (y > 230) { doc.addPage(); y = 20; }
  y += 4;
  doc.setFontSize(8);
  const notes = [
    'Método de cálculo da incerteza conforme GUM (JCGM 100).',
    'Incerteza Tipo A: desvio padrao experimental da media (u_A = s / sqrt(n)), n = 4 repeticoes.',
    'Incertezas Tipo B convertidas para incerteza padrão e combinadas por RSS.',
    'Incerteza expandida U = k × u_c, com k = 2 (aproximadamente 95% de confiança).',
    'Valores reportados arredondados de acordo com a incerteza (2 algarismos significativos em U).'
  ];
  notes.forEach(line => {
    const split = doc.splitTextToSize(line, 170);
    doc.text(split, 20, y);
    y += split.length * 4;
  });

  y += 10;
  doc.setFontSize(9);
  doc.text('______________________________', 25, y);
  doc.text('Assinatura do Técnico', 25, y + 6);
  doc.text('______________________________', 115, y);
  doc.text('Responsável Técnico', 115, y + 6);

  // Adiciona os gráficos no final
  try {
    doc.addPage();
    doc.setFontSize(12);
    doc.setTextColor(13, 71, 161);
    doc.text('GRÁFICOS DA CALIBRAÇÃO', 105, 18, { align: 'center' });
    doc.setTextColor(0);
    let chartY = 28;

    const addChartImage = (chartInstance, yPos) => {
      if (!chartInstance) return yPos;
      try {
        const imgData = chartInstance.toBase64Image('image/png', 1);
        if (imgData && imgData.startsWith('data:image')) {
          doc.addImage(imgData, 'PNG', 15, yPos, 180, 75);
          return yPos + 82;
        }
      } catch (e) {
        console.warn('Falha ao converter gráfico:', e);
      }
      return yPos;
    };

    // Gráfico de Erro
    if (window.errorChartInstance) {
      chartY = addChartImage(window.errorChartInstance, chartY);
    }

    // Gráfico da Curva
    if (window.calibCurveChartInstance) {
      if (chartY > 160) {
        doc.addPage();
        chartY = 25;
      }
      chartY = addChartImage(window.calibCurveChartInstance, chartY);
    }

    // Equações
    const getCalibPoints = (useBefore) => record.results.map(r => {
      const set = useBefore 
        ? (r.beforeProc && r.beforeProc.n >= 2 ? r.beforeProc : r.before)
        : (r.afterProc && r.afterProc.n >= 2 ? r.afterProc : r.after);
      if (set && set.n >= 2) return { x: r.nominal, y: set.mean };
      return null;
    }).filter(p => p !== null);

    const regBefore = linearRegression(getCalibPoints(true));
    const regAfter = linearRegression(getCalibPoints(false));

    if (regBefore || regAfter) {
      if (chartY > 230) { doc.addPage(); chartY = 25; }
      doc.setFontSize(10);
      doc.setTextColor(13, 71, 161);
      doc.text('EQUAÇÕES DAS CURVAS DE CALIBRAÇÃO', 20, chartY);
      doc.setTextColor(0);
      chartY += 7;
      doc.setFontSize(9);
      if (regBefore) {
        doc.text(`ANTES: y = ${regBefore.intercept.toFixed(4)} + ${regBefore.slope.toFixed(6)} · x   |   R² = ${regBefore.r2.toFixed(6)}`, 20, chartY);
        chartY += 6;
      }
      if (regAfter) {
        doc.text(`DEPOIS: y = ${regAfter.intercept.toFixed(4)} + ${regAfter.slope.toFixed(6)} · x   |   R² = ${regAfter.r2.toFixed(6)}`, 20, chartY);
      }
    }
  } catch (err) {
    console.warn('Não foi possível adicionar os gráficos ao PDF:', err);
  }

  doc.save(`Certificado_${record.id}_${equip.id}.pdf`);
  alert('Certificado PDF gerado e baixado!');
}

// Dashboard e Histórico
function updateDashboard() {
  const stats = document.getElementById('stats');
  stats.innerHTML = `
    <div class="stat-card"><strong>${equipments.length}</strong>Equipamentos</div>
    <div class="stat-card"><strong>${calibrations.length}</strong>Calibrações</div>
    <div class="stat-card"><strong>${calibrations.filter(c => new Date(c.created) > new Date(Date.now() - 30*24*3600*1000)).length}</strong>Últimos 30 dias</div>
  `;
  const recent = document.getElementById('recent-calibrations');
  recent.innerHTML = calibrations.slice(0, 5).map(c => `
    <div class="card">
      ${c.id} - ${c.equipId} (${c.date}) - ${c.tech}
    </div>
  `).join('') || '<p>Nenhuma calibração ainda.</p>';
}

function renderHistory() {
  const cont = document.getElementById('history-list');
  if (!calibrations.length) {
    cont.innerHTML = '<p>Nenhuma calibração registrada.</p>';
    return;
  }
  cont.innerHTML = calibrations.map(c => `
    <div class="card">
      <strong>${c.id}</strong> — Equipamento: ${c.equipId}<br>
      Data: ${c.date} | Técnico: ${c.tech}<br>
      Pontos: ${c.results.length}
      <div style="margin-top:0.6rem;">
        <button onclick="viewCalibMemory('${c.id}')">Ver Memória de Cálculo</button>
        <button onclick="downloadCertFromHistory('${c.id}')">Baixar Certificado</button>
      </div>
    </div>
  `).join('');
}

function viewCalibMemory(id) {
  const record = calibrations.find(c => c.id === id);
  const equip = equipments.find(e => e.id === record?.equipId);
  if (!record || !equip) {
    alert('Registro não encontrado.');
    return;
  }
  // Reutiliza a função de exibição de resultados
  showSection('calibracao');
  displayResults(record, equip);
  alert('Memória de cálculo carregada. Role a página para ver os detalhes.');
}

function downloadCertFromHistory(id) {
  const record = calibrations.find(c => c.id === id);
  const equip = equipments.find(e => e.id === record.equipId);
  if (record && equip) generateCertificatePDF(record, equip);
}

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
  setupEquipForm();
  setupStdForm();
  updateDashboard();
  renderEquipList();
  renderStdList();
  populateEquipSelect();
  addPoint();
  updatePointStandardSelects();
});

// Manifest simples
// Criar via JS ou arquivo separado
