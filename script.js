/* ============================================
   Simulador de Comissão — lógica
   Regras extraídas de regras_comissao.md
   ============================================ */

if (!window.CONFIG) {
  console.error("CONFIG não encontrado — verifique se 'parametros.js' está incluído antes de 'script.js'.");
}

/* ---------- helpers ---------- */
const $ = (id) => document.getElementById(id);
const num = (id) => {
  const el = $(id);
  if (!el) return 0;
  const v = parseFloat(el.value);
  return isFinite(v) ? v : 0;
};
const checked = (id) => {
  const el = $(id);
  return el ? el.checked : false;
};

const brl = (v) =>
  (v < 0 ? "-R$ " : "R$ ") +
  Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const pct = (v) => (v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";

/* detecta a meta atingida
   retorna 0 se não bateu M1, 1/2/3 caso contrário */
function faixaAtingida(real, m1, m2, m3) {
  if (real >= m3) return 3;
  if (real >= m2) return 2;
  if (real >= m1) return 1;
  return 0;
}

/* lê radio button group
   retorna 0/1/2/3 (0 = "Não bati meta") */
function lerFaixa(name) {
  const r = document.querySelector(`input[name="${name}"]:checked`);
  return r ? parseInt(r.value, 10) : 0;
}

/* Validação Balde Lubrificante (Frentista):
   se o valor de galões (R$) for zero, desabilita o input de quantidade de baldes */
function syncLubQtdDisabled() {
  const lubCa = $("fr_lub_ca");
  const lubQtd = $("fr_lub_qtd");
  if (lubQtd && lubCa) {
    lubQtd.disabled = parseFloat(lubCa.value) <= 0;
  }
}

/* Gate do MIX da unidade (Frentista):
   se MIX > 30%, habilita os 4 inputs de volume; caso contrário, desabilita */
function syncFrentistaMixGate() {
  const mixVal = num("fr_mix_unidade");
  const enabled = mixVal >= 30;
  ["fr_vol_et_comum", "fr_vol_et_adit", "fr_vol_ga_comum", "fr_vol_ga_adit"].forEach((id) => {
    const el = $(id);
    if (el) el.disabled = !enabled;
  });
}

const PCT_FAIXA = CONFIG.pctFaixa;
const PCT_FAIXA_FRENTISTA = CONFIG.pctFaixaFrentista;

/* ---------- Detrator NPS ---------- */
function npsPenalty(nps) {
  const c = CONFIG.nps;
  for (let i = 0; i < c.thresholds.length; i++) {
    if (nps >= c.thresholds[i]) return c.penalties[i];
  }
  return c.penalties[c.penalties.length - 1];
}

function npsLabel(nps) {
  const c = CONFIG.nps;
  for (let i = 0; i < c.thresholds.length; i++) {
    if (nps >= c.thresholds[i]) return c.labels[i];
  }
  return c.labels[c.labels.length - 1];
}

/* ---------- Sufixos de peso/valor nos botões de faixa ---------- */
function populateFaixaLabels() {
  const configs = {
    pctFaixa: (v) => (CONFIG.pctFaixa[v] * 100).toFixed(0) + "%",
    pctFaixaFrentista: (v) =>
      (CONFIG.pctFaixaFrentista[v] * 100).toFixed(1).replace(".", ",") + "%",
    valoresCaixa: (v) => {
      if (v === 0) return "0%";
      const vals = [0, CONFIG.caixa.valores.m1, CONFIG.caixa.valores.m2, CONFIG.caixa.valores.m3];
      return brl(vals[v]);
    },
    valoresGerenteLoja: (v) => {
      if (v === 0) return "0%";
      const vals = [0, CONFIG.gerenteLoja.valores.m1, CONFIG.gerenteLoja.valores.m2, CONFIG.gerenteLoja.valores.m3];
      return brl(vals[v]);
    },
  };
  document.querySelectorAll(".radio-group[data-faixa-config]").forEach((group) => {
    const fn = configs[group.dataset.faixaConfig];
    if (!fn) return;
    group.querySelectorAll("label.radio").forEach((label) => {
      const input = label.querySelector('input[type="radio"]');
      if (!input || label.querySelector(".meta-pct")) return;
      const v = parseInt(input.value, 10);
      const span = document.createElement("span");
      span.className = "meta-pct";
      span.textContent = " (" + fn(v) + ")";
      label.appendChild(span);
    });
  });
}

/* NPS: aceita apenas inteiros */
function wireNpsIntegerInput(id) {
  const el = $(id);
  if (!el) return;
  el.addEventListener("keydown", (e) => {
    // Permite: backspace, delete, tab, escape, enter, setas
    if ([8, 9, 27, 13, 37, 38, 39, 40, 46].includes(e.keyCode)) return;
    // Bloqueia decimais e sinal
    if ([".", ",", "-", "+", "e", "E"].includes(e.key)) {
      e.preventDefault();
    }
  });
  // Defesa adicional: se colar valor com decimal, limpa + clamp 0..100
  el.addEventListener("input", () => {
    let v = el.value.replace(/[.,\-]/g, "");
    if (v === "") { el.value = ""; return; }
    let n = parseInt(v, 10);
    if (isNaN(n)) { el.value = ""; return; }
    if (n < 0) n = 0;
    if (n > 100) n = 100;
    el.value = String(n);
  });
}

/* ---------- Render do resultado de um segmento (2 colunas: resultado + fórmula) ---------- */
function buildFormulaHTML(formula) {
  if (!formula || !formula.parts || formula.parts.length === 0) return "";
  const op = formula.op || "×";
  const eq = formula.eq || "=";
  const resultCls = formula.struck ? "formula-result struck" : "formula-result";

  const cellsHTML = formula.parts
    .map(
      (p) => `
        <span class="formula-cell">
          <span class="formula-part"${p.label ? ` title="${p.label}"` : ""}>${p.value}</span>
          ${p.label ? `<span class="formula-lbl">${p.label}</span>` : ""}
        </span>`
    )
    .join(`<span class="formula-op">${op}</span>`);

  return `
    <div class="formula">
      <div class="formula-row">
        ${cellsHTML}
        <span class="formula-op">${eq}</span>
        <span class="formula-cell">
          <span class="${resultCls}">${formula.result}</span>
          <span class="formula-lbl">resultado</span>
        </span>
      </div>
    </div>`;
}

function renderSeg(target, label, valor, faixa, zeroMsg, formula) {
  const el = $(target);
  if (!el) return;
  el.classList.remove("zeroed", "partial", "full");
  let badge = "";
  if (faixa === 0) {
    badge = `<span class="badge m0">Não bateu M1</span>`;
    el.classList.add("zeroed");
  } else if (faixa === 1) {
    badge = `<span class="badge m1">Meta 1</span>`;
    el.classList.add("partial");
  } else if (faixa === 2) {
    badge = `<span class="badge m2">Meta 2</span>`;
    el.classList.add("partial");
  } else if (faixa === 3) {
    badge = `<span class="badge m3">Meta 3</span>`;
    el.classList.add("full");
  }
  const formulaHTML = buildFormulaHTML(formula);
  const formulaCol = formulaHTML
    ? `<div class="seg-col seg-formula">${formulaHTML}</div>`
    : "";
  el.innerHTML = `
    <div class="seg-col seg-result">
      <div>${badge}</div>
      <div class="val">${brl(valor)}</div>
      <div class="lbl">${label}${faixa === 0 && zeroMsg ? " · " + zeroMsg : ""}</div>
    </div>
    ${formulaCol}
  `;
}

/* ============================================
   GERENTE RODOVIÁRIO
   ============================================ */
function calcRodoviario() {
  const sal = num("rod_salario");
  const adit = checked("rod_aditivado");
  const npsAtivo = checked("rod_nps_ativo");
  const nps = npsAtivo ? num("rod_nps") : 0;

  // mostra/oculta o card de MIX conforme aditivado
  const mixCard = $("rod_mix_card");
  if (mixCard) mixCard.classList.toggle("hidden", !adit);

  // pesos dinâmicos
  const pesos = adit
    ? CONFIG.pesosRodoviario.comAditivado
    : CONFIG.pesosRodoviario.semAditivado;

  $("rod_pesos").innerHTML = `
    <strong>Pesos ativos (aditivado: ${adit ? "SIM" : "NÃO"}):</strong><br>
    Lucro Bruto ${(pesos.lb * 100).toFixed(0)}% ·
    Volume ${(pesos.vol * 100).toFixed(0)}% ·
    Centro Automotivo ${(pesos.ca * 100).toFixed(0)}% ·
    Ratio Arla ${(pesos.arla * 100).toFixed(0)}% ·
    Turnover ${(pesos.turn * 100).toFixed(0)}% ·
    MIX ${(pesos.mix * 100).toFixed(0)}%
  `;
  $("rod_ca_tag").textContent = (pesos.ca * 100).toFixed(0) + "%";
  $("rod_arla_tag").textContent = (pesos.arla * 100).toFixed(0) + "%";
  $("rod_mix_tag").textContent = (pesos.mix * 100).toFixed(0) + "%";

  // 1. LB Combustível
  const lbF = lerFaixa("rod_lb_faixa");
  const lbVal = sal * pesos.lb * PCT_FAIXA[lbF];

  // REGRA cascata: se LB não bateu M1 → tudo zerado
  const cascata = lbF === 0;

  // 2. Volume
  const volF = lerFaixa("rod_vol_faixa");
  const volVal = sal * pesos.vol * PCT_FAIXA[volF];

  // 3. Centro Automotivo
  const caF = lerFaixa("rod_ca_faixa");
  const caVal = sal * pesos.ca * PCT_FAIXA[caF];

  // 4. Ratio Arla
  const arlaF = lerFaixa("rod_arla_faixa");
  const arlaVal = sal * pesos.arla * PCT_FAIXA[arlaF];

  // 5. Turnover
  const turnBateu = $("rod_turn").value === "sim";
  const turnVal = turnBateu ? sal * pesos.turn * CONFIG.pesosRodoviario.bonusTurnover : 0;
  const turnF = turnBateu ? 1 : 0;

  // 6. MIX — só vale se tiver aditivado
  let mixF = 0, mixVal = 0;
  if (pesos.mix > 0) {
    mixF = lerFaixa("rod_mix_faixa");
    mixVal = sal * pesos.mix * PCT_FAIXA[mixF];
  }

  // helpers de label por faixa
  const faixaLabel = (f) => (f === 0 ? "faixa 0%" : "faixa M" + f);
  const pctStr = (v) => (v * 100).toFixed(0) + "%";

  // --- fórmulas visuais ---
  const lbFormula = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStr(pesos.lb), label: "peso LB" },
      { value: pctStr(PCT_FAIXA[lbF]), label: faixaLabel(lbF) },
    ],
    result: brl(lbVal),
    struck: lbVal === 0,
  };

  const volFormula = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStr(pesos.vol), label: "peso Vol" },
      { value: pctStr(PCT_FAIXA[volF]), label: faixaLabel(volF) },
    ],
    result: brl(cascata ? 0 : volVal),
    struck: cascata || volVal === 0,
  };

  const caFormula = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStr(pesos.ca), label: "peso CA" },
      { value: pctStr(PCT_FAIXA[caF]), label: faixaLabel(caF) },
    ],
    result: brl(cascata ? 0 : caVal),
    struck: cascata || caVal === 0,
  };

  const arlaFormula = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStr(pesos.arla), label: "peso Arla" },
      { value: pctStr(PCT_FAIXA[arlaF]), label: faixaLabel(arlaF) },
    ],
    result: brl(cascata ? 0 : arlaVal),
    struck: cascata || arlaVal === 0,
  };

  const turnFormula = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStr(pesos.turn), label: "peso Turn" },
      { value: pctStr(CONFIG.pesosRodoviario.bonusTurnover), label: "bônus turnover" },
    ],
    result: brl(cascata ? 0 : turnVal),
    struck: cascata || turnVal === 0,
  };

  const mixFormula = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStr(pesos.mix), label: "peso MIX" },
      { value: pctStr(PCT_FAIXA[mixF]), label: faixaLabel(mixF) },
    ],
    result: brl(cascata ? 0 : mixVal),
    struck: cascata || mixVal === 0,
  };

  // render
  renderSeg("out_rod_lb", "Lucro Bruto Combustível", lbVal, lbF, "cascata: zera TUDO", lbFormula);
  renderSeg("out_rod_vol", "Volume Combustível", cascata ? 0 : volVal, cascata ? 0 : volF, cascata ? "zerado pela cascata" : null, volFormula);
  renderSeg("out_rod_ca", "Faturamento Centro Automotivo", cascata ? 0 : caVal, cascata ? 0 : caF, cascata ? "zerado pela cascata" : null, caFormula);
  renderSeg("out_rod_arla", "Ratio Arla", cascata ? 0 : arlaVal, cascata ? 0 : arlaF, cascata ? "zerado pela cascata" : null, arlaFormula);
  renderSeg("out_rod_turn", "Turnover (≥ 0,005)", cascata ? 0 : turnVal, cascata ? 0 : turnF, cascata ? "zerado pela cascata" : null, turnFormula);
  renderSeg("out_rod_mix", "MIX Otto", cascata ? 0 : mixVal, cascata ? 0 : mixF, cascata ? "zerado pela cascata" : null, mixFormula);

  const totalBruto = cascata ? 0 : (lbVal + volVal + caVal + arlaVal + turnVal + mixVal);
  const pen = npsAtivo ? totalBruto * npsPenalty(nps) : 0;
  const totalLiq = totalBruto - pen;

  // alertas
  const alerts = [];
  if (cascata) {
    alerts.push({ t: "bad", m: "⚠️ Lucro Bruto Combustível não bateu M1 → toda a comissão foi ZERADA." });
  } else if (lbF > 0) {
    alerts.push({ t: "info", m: `LB Combustível atingiu Meta ${lbF}.` });
  }
  if (npsAtivo && nps < 80) {
    alerts.push({ t: "warn", m: `NPS ${nps.toFixed(1)} → ${npsLabel(nps)} sobre o total bruto.` });
  }
  if (pesos.mix === 0) {
    alerts.push({ t: "info", m: "MIX desconsiderado: posto não vende gasolina aditivada nem etanol aditivado." });
  }

  paintPanel({
    salario: sal,
    itens: [
      { n: "Lucro Bruto", v: cascata ? 0 : lbVal, zero: cascata || lbF === 0 },
      { n: "Volume", v: cascata ? 0 : volVal, zero: cascata || volF === 0 },
      { n: "Centro Automotivo", v: cascata ? 0 : caVal, zero: cascata || caF === 0 },
      { n: "Arla", v: cascata ? 0 : arlaVal, zero: cascata || arlaF === 0 },
      { n: "Turnover", v: cascata ? 0 : turnVal, zero: cascata || turnF === 0 },
      ...(pesos.mix > 0 ? [{ n: "MIX", v: cascata ? 0 : mixVal, zero: cascata || mixF === 0 }] : []),
    ],
    bruto: totalBruto,
    pen,
    penLabel: npsAtivo ? npsLabel(nps) : "NPS desativado",
    liq: totalLiq,
    alerts,
    showNpsPenalty: npsAtivo,
  });
}

/* ============================================
   GERENTE URBANO
   ============================================ */
function calcUrbano() {
  const sal = num("urb_salario");
  const adit = checked("urb_aditivado");
  const npsAtivo = checked("urb_nps_ativo");
  const nps = npsAtivo ? num("urb_nps") : 0;

  const pesos = CONFIG.pesosUrbano.pesos;

  $("urb_pesos").innerHTML = `
    <strong>Pesos ativos:</strong><br>
    Volume ${pesos.vol * 100}% · Centro Automotivo ${pesos.ca * 100}% · Lavacar ${pesos.lav * 100}% ·
    Turnover ${pesos.turn * 100}% · MIX ${pesos.mix * 100}%
  `;

  // 1. Volume
  const volF = lerFaixa("urb_vol_faixa");
  const volVal = sal * pesos.vol * PCT_FAIXA[volF];

  // 2. CA
  const caF = lerFaixa("urb_ca_faixa");
  const caVal = sal * pesos.ca * PCT_FAIXA[caF];

  // 3. Lavacar
  const lavF = lerFaixa("urb_lav_faixa");
  const lavVal = sal * pesos.lav * PCT_FAIXA[lavF];

  // 4. Turnover
  const turnBateu = $("urb_turn").value === "sim";
  const turnF = turnBateu ? 1 : 0;
  const turnVal = turnBateu ? sal * pesos.turn * CONFIG.pesosUrbano.bonusTurnover : 0;

  // 5. MIX (sempre 20% para urbano)
  const mixF = lerFaixa("urb_mix_faixa");
  const mixVal = sal * pesos.mix * PCT_FAIXA[mixF];

  // helpers
  const faixaLabelU = (f) => (f === 0 ? "faixa 0%" : "faixa M" + f);
  const pctStrU = (v) => (v * 100).toFixed(0) + "%";

  // --- fórmulas visuais ---
  const volFormulaU = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStrU(pesos.vol), label: "peso Vol" },
      { value: pctStrU(PCT_FAIXA[volF]), label: faixaLabelU(volF) },
    ],
    result: brl(volVal),
    struck: volVal === 0,
  };
  const caFormulaU = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStrU(pesos.ca), label: "peso CA" },
      { value: pctStrU(PCT_FAIXA[caF]), label: faixaLabelU(caF) },
    ],
    result: brl(caVal),
    struck: caVal === 0,
  };
  const lavFormulaU = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStrU(pesos.lav), label: "peso Lav" },
      { value: pctStrU(PCT_FAIXA[lavF]), label: faixaLabelU(lavF) },
    ],
    result: brl(lavVal),
    struck: lavVal === 0,
  };
  const turnFormulaU = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStrU(pesos.turn), label: "peso Turn" },
      { value: pctStrU(CONFIG.pesosUrbano.bonusTurnover), label: "bônus turnover" },
    ],
    result: brl(turnVal),
    struck: turnVal === 0,
  };
  const mixFormulaU = {
    parts: [
      { value: brl(sal), label: "salário" },
      { value: pctStrU(pesos.mix), label: "peso MIX" },
      { value: pctStrU(PCT_FAIXA[mixF]), label: faixaLabelU(mixF) },
    ],
    result: brl(mixVal),
    struck: mixVal === 0,
  };

  renderSeg("out_urb_vol", "Volume Combustível", volVal, volF, null, volFormulaU);
  renderSeg("out_urb_ca", "Faturamento Centro Automotivo", caVal, caF, null, caFormulaU);
  renderSeg("out_urb_lav", "Lavacar", lavVal, lavF, null, lavFormulaU);
  renderSeg("out_urb_turn", "Turnover (≥ 0,005)", turnVal, turnF, null, turnFormulaU);
  renderSeg("out_urb_mix", "MIX Otto", mixVal, mixF, null, mixFormulaU);

  const totalBruto = volVal + caVal + lavVal + turnVal + mixVal;
  const pen = npsAtivo ? totalBruto * npsPenalty(nps) : 0;
  const totalLiq = totalBruto - pen;

  const alerts = [];
  if (npsAtivo && nps < 80) {
    alerts.push({ t: "warn", m: `NPS ${nps.toFixed(1)} → ${npsLabel(nps)} sobre o total bruto.` });
  }

  paintPanel({
    salario: sal,
    itens: [
      { n: "Volume", v: volVal, zero: volF === 0 },
      { n: "Centro Automotivo", v: caVal, zero: caF === 0 },
      { n: "Lavacar", v: lavVal, zero: lavF === 0 },
      { n: "Turnover", v: turnVal, zero: turnF === 0 },
      { n: "MIX", v: mixVal, zero: mixF === 0 },
    ],
    bruto: totalBruto,
    pen,
    penLabel: npsAtivo ? npsLabel(nps) : "NPS desativado",
    liq: totalLiq,
    alerts,
    showNpsPenalty: npsAtivo,
  });
}

/* ============================================
   FRENTISTA
   ============================================ */
function calcMixFrentista() {
  const etCo = num("fr_vol_et_comum");
  const etAd = num("fr_vol_et_adit");
  const gaCo = num("fr_vol_ga_comum");
  const gaAd = num("fr_vol_ga_adit");

  let tipo = "indefinido", label = "Sem volume aditivado", pctMix = 0, volAdt = 0, mult = 0, val = 0;

  if (etAd > 0 && gaAd <= 0) {
    tipo = "etanol";
    label = "MIX Etanol";
    pctMix = (etAd + etCo) > 0 ? (etAd / (etAd + etCo)) * 100 : 0;
    volAdt = etAd;
  } else if (etAd <= 0 && gaAd > 0) {
    tipo = "gasolina";
    label = "MIX Gasolina";
    pctMix = (gaAd + gaCo) > 0 ? (gaAd / (gaAd + gaCo)) * 100 : 0;
    volAdt = gaAd;
  } else if (etAd > 0 && gaAd > 0) {
    tipo = "otto";
    label = "MIX Otto";
    const tot = etAd + gaAd + etCo + gaCo;
    pctMix = tot > 0 ? ((etAd + gaAd) / tot) * 100 : 0;
    volAdt = etAd + gaAd;
  }

  const mixCfg = CONFIG.mixFrentista;
  mult = mixCfg.multiplicadores[mixCfg.multiplicadores.length - 1];
  for (let i = 0; i < mixCfg.thresholds.length; i++) {
    if (pctMix >= mixCfg.thresholds[i]) {
      mult = mixCfg.multiplicadores[i];
      break;
    }
  }

  val = mult * volAdt;
  return { tipo, label, pct: pctMix, volAdt, mult, val };
}

function calcFrentista() {
  const tipoEl = document.querySelector('input[name="fr_tipo"]:checked');
  const tipo = tipoEl ? tipoEl.value : "rodoviario";

  // mostra/esconde seções rodoviárias
  document.querySelectorAll(".rod-only").forEach((el) => {
    el.classList.toggle("hidden", tipo !== "rodoviario");
  });

  // 1. MIX — derivado dos volumes
  const mix = calcMixFrentista();

  // Render badge de tipo de MIX
  const displayEl = $("fr_tipo_mix_display");
  if (displayEl) {
    displayEl.innerHTML = `
      <span class="tipo-mix-badge ${mix.tipo}">Tipo de MIX: ${mix.label}</span>
      <span class="lbl">MIX colaborador:</span>
      <span class="pct">${pct(mix.pct / 100)}</span>
      <span class="lbl">· Multiplicador:</span>
      <span class="pct">R$ ${mix.mult.toFixed(2)}/L</span>
      <span class="lbl">· Volume aditivado:</span>
      <span class="pct">${mix.volAdt} L</span>
    `;
  }

  // Render output do MIX
  const outMix = $("out_fr_mix");
  if (outMix) {
    outMix.classList.remove("zeroed", "partial", "full");
    outMix.classList.toggle("zeroed", mix.val === 0);
    const mixBadge = mix.val === 0
      ? '<span class="badge m0">Sem aditivado</span>'
      : '<span class="badge m3">Calculado</span>';
    outMix.innerHTML = `
      <div class="seg-col seg-result">
        <div>${mixBadge}</div>
        <div class="val">${brl(mix.val)}</div>
        <div class="lbl">${mix.label} · ${pct(mix.pct / 100)} · R$ ${mix.mult.toFixed(2)} × ${mix.volAdt} L</div>
      </div>
      <div class="seg-col seg-formula">${buildFormulaHTML({
        parts: [
          { value: pct(mix.pct / 100), label: "MIX" },
          { value: "R$ " + mix.mult.toFixed(2) + "/L", label: "multiplicador" },
          { value: mix.volAdt + " L", label: "vol. aditivado" },
        ],
        result: brl(mix.val),
        struck: mix.val === 0,
      })}</div>
    `;
  }

  // 2. Centro Automotivo (gating R$600 somando CA+Truck)
  const caFat = num("fr_ca_fat");
  const truckFat = num("fr_truck_fat");
  const lubCa = num("fr_lub_ca");
  const totalGatilho = caFat + truckFat;
  let caVal = 0, caFaixa = 0, caLabel = "";
  let caFormula = null;
  if (totalGatilho < CONFIG.caTruck.gatingMinimo) {
    caLabel = `Faturado Centro Automotivo+Truck Shop<br>${brl(totalGatilho)} < R$ ${CONFIG.caTruck.gatingMinimo} → zerado`;
    caFormula = {
      parts: [
        { value: brl(totalGatilho), label: "Centro Automotivo + Truck Shop" },
        { value: "R$ " + CONFIG.caTruck.gatingMinimo.toFixed(2).replace(".", ","), label: "gatilho mínimo" },
      ],
      op: "<",
      eq: "→",
      result: brl(0),
      struck: true,
    };
  } else {
    const caMetaF = lerFaixa("fr_ca_faixa");
    const pctApli = PCT_FAIXA_FRENTISTA[caMetaF];
    const baseCalc = Math.max(caFat - lubCa, 0);
    caVal = baseCalc * pctApli;
    caFaixa = caMetaF;
    if (caMetaF === 0) {
      caLabel = `Unidade não bateu M1 → ${(pctApli * 100).toFixed(1)}% (mínimo)`;
    } else {
      caLabel = `Unidade bateu Meta ${caMetaF} → ${(pctApli * 100).toFixed(1)}% sobre ${brl(baseCalc)}`;
    }
    caFormula = {
      parts: [
        { value: brl(baseCalc), label: "Centro Automotivo − Lubrificantes" },
        { value: (pctApli * 100).toFixed(1) + "%", label: "Meta " + caMetaF },
      ],
      result: brl(caVal),
      struck: caVal === 0,
    };
  }
  const caBadge = caVal === 0
    ? '<span class="badge m0">Zerado</span>'
    : (caFaixa === 0
        ? '<span class="badge m1">Mín.</span>'
        : '<span class="badge m' + caFaixa + '">Meta ' + caFaixa + "</span>");
  $("out_fr_ca").className = "seg-out" + (caVal === 0 ? " zeroed" : " partial");
  $("out_fr_ca").innerHTML = `
    <div class="seg-col seg-result">
      <div>${caBadge}</div>
      <div class="val">${brl(caVal)}</div>
      <div class="lbl">${caLabel}</div>
    </div>
    <div class="seg-col seg-formula">${buildFormulaHTML(caFormula)}</div>
  `;

  // 3. Truck Shop (usa o faturamento de truck_shop, mesmo gating)
  let truckVal = 0, truckFaixa = 0, truckLabel = "";
  let truckFormula = null;
  if (totalGatilho < CONFIG.caTruck.gatingMinimo) {
    truckLabel = `Gatilho R$ ${CONFIG.caTruck.gatingMinimo} não atingido → zerado`;
    truckFormula = {
      parts: [
        { value: brl(totalGatilho), label: "Centro Automotivo + Truck Shop" },
        { value: "R$ " + CONFIG.caTruck.gatingMinimo.toFixed(2).replace(".", ","), label: "gatilho mínimo" },
      ],
      op: "<",
      eq: "→",
      result: brl(0),
      struck: true,
    };
  } else {
    const tMetaF = lerFaixa("fr_truck_faixa");
    const pctApli = PCT_FAIXA_FRENTISTA[tMetaF];
    truckVal = truckFat * pctApli;
    truckFaixa = tMetaF;
    if (tMetaF === 0) {
      truckLabel = `Unidade não bateu M1 → ${(pctApli * 100).toFixed(1)}% (mínimo)`;
    } else {
      truckLabel = `Unidade bateu Meta ${tMetaF} → ${(pctApli * 100).toFixed(1)}% sobre ${brl(truckFat)}`;
    }
    truckFormula = {
      parts: [
        { value: brl(truckFat), label: "Truck Shop" },
        { value: (pctApli * 100).toFixed(1) + "%", label: "Meta " + tMetaF },
      ],
      result: brl(truckVal),
      struck: truckVal === 0,
    };
  }
  const truckBadge = truckVal === 0
    ? '<span class="badge m0">Zerado</span>'
    : (truckFaixa === 0
        ? '<span class="badge m1">Mín.</span>'
        : '<span class="badge m' + truckFaixa + '">Meta ' + truckFaixa + "</span>");
  $("out_fr_truck").className = "seg-out" + (truckVal === 0 ? " zeroed" : " partial");
  $("out_fr_truck").innerHTML = `
    <div class="seg-col seg-result">
      <div>${truckBadge}</div>
      <div class="val">${brl(truckVal)}</div>
      <div class="lbl">${truckLabel}</div>
    </div>
    <div class="seg-col seg-formula">${buildFormulaHTML(truckFormula)}</div>
  `;

  // 4. Lavacar — 4 tipos remunerados individualmente
  const lavQtd = [num("fr_lav_t1"), num("fr_lav_t2"), num("fr_lav_t3"), num("fr_lav_t4")];
  const lavTotal = lavQtd.reduce((a, b) => a + b, 0);
  const lavPrecos = CONFIG.lavacar.precosPorTipo;
  let lavVal = 0, lavLabel = "", lavFaixa = 0;
  let lavFormula = null;
  if (lavTotal < CONFIG.lavacar.minimoTotal) {
    lavLabel = `Total ${lavTotal} lavagens (< ${CONFIG.lavacar.minimoTotal}) → zerado`;
    lavFormula = {
      parts: [
        { value: lavTotal + " lavagens", label: "total" },
        { value: CONFIG.lavacar.minimoTotal + " lavagens", label: "mínimo" },
      ],
      op: "<",
      eq: "→",
      result: brl(0),
      struck: true,
    };
  } else {
    lavVal = lavQtd.reduce((s, q, i) => s + q * lavPrecos[i], 0);
    lavFaixa = 1;
    const tipoNome = ["simples", "completa", "premium", "detalhada"];
    lavLabel = lavQtd
      .map((q, i) => `T${i + 1} ${q}×R$${lavPrecos[i].toFixed(2).replace(".", ",")}`)
      .join(" · ");
    lavFormula = {
      parts: lavQtd.map((q, i) => ({
        value: `${q} × R$ ${lavPrecos[i].toFixed(2).replace(".", ",")}`,
        label: `T${i + 1} ${tipoNome[i]}`,
      })),
      op: "+",
      result: brl(lavVal),
      struck: lavVal === 0,
    };
  }
  const lavBadge = lavVal === 0
    ? '<span class="badge m0">Abaixo do mín.</span>'
    : '<span class="badge m3">Calculado</span>';
  $("out_fr_lav").className = "seg-out" + (lavVal === 0 ? " zeroed" : " partial");
  $("out_fr_lav").innerHTML = `
    <div class="seg-col seg-result">
      <div>${lavBadge}</div>
      <div class="val">${brl(lavVal)}</div>
      <div class="lbl">${lavLabel}</div>
    </div>
    <div class="seg-col seg-formula">${buildFormulaHTML(lavFormula)}</div>
  `;

  // 5. Arla (rodoviário)
  let arlaVal = 0, arlaLabel = "", arlaFormula = null;
  if (tipo === "rodoviario") {
    const a = num("fr_arla_vol");
    if (a >= CONFIG.arla.minimoLitros) {
      arlaVal = a * CONFIG.arla.precoPorLitro;
      arlaLabel = `${a} L × R$ ${CONFIG.arla.precoPorLitro.toFixed(2).replace(".", ",")}`;
      arlaFormula = {
        parts: [
          { value: a.toLocaleString("pt-BR") + " L", label: "volume" },
          { value: "R$ " + CONFIG.arla.precoPorLitro.toFixed(2).replace(".", ","), label: "preço/L" },
        ],
        result: brl(arlaVal),
        struck: false,
      };
    } else {
      arlaLabel = `${a} L < ${CONFIG.arla.minimoLitros.toLocaleString("pt-BR")} L → zerado`;
      arlaFormula = {
        parts: [
          { value: a + " L", label: "volume" },
          { value: CONFIG.arla.minimoLitros.toLocaleString("pt-BR") + " L", label: "mínimo" },
        ],
        op: "<",
        eq: "→",
        result: brl(0),
        struck: true,
      };
    }
    const arlaBadge = arlaVal === 0
      ? '<span class="badge m0">Abaixo do mín.</span>'
      : '<span class="badge m3">Calculado</span>';
    $("out_fr_arla").className = "seg-out" + (arlaVal === 0 ? " zeroed" : " partial");
    $("out_fr_arla").innerHTML = `
      <div class="seg-col seg-result">
        <div>${arlaBadge}</div>
        <div class="val">${brl(arlaVal)}</div>
        <div class="lbl">${arlaLabel}</div>
      </div>
      <div class="seg-col seg-formula">${buildFormulaHTML(arlaFormula)}</div>
    `;
  } else {
    $("out_fr_arla").className = "seg-out";
    $("out_fr_arla").innerHTML = `<div class="seg-col seg-result"><div class="lbl">Disponível apenas para Rodoviário</div></div>`;
  }

  // 6. Balde Lubrificante (rodoviário)
  let lubVal = 0, lubLabel = "", lubFormula = null;
  if (tipo === "rodoviario") {
    const q = num("fr_lub_qtd");
    const tiers = CONFIG.baldeLubrificante.tiers;
    const tier = tiers.find((t) => q >= t.min);
    if (tier) {
      lubVal = q * tier.precoUnitario;
      lubLabel = `${q} baldes × R$ ${tier.precoUnitario.toFixed(2).replace(".", ",")}`;
      lubFormula = {
        parts: [
          { value: q + " baldes", label: "quantidade" },
          { value: "R$ " + tier.precoUnitario.toFixed(2).replace(".", ","), label: "preço/balde" },
        ],
        result: brl(lubVal),
        struck: false,
      };
    } else {
      lubLabel = `${q} baldes < ${tiers[tiers.length - 1].min} → zerado`;
      lubFormula = {
        parts: [
          { value: q + " baldes", label: "quantidade" },
          { value: tiers[tiers.length - 1].min + " baldes", label: "mínimo" },
        ],
        op: "<",
        eq: "→",
        result: brl(0),
        struck: true,
      };
    }
    const lubBadge = lubVal === 0
      ? '<span class="badge m0">Abaixo do mín.</span>'
      : '<span class="badge m3">Calculado</span>';
    $("out_fr_lub").className = "seg-out" + (lubVal === 0 ? " zeroed" : " partial");
    $("out_fr_lub").innerHTML = `
      <div class="seg-col seg-result">
        <div>${lubBadge}</div>
        <div class="val">${brl(lubVal)}</div>
        <div class="lbl">${lubLabel}</div>
      </div>
      <div class="seg-col seg-formula">${buildFormulaHTML(lubFormula)}</div>
    `;
  } else {
    $("out_fr_lub").className = "seg-out";
    $("out_fr_lub").innerHTML = `<div class="seg-col seg-result"><div class="lbl">Disponível apenas para Rodoviário</div></div>`;
  }

  const total = mix.val + caVal + truckVal + lavVal + arlaVal + lubVal;
  const itens = [
    { n: "MIX", v: mix.val, zero: mix.val === 0 },
    { n: "Centro Automotivo", v: caVal, zero: caVal === 0 },
    { n: "Truck Shop", v: truckVal, zero: truckVal === 0 },
    { n: "Lavacar", v: lavVal, zero: lavVal === 0 },
  ];
  if (tipo === "rodoviario") {
    itens.push({ n: "Arla", v: arlaVal, zero: arlaVal === 0 });
    itens.push({ n: "Balde Lubrificante", v: lubVal, zero: lubVal === 0 });
  }

  paintPanel({
    salario: 0,
    itens,
    bruto: total,
    pen: 0,
    penLabel: "Sem detrator para frentista",
    liq: total,
    alerts: [
      { t: "info", m: `Tipo de unidade: <strong>${tipo === "rodoviario" ? "Rodoviário" : "Urbano"}</strong> · Tipo de MIX identificado: <strong>${mix.label}</strong>` },
    ],
  });
}

/* ============================================
   ATENDENTE DE CAIXA  /  SUPERVISOR E GERENTE DE LOJA
   ============================================ */
function calcConveniencia({ valores, temMeta, temInv, faixa, perda }) {
  if (!temMeta) {
    return {
      val: 0,
      label: "Loja sem meta → não participa da premiação",
      bruto: 0, pen: 0, liq: 0,
      itens: [{ n: "Abono", v: 0, zero: true }],
      alerts: [{ t: "info", m: "Loja sem meta de conveniência — sem direito a abono." }],
    };
  }

  const f = faixa;
  let bruto = [0, valores.m1, valores.m2, valores.m3][f];
  let penLabel = "";

  // perdas
  let pen = 0;
  let bonusInv = 0;
  const p = CONFIG.perda;
  if (perda > p.thresholdZerar) {
    pen = bruto;
    penLabel = `Perda > ${p.thresholdZerar}% → 100% do abono perdido`;
  } else if (perda > p.thresholdReduzir) {
    pen = bruto * p.reducaoPercentual;
    penLabel = `Perda > ${p.thresholdReduzir}% e ≤ ${p.thresholdZerar}% → ${(p.reducaoPercentual * 100).toFixed(0)}% do abono perdido`;
  } else if (perda <= p.thresholdSemPerda && perda > p.thresholdBonus) {
    pen = 0;
    penLabel = `Perda ≤ ${String(p.thresholdSemPerda).replace(".", ",")}% e > ${String(p.thresholdBonus).replace(".", ",")}% → sem penalidade`;
  } else if (perda < p.thresholdBonus) {
    pen = 0;
    penLabel = `Perda < ${String(p.thresholdBonus).replace(".", ",")}% → sem penalidade${temInv ? "" : " (sem inventário, não recebe +R$ " + p.bonusInventario + ")"}`;
    if (temInv) {
      bonusInv = p.bonusInventario;
      penLabel += ` → +R$ ${p.bonusInventario} bônus`;
    }
  }
  const liq = Math.max(bruto - pen + bonusInv, 0);

  let faixaLabel = "Não bateu M1";
  if (f === 1) faixaLabel = "Bateu Meta 1";
  if (f === 2) faixaLabel = "Bateu Meta 2";
  if (f === 3) faixaLabel = "Bateu Meta 3";

  const alerts = [];
  if (perda > p.thresholdZerar) alerts.push({ t: "bad", m: `Perda ${pct(perda / 100)} > ${p.thresholdZerar}% → ABONO ZERADO.` });
  else if (perda > p.thresholdReduzir) alerts.push({ t: "warn", m: `Perda ${pct(perda / 100)} → 50% do abono perdido.` });
  else if (perda < p.thresholdBonus && temInv) alerts.push({ t: "info", m: `Perda < ${String(p.thresholdBonus).replace(".", ",")}% com inventário → bônus +R$ ${p.bonusInventario}.` });

  return {
    val: liq,
    label: `${faixaLabel} · ${penLabel}`,
    bruto,
    pen,
    liq,
    itens: [
      { n: "Abono base", v: bruto, zero: bruto === 0 },
      { n: "Bônus inventário", v: bonusInv, zero: bonusInv === 0 },
      { n: "Perda (desconto)", v: -pen, zero: pen === 0 },
    ],
    alerts,
  };
}

function calcCaixa() {
  // Caixa: assume sempre tem meta + tem inventário
  const perdaEl = $("cx_perda");
  const perdaVal = perdaEl ? perdaEl.value.trim() : "";
  const perdaNum = parseFloat(perdaVal);

  // Estado pendente: campo vazio
  if (perdaVal === "" || !isFinite(perdaNum)) {
    const out = $("out_cx");
    if (out) {
      out.classList.remove("zeroed", "partial", "full");
      out.innerHTML = `<div class="seg-col seg-result"><div class="lbl">⏳ Preencha o coeficiente de perda para calcular.</div></div>`;
    }
    paintPanel({
      salario: 0,
      itens: [],
      bruto: 0,
      pen: 0,
      penLabel: "Aguardando preenchimento",
      liq: 0,
      alerts: [{ t: "info", m: "Preencha o coeficiente de perda para ver o cálculo." }],
    });
    return;
  }

  const faixa = lerFaixa("cx_faixa");

  // Não bateu meta → zerar tudo (sem bônus, sem comissão)
  if (faixa === 0) {
    const out = $("out_cx");
    if (out) {
      out.classList.remove("partial", "full");
      out.classList.add("zeroed");
      out.innerHTML = `
        <div class="seg-col seg-result">
          <div><span class="badge m0">Não bateu meta</span></div>
          <div class="val">${brl(0)}</div>
          <div class="lbl">Faixa 0: cálculo zerado</div>
        </div>
        <div class="seg-col seg-formula">${buildFormulaHTML({
          parts: [
            { value: "R$ 0,00", label: "sem direito" },
            { value: "Meta 0", label: "faixa" },
          ],
          op: "·",
          eq: "=",
          result: brl(0),
          struck: true,
        })}</div>
      `;
    }
    paintPanel({
      salario: 0,
      itens: [{ n: "Não bateu meta", v: 0, zero: true }],
      bruto: 0,
      pen: 0,
      penLabel: "Sem direito a comissão",
      liq: 0,
      alerts: [
        { t: "warn", m: "Não bateu meta de conveniência → cálculo zerado. Sem direito a abono nem bônus de inventário." },
      ],
    });
    return;
  }

  const r = calcConveniencia({
    valores: CONFIG.caixa.valores,
    temMeta: true,
    temInv: true,
    faixa,
    perda: perdaNum,
  });
  const cxBadge = r.liq === 0
    ? '<span class="badge m0">Zerado</span>'
    : '<span class="badge m' + faixa + '">Meta ' + faixa + "</span>";
  // monta fórmula visual
  const cxValorBase = [0, CONFIG.caixa.valores.m1, CONFIG.caixa.valores.m2, CONFIG.caixa.valores.m3][faixa];
  const cxParts = [{ value: brl(cxValorBase), label: "Meta " + faixa }];
  let cxOps = [];
  if (r.pen > 0) {
    cxParts.push({ value: brl(-r.pen), label: "perda" });
    cxOps.push("+");
  }
  if (r.itens[1] && r.itens[1].v > 0) {
    cxParts.push({ value: brl(r.itens[1].v), label: "bônus inv." });
    cxOps.push("+");
  }
  const cxFormula = {
    parts: cxParts,
    op: cxOps[0] || "·",
    result: brl(r.liq),
    struck: r.liq === 0,
  };
  $("out_cx").className = "seg-out" + (r.liq === 0 ? " zeroed" : " partial");
  $("out_cx").innerHTML = `
    <div class="seg-col seg-result">
      <div>${cxBadge}</div>
      <div class="val">${brl(r.liq)}</div>
      <div class="lbl">${r.label}</div>
    </div>
    <div class="seg-col seg-formula">${buildFormulaHTML(cxFormula)}</div>
  `;
  paintPanel({
    salario: 0,
    itens: r.itens,
    bruto: r.bruto,
    pen: r.pen,
    penLabel: r.label,
    liq: r.liq,
    alerts: r.alerts,
  });
}

function calcGerenteLoja() {
  const perdaEl = $("gl_perda");
  const perdaVal = perdaEl ? perdaEl.value.trim() : "";
  const perdaNum = parseFloat(perdaVal);

  // Estado pendente: campo vazio
  if (perdaVal === "" || !isFinite(perdaNum)) {
    const out = $("out_gl");
    if (out) {
      out.classList.remove("zeroed", "partial", "full");
      out.innerHTML = `<div class="seg-col seg-result"><div class="lbl">⏳ Preencha o coeficiente de perda para calcular.</div></div>`;
    }
    paintPanel({
      salario: 0,
      itens: [],
      bruto: 0,
      pen: 0,
      penLabel: "Aguardando preenchimento",
      liq: 0,
      alerts: [{ t: "info", m: "Preencha o coeficiente de perda para ver o cálculo." }],
    });
    return;
  }

  const faixa = lerFaixa("gl_faixa");

  // Não bateu meta → zerar tudo (sem bônus, sem comissão)
  if (faixa === 0) {
    const out = $("out_gl");
    if (out) {
      out.classList.remove("partial", "full");
      out.classList.add("zeroed");
      out.innerHTML = `
        <div class="seg-col seg-result">
          <div><span class="badge m0">Não bateu meta</span></div>
          <div class="val">${brl(0)}</div>
          <div class="lbl">Faixa 0: cálculo zerado</div>
        </div>
        <div class="seg-col seg-formula">${buildFormulaHTML({
          parts: [
            { value: "R$ 0,00", label: "sem direito" },
            { value: "Meta 0", label: "faixa" },
          ],
          op: "·",
          eq: "=",
          result: brl(0),
          struck: true,
        })}</div>
      `;
    }
    paintPanel({
      salario: 0,
      itens: [{ n: "Não bateu meta", v: 0, zero: true }],
      bruto: 0,
      pen: 0,
      penLabel: "Sem direito a comissão",
      liq: 0,
      alerts: [
        { t: "warn", m: "Não bateu meta de conveniência → cálculo zerado. Sem direito a abono nem bônus de inventário." },
      ],
    });
    return;
  }

  const r = calcConveniencia({
    valores: CONFIG.gerenteLoja.valores,
    temMeta: true,
    temInv: true,
    faixa,
    perda: perdaNum,
  });
  const glBadge = r.liq === 0
    ? '<span class="badge m0">Zerado</span>'
    : '<span class="badge m' + faixa + '">Meta ' + faixa + "</span>";
  const glValorBase = [0, CONFIG.gerenteLoja.valores.m1, CONFIG.gerenteLoja.valores.m2, CONFIG.gerenteLoja.valores.m3][faixa];
  const glParts = [{ value: brl(glValorBase), label: "Meta " + faixa }];
  if (r.pen > 0) {
    glParts.push({ value: brl(-r.pen), label: "perda" });
  }
  if (r.itens[1] && r.itens[1].v > 0) {
    glParts.push({ value: brl(r.itens[1].v), label: "bônus inv." });
  }
  const glFormula = {
    parts: glParts,
    op: r.pen > 0 || (r.itens[1] && r.itens[1].v > 0) ? "+" : "·",
    result: brl(r.liq),
    struck: r.liq === 0,
  };
  $("out_gl").className = "seg-out" + (r.liq === 0 ? " zeroed" : " partial");
  $("out_gl").innerHTML = `
    <div class="seg-col seg-result">
      <div>${glBadge}</div>
      <div class="val">${brl(r.liq)}</div>
      <div class="lbl">${r.label}</div>
    </div>
    <div class="seg-col seg-formula">${buildFormulaHTML(glFormula)}</div>
  `;
  paintPanel({
    salario: 0,
    itens: r.itens,
    bruto: r.bruto,
    pen: r.pen,
    penLabel: r.label,
    liq: r.liq,
    alerts: r.alerts,
  });
}

/* ============================================
   Pintar o painel de resultado
   ============================================ */
function paintPanel({ salario, itens, bruto, pen, penLabel, liq, alerts, showNpsPenalty = false }) {
  $("tot_salario").textContent = brl(salario);
  $("tot_bruto").textContent = brl(bruto);

  // Penalidade NPS: visível apenas para Rodoviário e Urbano
  const penEl = $("tot_pen");
  const penRow = penEl ? penEl.parentElement : null;
  if (penRow) {
    penRow.classList.toggle("hidden", !showNpsPenalty);
    if (showNpsPenalty) {
      penEl.textContent = "- " + brl(pen);
      penRow.title = penLabel || "";
    }
  }

  $("tot_liq").textContent = brl(liq);

  const list = $("resultList");
  list.innerHTML = "";
  itens.forEach((it) => {
    const div = document.createElement("div");
    div.className = "item" + (it.zero ? " zero" : "");
    div.innerHTML = `<span class="name">${it.n}</span><span class="v">${brl(it.v)}</span>`;
    list.appendChild(div);
  });

  const al = $("alerts");
  al.innerHTML = "";
  (alerts || []).forEach((a) => {
    const d = document.createElement("div");
    d.className = "alert " + a.t;
    d.innerHTML = a.m;
    al.appendChild(d);
  });
}

/* ============================================
   Roteamento de funções
   ============================================ */
const calculos = {
  rodoviario: calcRodoviario,
  urbano: calcUrbano,
  frentista: calcFrentista,
  caixa: calcCaixa,
  "gerente-loja": calcGerenteLoja,
};

let activeRole = "rodoviario";

const ROLE_LABELS = {
  rodoviario:    "Gerente Rodoviário",
  urbano:        "Gerente Urbano",
  frentista:     "Frentista",
  caixa:         "Atendente de Caixa",
  "gerente-loja": "Supervisor / Gerente de Loja",
};

function setRole(role) {
  activeRole = role;
  document.querySelectorAll(".role-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.role === role);
  });
  document.querySelectorAll(".role-section").forEach((s) => {
    s.classList.toggle("active", s.dataset.role === role);
  });
  const titleEl = $("resultTitle");
  if (titleEl) titleEl.textContent = "Resultado — " + (ROLE_LABELS[role] || "");
  const salRow = $("tot_salario") ? $("tot_salario").parentElement : null;
  if (salRow) salRow.classList.toggle("hidden", role === "frentista");
  try {
    calcular();
  } catch (err) {
    console.error("[setRole] calcular() falhou para role=" + role, err);
  }
}

function calcular() {
  const fn = calculos[activeRole];
  if (fn) fn();
}

/* ============================================
   Botão limpar
   ============================================ */
function limpar() {
  document
    .querySelectorAll(`[data-role="${activeRole}"] input`)
    .forEach((el) => {
      if (el.type === "checkbox") el.checked = false;
      else if (el.type === "radio") el.checked = (el.value === "0");
      else if (el.tagName === "SELECT") el.selectedIndex = 0;
      else el.value = "";
    });
  syncLubQtdDisabled();
  syncFrentistaMixGate();
  calcular();
}

/* ============================================
   Inicialização
   ============================================ */
document.addEventListener("DOMContentLoaded", () => {
  // tabs
  document.querySelectorAll(".role-btn").forEach((b) => {
    b.addEventListener("click", () => setRole(b.dataset.role));
  });

  // qualquer input → recalcula
  document.querySelectorAll("input, select").forEach((el) => {
    el.addEventListener("input", calcular);
    el.addEventListener("change", calcular);
  });

  // toggles de NPS → habilita/desabilita o campo numérico
  const wireNpsToggle = (toggleId, inputId) => {
    const t = $(toggleId);
    const i = $(inputId);
    if (t && i) {
      t.addEventListener("change", () => {
        i.disabled = !t.checked;
        calcular();
      });
    }
  };
  wireNpsToggle("rod_nps_ativo", "rod_nps");
  wireNpsToggle("urb_nps_ativo", "urb_nps");

  const npsEnabled = !!(CONFIG.nps && CONFIG.nps.enableNPS);
  ["rodoviario", "urbano"].forEach((role) => {
    document.querySelectorAll(`.role-section[data-role="${role}"] fieldset`).forEach((fs) => {
      const legend = fs.querySelector("legend");
      if (legend && legend.textContent.trim().startsWith("Detrator (NPS)")) {
        fs.classList.toggle("hidden", !npsEnabled);
      }
    });
  });
  const penRow = $("tot_pen") ? $("tot_pen").parentElement : null;
  if (penRow) penRow.classList.toggle("hidden", !npsEnabled);

  // NPS: bloqueia entrada de decimais
  wireNpsIntegerInput("rod_nps");
  wireNpsIntegerInput("urb_nps");

  // Validação Balde Lubrificante: baldes só editáveis quando galões (R$) > 0
  const lubCaEl = $("fr_lub_ca");
  if (lubCaEl) {
    lubCaEl.addEventListener("input", () => {
      syncLubQtdDisabled();
      calcular();
    });
    syncLubQtdDisabled();
  }

  // Gate MIX da unidade: volumes só ficam editáveis quando MIX > 30%
  const frMixEl = $("fr_mix_unidade");
  if (frMixEl) {
    frMixEl.addEventListener("input", () => {
      syncFrentistaMixGate();
      calcular();
    });
    syncFrentistaMixGate();
  }

  // popover "Tipos de lavagens" (Frentista)
  const lavInfoBtn = $("fr_lav_info");
  const lavPop = $("fr_lav_popover");
  if (lavInfoBtn && lavPop) {
    lavInfoBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = lavPop.hidden;
      lavPop.hidden = !willOpen;
      lavInfoBtn.setAttribute("aria-expanded", String(willOpen));
    });
    document.addEventListener("click", (e) => {
      if (!lavPop.hidden && !lavPop.contains(e.target) && e.target !== lavInfoBtn) {
        lavPop.hidden = true;
        lavInfoBtn.setAttribute("aria-expanded", "false");
      }
    });
  }

  // botões
  $("btnLimpar").addEventListener("click", limpar);

  // sufixos de peso/valor nos botões de faixa
  populateFaixaLabels();

  // estado inicial
  setRole("rodoviario");
});
