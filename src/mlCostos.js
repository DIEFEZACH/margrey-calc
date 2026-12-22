// src/mlCostos.js
// Motor de costos de Mercado Libre México v2 — tarifas vigentes desde el
// 1 de diciembre de 2026 (baja de envío y de algunas comisiones en productos
// de menos de $149). Verificado contra 21 cobros reales de la cuenta el
// 21/22-dic-2026 (ver scripts/probar-ml.mjs). La versión anterior se verificó
// el 23-ago-2026.
//
// Recibes = Precio − Cargo por venta − Envío − ISR − IVA retenido
// No hay cargo fijo aparte: en productos baratos el cobro fijo es el envío,
// que ML descuenta aunque lo pague el comprador.

export const TARIFAS_ML_VIGENTES = "1-dic-2026";
export const PRECIO_MINIMO_ML = 35;
export const UMBRAL_ENVIO_GRATIS = 299;
export const UMBRAL_REBAJA = 149; // baja de comisión y envío del 1-dic-2026
export const PESO_MAXIMO_ML = 50;

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/* ============================================================
 *  1. CARGO POR VENTA — depende de la subcategoría de la publicación
 * ============================================================
 * clasica / premium: % normal. Premium NO siempre es Clásica + 3
 * (limpieza del hogar es +4.5).
 * bajo149: % en Clásica cuando el precio es < $149. null = sin verificar:
 * se usa el normal y se avisa.
 * ok: false = dato de una tabla de terceros, no visto en la cuenta.
 */
export const CATEGORIAS_ML = {
  abrillantadores:   { nombre: "Abrillantadores (auto)",        clasica: 9,    premium: 12,   bajo149: 9,    ok: true },
  desengrasantes:    { nombre: "Desengrasantes (auto)",         clasica: 9,    premium: 12,   bajo149: null, ok: true },
  ceras:             { nombre: "Ceras (auto)",                  clasica: 12,   premium: 15,   bajo149: null, ok: true },
  shampoos:          { nombre: "Shampoos (auto)",               clasica: 12,   premium: 15,   bajo149: 12,   ok: true },
  aromatizantes:     { nombre: "Aromatizantes (auto)",          clasica: 12,   premium: 15,   bajo149: null, ok: true },
  rayones:           { nombre: "Rayones y pulimentos",          clasica: 12,   premium: 15,   bajo149: null, ok: true },
  tratamientos:      { nombre: "Tratamientos (auto)",           clasica: 12,   premium: 15,   bajo149: null, ok: true },
  limpiaparabrisas:  { nombre: "Limpiaparabrisas",              clasica: 12,   premium: 15,   bajo149: 12,   ok: true },
  aditivos:          { nombre: "Aditivos (auto)",               clasica: 12,   premium: 15,   bajo149: null, ok: true },
  jabones:           { nombre: "Jabones (Mano Clean)",          clasica: 14.9, premium: 17.9, bajo149: null, ok: true },
  limpiadores:       { nombre: "Limpiadores de piel (auto)",    clasica: 15,   premium: 18,   bajo149: null, ok: true },
  lubricantes:       { nombre: "Lubricantes",                   clasica: 15,   premium: 18,   bajo149: null, ok: true },
  limpieza_hogar:    { nombre: "Limpieza del hogar",            clasica: 15,   premium: 19.5, bajo149: 13,   ok: true },
  limpiador_solar:   { nombre: "Limpiador de paneles solares",  clasica: 14,   premium: null, bajo149: null, ok: true },
  limpiador_multiusos_auto: { nombre: "Limpiador multiusos (auto)", clasica: 12, premium: null, bajo149: null, ok: true },
  cuidado_piel:      { nombre: "Cuidado de la piel",            clasica: 14,   premium: 17,   bajo149: null, ok: true, premiumTerceros: true },
  shampoo_cabello:   { nombre: "Shampoo para cabello",          clasica: 14.5, premium: 17.5, bajo149: 7.5,  ok: true, premiumTerceros: true },
  repelente_insectos:{ nombre: "Repelente de insectos",         clasica: null, premium: null, bajo149: 13,   ok: true },
  alimentos_bebidas: { nombre: "Alimentos y bebidas (IVA 0%)",  clasica: 11,   premium: null, bajo149: 11,   ok: true, ivaCero: true },
  suplementos:       { nombre: "Suplementos",                   clasica: 14.9, premium: 19.4, bajo149: null, ok: false },
};

// Lanza un Error con mensaje para el usuario si no hay porcentaje.
export function comision(categoria, tipo = "clasica", precio = Infinity) {
  const c = CATEGORIAS_ML[categoria];
  if (!c) throw new Error(categoria ? `Categoría ML sin definir: ${categoria}` : "Falta categoría ML");
  if (tipo === "clasica" && precio < UMBRAL_REBAJA && c.bajo149 != null) return c.bajo149;
  const pct = c[tipo];
  if (pct == null) {
    throw new Error(
      `Sin comisión ${tipo === "premium" ? "Premium" : "Clásica"} verificada para ${c.nombre}${
        tipo === "clasica" && c.bajo149 != null ? " desde $149" : ""
      }`
    );
  }
  return pct;
}

// true cuando el % usado no está confirmado en la cuenta.
export function comisionPorValidar(categoria, tipo = "clasica", precio = Infinity) {
  const c = CATEGORIAS_ML[categoria];
  if (!c) return true;
  if (!c.ok) return true;
  if (tipo === "premium" && c.premiumTerceros) return true;
  // < $149 sin dato de rebaja: se usa el normal, puede ser menor en ML.
  return tipo === "clasica" && precio < UMBRAL_REBAJA && c.bajo149 == null;
}

/* ============================================================
 *  2. RETENCIONES — pagos al SAT acreditables, no comisión de ML
 * ============================================================
 * IVA 16%: base = precio / 1.16, ISR 2.5% e IVA 8% sobre la base.
 * IVA 0% (alimentos y agua): base = precio completo, sin IVA retenido.
 * Sin RFC: ISR 20% e IVA 16%.
 */
export function retenciones(precio, { ivaCero = false, conRfc = true } = {}) {
  const base = ivaCero ? precio : precio / 1.16;
  const isr = r2(base * (conRfc ? 0.025 : 0.2));
  const iva = ivaCero ? 0 : r2(base * (conRfc ? 0.08 : 0.16));
  return { isr, iva, total: r2(isr + iva) };
}

/* ============================================================
 *  3. ENVÍO — 7 rangos de precio desde el 1-dic-2026
 * ============================================================
 * Tarifas con el 50% de reputación verde / MercadoLíder. Límite de peso
 * inclusivo: 2.00 kg paga "hasta 2"; 2.01 kg paga "hasta 3".
 * Con envío gratis (obligatorio desde $299) se cobra al menos la
 * columna $299–498.99. Aplica a producto nuevo por Full, Colecta,
 * Agencia o Correo; no a Flex ni usados.
 */
export const TOPES_PRECIO = [98.99, 148.99, 198.99, 298.99, 498.99, 998.99, Infinity];
export const RANGOS_PRECIO_TEXTO = [
  "menos de $99", "$99–148.99", "$149–198.99", "$199–298.99",
  "$299–498.99", "$499–998.99", "$999 o más",
];
const COL_ENVIO_GRATIS = 4;
const FACTOR_REBAJA = 0.8575; // −14.25% en < $149, comprobado en 6 celdas
// [kg máx, <99, 99–198.99, 199–298.99, 299–498.99, 499–998.99, 999+] (tarifa anterior; <149 se rebaja abajo)
const BASE = [
  [0.3, 25, 32, 35, 52.4, 65.5, 65.5],   [0.5, 28.5, 34, 38, 56, 70, 70],
  [1, 33, 38, 39, 59.6, 74.5, 74.5],     [2, 35, 40, 41, 67.6, 84.5, 84.5],
  [3, 37, 46, 48, 76, 88.5, 95],         [4, 39, 50, 54, 82.4, 95.5, 103],
  [5, 40, 53, 59, 88, 102.5, 110],       [7, 45, 59, 70, 98, 122.5, 122.5],
  [9, 51, 67, 81, 111.6, 139.5, 139.5],  [12, 59, 78, 96, 129.2, 161.5, 161.5],
  [15, 69, 92, 113, 152, 190, 190],      [20, 81, 108, 140, 178, 222.5, 222.5],
  [30, 102, 137, 195, 225.2, 281.5, 281.5], [40, 126, 170, 250, 279.2, 349, 349],
  [50, 163, 220, 305, 361.2, 451.5, 451.5],
];
export const TABLA_ENVIO = BASE.map(([kg, a, b, c, d, e, f]) => [
  kg,
  [r2(a * FACTOR_REBAJA), r2(b * FACTOR_REBAJA), b, c, d, e, f],
]);

// Lo que paga cada reputación respecto a la tarifa completa.
export const PAGO_POR_REPUTACION = {
  verde: 0.5, amarilla: 0.6, sin_reputacion: 0.6, naranja: 1, roja: 1,
};
export const REPUTACIONES_ML = [
  ["verde", "Verde / MercadoLíder"],
  ["amarilla", "Amarilla"],
  ["sin_reputacion", "Sin reputación"],
  ["naranja", "Naranja"],
  ["roja", "Roja"],
];

// Fila de la tabla y columna que aplican; null si pasa de 50 kg.
export function rangoEnvio(pesoKg, precio, envioGratis) {
  const iFila = TABLA_ENVIO.findIndex((f) => pesoKg <= f[0]);
  if (iFila < 0) return null;
  let iCol = TOPES_PRECIO.findIndex((t) => precio <= t);
  if (envioGratis || precio >= UMBRAL_ENVIO_GRATIS) iCol = Math.max(iCol, COL_ENVIO_GRATIS);
  return {
    hastaKg: TABLA_ENVIO[iFila][0],
    desdeKg: iFila > 0 ? TABLA_ENVIO[iFila - 1][0] : 0,
    siguienteKg: TABLA_ENVIO[iFila + 1]?.[0] ?? null,
    rangoPrecio: RANGOS_PRECIO_TEXTO[iCol],
    iFila,
    iCol,
  };
}

export function costoEnvio(pesoKg, precio, envioGratis, reputacion = "verde") {
  const r = rangoEnvio(pesoKg, precio, envioGratis);
  if (!r) throw new Error(`Más de ${PESO_MAXIMO_ML} kg: cotizar en el simulador de ML`);
  const factor = (PAGO_POR_REPUTACION[reputacion] ?? 0.5) / 0.5;
  return r2(TABLA_ENVIO[r.iFila][1][r.iCol] * factor);
}

/* ============================================================
 *  4. PESO FACTURABLE — el MAYOR entre físico y volumétrico
 * ============================================================
 * volumétrico = largo × ancho × alto (cm, ya empacado) ÷ 5000.
 * Comprobado: caja 18×20×34 con 1.541 kg pagó la tarifa de 2 a 3 kg.
 * Colchón (+2 cm y +0.5 kg) editable; con medida ya declarada en ML se
 * usa pesoFacturableCaja() sin colchón.
 */
export const PAD_CM = 2;
export const SOBREPESO_KG = 0.5;
export const DIVISOR_VOLUMETRICO = 5000;

export function pesoFacturableCaja([l, w, h], fisicoKg) {
  const vol = (l * w * h) / DIVISOR_VOLUMETRICO;
  return {
    volumetrico: r2(vol),
    fisico: fisicoKg,
    caja: [l, w, h],
    kg: Math.max(vol, fisicoKg),
    manda: vol > fisicoKg ? "volumen" : "peso",
  };
}

// Acomoda q piezas en la caja más compacta posible.
export function caja(dimProducto, q = 1, padCm = PAD_CM) {
  const [l, w, h] = dimProducto;
  let mejor = null;
  for (let nx = 1; nx <= q; nx++) {
    for (let ny = 1; ny <= q; ny++) {
      const nz = Math.ceil(q / (nx * ny));
      if (nx * ny * nz < q) continue;
      const L = nx * l + padCm, W = ny * w + padCm, H = nz * h + padCm;
      const v = L * W * H;
      if (!mejor || v < mejor.v) mejor = { L: +L.toFixed(1), W: +W.toFixed(1), H: +H.toFixed(1), v };
    }
  }
  return { dim: [mejor.L, mejor.W, mejor.H], volumetrico: +(mejor.v / DIVISOR_VOLUMETRICO).toFixed(2) };
}

export function pesoFacturable(dimProducto, pesoUnitarioKg, q = 1, { padCm = PAD_CM, sobrepesoKg = SOBREPESO_KG } = {}) {
  const fisico = +(q * pesoUnitarioKg + 0.15 + sobrepesoKg).toFixed(2); // 150 g de caja + colchón
  const c = caja(dimProducto, q, padCm);
  return {
    fisico,
    caja: c.dim,
    volumetrico: c.volumetrico,
    kg: Math.max(fisico, c.volumetrico),
    manda: c.volumetrico > fisico ? "volumen" : "peso",
  };
}

/* ============================================================
 *  5. DESGLOSE, PRECIO OBJETIVO Y ZONAS MUERTAS
 * ============================================================
 * Opciones: categoria, tipo ('clasica' | 'premium'), pesoKg, envioGratis
 * (ofrecerlo abajo de $299; arriba es obligatorio), reputacion, ivaCero
 * (por default el de la categoría), conRfc, comisionPct (comisión real
 * capturada; manda sobre la tabla).
 * Lanza Error con mensaje para el usuario cuando no se puede calcular.
 */
export function desglose(
  precio,
  { categoria, tipo = "clasica", pesoKg, envioGratis = false, reputacion = "verde", ivaCero, conRfc = true, comisionPct } = {}
) {
  const pct = comisionPct != null && comisionPct !== "" && Number.isFinite(Number(comisionPct))
    ? Number(comisionPct)
    : comision(categoria, tipo, precio);
  const cargo = r2((precio * pct) / 100);
  const envio = costoEnvio(pesoKg, precio, envioGratis, reputacion);
  const ret = retenciones(precio, {
    ivaCero: ivaCero ?? !!CATEGORIAS_ML[categoria]?.ivaCero,
    conRfc,
  });
  return {
    precio,
    comisionPct: pct,
    cargoPorVenta: cargo,
    costoEnvio: envio,
    envioGratis: !!envioGratis || precio >= UMBRAL_ENVIO_GRATIS,
    isr: ret.isr,
    ivaRetenido: ret.iva,
    impuestos: ret.total,
    recibes: r2(precio - cargo - envio - ret.total),
  };
}

// Precio mínimo (entero) cuyo Recibes alcanza el objetivo. Nunca regresa un
// precio que deje menos del objetivo. Salta precios sin comisión definida.
export function precioParaRecibir(neto, opts) {
  for (let p = PRECIO_MINIMO_ML; p <= 200000; p++) {
    let d;
    try {
      d = desglose(p, opts);
    } catch (e) {
      if (/kg/.test(e.message) || /Falta categoría|sin definir/.test(e.message)) throw e;
      continue;
    }
    if (d.recibes >= neto) return d;
  }
  return null;
}

export const CORTES_PRECIO = [99, 149, 199, 299, 499, 999];

// Detecta si al precio dado se recibe menos que justo antes de algún corte.
// Regresa { corte, precioMejor, recibesMejor, recibes, recuperaEn } o null.
export function zonaMuerta(precio, opts) {
  let actual;
  try {
    actual = desglose(precio, opts);
  } catch {
    return null;
  }
  let peor = null;
  for (const corte of CORTES_PRECIO) {
    if (precio < corte) continue;
    const antes = corte - 1;
    if (antes < PRECIO_MINIMO_ML) continue;
    let previo;
    try {
      previo = desglose(antes, opts);
    } catch {
      continue;
    }
    if (previo.recibes <= actual.recibes) continue;
    let recuperaEn = null;
    for (let p = corte; p <= corte * 3; p++) {
      try {
        if (desglose(p, opts).recibes >= previo.recibes) { recuperaEn = p; break; }
      } catch {
        break;
      }
    }
    if (!peor || previo.recibes > peor.recibesMejor) {
      peor = { corte, precioMejor: antes, recibesMejor: previo.recibes, recibes: actual.recibes, recuperaEn };
    }
  }
  return peor;
}

/* ============================================================
 *  6. LAS 4 VARIANTES Y LA ESCALERA MAYORISTA
 * ============================================================ */
export const VARIANTES = [
  { id: "A", tipo: "clasica", envioGratis: true },
  { id: "B", tipo: "clasica", envioGratis: false },
  { id: "C", tipo: "premium", envioGratis: true },
  { id: "D", tipo: "premium", envioGratis: false },
];

// SIN VALIDAR contra un pedido mayorista real: supone un solo paquete por
// escalón. Si el cliente compra varias unidades de una publicación, ML cobra
// envío × unidades; un kit publicado como un solo producto paga un envío.
export function escaleraMayorista(
  { dimProducto, pesoUnitarioKg, netoUnitario, ...opts },
  maxPiezas = 15
) {
  const req = [];
  for (let q = 1; q <= maxPiezas; q++) {
    const f = pesoFacturable(dimProducto, pesoUnitarioKg, q);
    const d = precioParaRecibir(netoUnitario * q, { ...opts, pesoKg: f.kg });
    if (!d) break;
    req.push({ q, unit: Math.ceil(d.precio / q), caja: f.caja, pesoKg: f.kg, manda: f.manda });
  }
  for (let i = req.length - 2; i >= 0; i--) req[i].unit = Math.max(req[i].unit, req[i + 1].unit);
  return req.map((r) => ({ ...r, total: r.unit * r.q }));
}
