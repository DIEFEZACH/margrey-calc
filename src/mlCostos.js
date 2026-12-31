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

// Centavos enteros de un importe. Corrige el ruido de punto flotante
// (36.015 puede venir como 36.01499999) antes de redondear.
const aCentavos = (n) => Number((n * 100).toFixed(6));
// Redondeo a centavos, empates hacia arriba (envío, ISR e IVA).
const redondearArriba = (n) => Math.round(aCentavos(n)) / 100;

// true si el precio tiene más de dos decimales: ML no los acepta.
export function precioConMasDeDosDecimales(precio) {
  const c = aCentavos(Number(precio));
  return Math.abs(c - Math.round(c)) > 1e-6;
}

// Comisión en centavos como la cobra ML: precio en centavos por la tasa
// en puntos base, con los empates al par (comprobado en 36 simulaciones
// del 30-dic-2026: $99 × 17.5% = $17.32, no $17.33).
export function importeComision(precio, pct) {
  const centavos = Math.round(aCentavos(precio));
  const puntosBase = Math.round(Number((pct * 100).toFixed(6)));
  const num = centavos * puntosBase; // entero exacto
  let q = Math.floor(num / 10000);
  const resto = num - q * 10000;
  if (resto > 5000 || (resto === 5000 && q % 2 === 1)) q += 1;
  return q / 100;
}

/* ============================================================
 *  1. CARGO POR VENTA — depende de la subcategoría de la publicación
 * ============================================================
 * Cuatro tasas por categoría: Clásica y Premium, debajo de $149 y desde
 * $149. null = sin dato; nunca se toma como 0 ni se copia de otra
 * categoría. Si falta la tasa debajo de $149 se usa la de desde $149
 * (ML solo baja la comisión en ese tramo) y se avisa que está por
 * validar. Si falta la de desde $149 no se calcula.
 * ok: false = dato de una tabla de terceros, no visto en la cuenta.
 * fuente / fecha: de dónde sale el dato.
 * Matriz del 30-dic-2026: 5,466 fichas de 9 cuentas (ML/matriz-81).
 */
const t = (clasicaMenor149, clasicaDesde149, premiumMenor149, premiumDesde149) => ({
  clasicaMenor149, clasicaDesde149, premiumMenor149, premiumDesde149,
});
const PANEL_DIC = "Panel y cobros de las cuentas, 21/22-dic-2026";
const MATRIZ_DIC = "Matriz de 5,466 fichas, 30-dic-2026";
export const CATEGORIAS_ML = {
  abrillantadores:   { nombre: "Abrillantadores (auto)",        ...t(9, 9, 12, 12),        ok: true, fuente: MATRIZ_DIC, fecha: "2026-12-30" },
  desengrasantes:    { nombre: "Desengrasantes (auto)",         ...t(9, 9, 12, 12),        ok: true, fuente: MATRIZ_DIC, fecha: "2026-12-30" },
  ceras:             { nombre: "Ceras (auto)",                  ...t(12, 12, 15, 15),      ok: true, fuente: MATRIZ_DIC, fecha: "2026-12-30" },
  shampoos:          { nombre: "Shampoos (auto)",               ...t(12, 12, 15, 15),      ok: true, fuente: MATRIZ_DIC, fecha: "2026-12-30" },
  aromatizantes:     { nombre: "Aromatizantes (auto)",          ...t(12, 12, 15, 15),      ok: true, fuente: MATRIZ_DIC, fecha: "2026-12-30" },
  rayones:           { nombre: "Rayones y pulimentos",          ...t(12, 12, 15, 15),      ok: true, fuente: MATRIZ_DIC, fecha: "2026-12-30" },
  tratamientos:      { nombre: "Tratamientos (auto)",           ...t(null, 12, null, 15),  ok: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  limpiaparabrisas:  { nombre: "Limpiaparabrisas",              ...t(12, 12, 15, 15),      ok: true, fuente: MATRIZ_DIC, fecha: "2026-12-30" },
  aditivos:          { nombre: "Aditivos (auto)",               ...t(null, 12, null, 15),  ok: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  otros_cuidado_auto:{ nombre: "Cuidado Automotriz › Otros",    ...t(13, 15, 17.5, 19.5),  ok: true, fuente: "Simulador ML y 102 fichas de kits, 30-dic-2026", fecha: "2026-12-30" },
  jabones:           { nombre: "Jabones (Mano Clean)",          ...t(null, 14.9, null, 17.9), ok: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  limpiadores:       { nombre: "Limpiadores de piel (auto)",    ...t(null, 15, null, 18),  ok: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  lubricantes:       { nombre: "Lubricantes",                   ...t(null, 15, null, 18),  ok: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  limpieza_hogar:    { nombre: "Limpieza del hogar",            ...t(13, 15, null, 19.5),  ok: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  limpiador_solar:   { nombre: "Limpiador de paneles solares",  ...t(null, 14, null, null), ok: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  limpiador_multiusos_auto: { nombre: "Limpiador multiusos (auto)", ...t(null, 12, null, null), ok: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  cuidado_piel:      { nombre: "Cuidado de la piel",            ...t(null, 14, null, 17),  ok: true, premiumTerceros: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  shampoo_cabello:   { nombre: "Shampoo para cabello",          ...t(7.5, 14.5, null, 17.5), ok: true, premiumTerceros: true, fuente: MATRIZ_DIC, fecha: "2026-12-30" },
  repelente_insectos:{ nombre: "Repelente de insectos",         ...t(13, null, null, null), ok: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  alimentos_bebidas: { nombre: "Alimentos y bebidas (IVA 0%)",  ...t(11, 11, null, null),  ok: true, ivaCero: true, fuente: PANEL_DIC, fecha: "2026-12-22" },
  suplementos:       { nombre: "Suplementos",                   ...t(null, 14.9, null, 19.4), ok: false, fuente: "Tabla de terceros", fecha: null },
};

const nombreTipo = (tipo) => (tipo === "premium" ? "Premium" : "Clásica");

// Tasa que aplica y si se tomó de otro tramo. null si no hay dato.
function tasaAplicable(c, tipo, precio) {
  const pre = tipo === "premium" ? "premium" : "clasica";
  const menor = c[`${pre}Menor149`];
  const desde = c[`${pre}Desde149`];
  if (precio < UMBRAL_REBAJA) {
    if (menor != null) return { pct: menor, sustituida: false };
    if (desde != null) return { pct: desde, sustituida: true };
    return null;
  }
  return desde != null ? { pct: desde, sustituida: false } : null;
}

// Lanza un Error con mensaje para el usuario si no hay porcentaje.
export function comision(categoria, tipo = "clasica", precio = Infinity) {
  const c = CATEGORIAS_ML[categoria];
  if (!c) throw new Error(categoria ? `Categoría ML sin definir: ${categoria}` : "Falta categoría ML");
  const tasa = tasaAplicable(c, tipo, precio);
  if (!tasa) {
    throw new Error(
      `Sin comisión ${nombreTipo(tipo)} verificada para ${c.nombre} ${precio < UMBRAL_REBAJA ? "debajo de" : "desde"} $149`
    );
  }
  return tasa.pct;
}

// true cuando el % usado no está confirmado en la cuenta.
export function comisionPorValidar(categoria, tipo = "clasica", precio = Infinity) {
  const c = CATEGORIAS_ML[categoria];
  if (!c) return true;
  if (!c.ok) return true;
  if (tipo === "premium" && c.premiumTerceros) return true;
  const tasa = tasaAplicable(c, tipo, precio);
  return !tasa || tasa.sustituida;
}

// Texto corto de las cuatro tasas, para la lista de categorías.
export function textoTasas(c) {
  const f = (v) => (v == null ? "?" : `${v}%`);
  return `Clásica ${f(c.clasicaMenor149)} / ${f(c.clasicaDesde149)} · Premium ${f(c.premiumMenor149)} / ${f(c.premiumDesde149)} (<$149 / desde $149)`;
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
  const isr = redondearArriba(base * (conRfc ? 0.025 : 0.2));
  const iva = ivaCero ? 0 : redondearArriba(base * (conRfc ? 0.08 : 0.16));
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
// Sin redondear: el factor de reputación se aplica antes de redondear,
// una sola vez (amarilla: 35 × 0.8575 × 1.2 = $36.02, no $30.01 × 1.2).
const TABLA_ENVIO_EXACTA = BASE.map(([kg, a, b, c, d, e, f]) => [
  kg,
  [a * FACTOR_REBAJA, b * FACTOR_REBAJA, b, c, d, e, f],
]);
export const TABLA_ENVIO = TABLA_ENVIO_EXACTA.map(([kg, fila]) => [kg, fila.map(redondearArriba)]);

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
  return redondearArriba(TABLA_ENVIO_EXACTA[r.iFila][1][r.iCol] * factor);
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
  if (!Number.isFinite(Number(precio)) || precio <= 0) throw new Error("Precio inválido");
  if (precioConMasDeDosDecimales(precio)) throw new Error("El precio no puede tener más de dos decimales");
  const cargo = importeComision(precio, pct);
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
    recibes: (Math.round(aCentavos(precio)) - Math.round(aCentavos(cargo)) - Math.round(aCentavos(envio)) - Math.round(aCentavos(ret.total))) / 100,
  };
}

const esErrorFatal = (e) => /kg/.test(e.message) || /Falta categoría|sin definir/.test(e.message);

function intentarDesglose(precio, opts) {
  try {
    return desglose(precio, opts);
  } catch (e) {
    if (esErrorFatal(e)) throw e;
    return null;
  }
}

// Primer precio, al centavo, desde `desde` y hasta `hasta`, cuyo desglose
// cumple `cumple(d)`. Busca por pesos y afina el último peso al centavo;
// en cada corte revisa también el centavo anterior ($98.99, $148.99…),
// que puede cumplir aunque el corte no. Dentro de un tramo, Recibes
// sube con el precio, así que el primer centavo que cumple es el mínimo.
function primerPrecio(cumple, opts, desde = PRECIO_MINIMO_ML, hasta = 200000) {
  const ok = (p) => {
    const d = intentarDesglose(p, opts);
    return d && cumple(d) ? d : null;
  };
  const afinar = (desdeCent, hastaCent) => {
    for (let c = desdeCent; c <= hastaCent; c++) {
      const d = ok(c / 100);
      if (d) return d;
    }
    return null;
  };
  const inicioCent = Math.round(aCentavos(desde));
  const finCent = Math.round(aCentavos(hasta));
  // Primer peso entero en el rango (o el mismo inicio si ya es entero).
  let p = Math.ceil(inicioCent / 100);
  // Centavos entre el inicio y el primer peso entero.
  if (inicioCent < p * 100) {
    const d = afinar(inicioCent, Math.min(p * 100 - 1, finCent));
    if (d) return d;
  }
  for (; p * 100 <= finCent; p++) {
    const desdeCent = Math.max(inicioCent, (p - 1) * 100 + 1);
    if (CORTES_PRECIO.includes(p) && p * 100 - 1 >= inicioCent && ok(p - 0.01)) {
      return afinar(desdeCent, p * 100 - 1);
    }
    if (ok(p)) return afinar(desdeCent, p * 100);
  }
  // Centavos sueltos al final del rango (por ejemplo hasta $297.99).
  if (finCent > (p - 1) * 100 && finCent % 100 !== 0) {
    return afinar(Math.max(inicioCent, (p - 1) * 100 + 1), finCent);
  }
  return null;
}

// Precio mínimo, al centavo, cuyo Recibes alcanza el objetivo. Nunca
// regresa un precio que deje menos. Salta precios sin comisión definida.
// meta: { margenPct, costo } busca en cambio el primer precio con
// Recibes − costo ≥ margenPct% del precio, comparado sin redondear.
// precioMaximo: tope (por ejemplo 297.99 en kits); sin solución → null.
export function precioParaRecibir(neto, opts, { margenPct, costo = 0, precioMaximo, precioDesde } = {}) {
  const usaMargen = margenPct != null && margenPct !== "" && Number.isFinite(Number(margenPct));
  const cumple = usaMargen
    ? (d) => aCentavos(d.recibes - costo) - aCentavos((d.precio * Number(margenPct)) / 100) >= -1e-6
    : (d) => aCentavos(d.recibes) - aCentavos(neto) >= -1e-6;
  return primerPrecio(cumple, opts, precioDesde ?? PRECIO_MINIMO_ML, precioMaximo ?? 200000);
}

export const CORTES_PRECIO = [99, 149, 199, 299, 499, 999];

// Detecta si al precio dado se recibe menos que un centavo antes de algún
// corte ($98.99, $148.99, … $998.99).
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
    const antes = Number((corte - 0.01).toFixed(2));
    if (antes < PRECIO_MINIMO_ML) continue;
    let previo;
    try {
      previo = desglose(antes, opts);
    } catch {
      continue;
    }
    if (previo.recibes <= actual.recibes) continue;
    let recuperaEn = null;
    try {
      recuperaEn = primerPrecio((d) => d.recibes >= previo.recibes, opts, corte, corte * 3)?.precio ?? null;
    } catch {
      recuperaEn = null;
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
