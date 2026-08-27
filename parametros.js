/* ============================================
   Parâmetros de Negócio — Monte Carlo
   Edite este arquivo para ajustar regras
   sem precisar tocar em script.js.
   ============================================ */
window.CONFIG = {
  pctFaixa:            [0, 0.15, 0.30, 0.50],
  pctFaixaFrentista:   [0.025, 0.05, 0.075, 0.10],

  nps: {
    enableNPS:     false,
    thresholds:    [80, 70, 60],
    penalties:     [0, 0.15, 0.25, 0.40],
    labels:        ["Sem penalidade", "-15% (faixa 70-80)", "-25% (faixa 60-70)", "-40% (abaixo de 60)"],
  },

  pesosRodoviario: {
    comAditivado:  { lb: 0.30, vol: 0.30, ca: 0.10, arla: 0.10, turn: 0.10, mix: 0.10 },
    semAditivado:  { lb: 0.30, vol: 0.30, ca: 0.15, arla: 0.15, turn: 0.10, mix: 0.00 },
    bonusTurnover: 0.15,
  },

  pesosUrbano: {
    pesos:         { vol: 0.30, ca: 0.20, lav: 0.20, turn: 0.10, mix: 0.20 },
    bonusTurnover: 0.15,
  },

  mixFrentista: {
    thresholds:      [45, 35, 30],
    multiplicadores: [0.03, 0.02, 0.01, 0],
  },

  caTruck: {
    gatingMinimo: 600,
  },

  lavacar: {
    minimoTotal:   20,
    precosPorTipo: [1.00, 2.50, 3.50, 4.50],
  },

  arla: {
    minimoLitros:  1000,
    precoPorLitro: 0.10,
  },

  baldeLubrificante: {
    tiers: [
      { min: 10, precoUnitario: 10 },
      { min: 5,  precoUnitario: 5  },
    ],
  },

  caixa: {
    valores: { m1: 200, m2: 350, m3: 550 },
  },

  gerenteLoja: {
    valores: { m1: 300, m2: 550, m3: 900 },
  },

  perda: {
    thresholdZerar:    5,
    thresholdReduzir:  1,
    thresholdSemPerda: 0.99,
    thresholdBonus:    0.6,
    reducaoPercentual: 0.5,
    bonusInventario:   100,
  },
};
