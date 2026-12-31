// Pruebas del motor de costos ML contra cobros reales de la cuenta
// (columna "Recibes" de Publicaciones, 21 y 22 de diciembre de 2026).
// Uso: npm run test:ml
import { desglose, precioParaRecibir, zonaMuerta, comision, importeComision, retenciones, costoEnvio } from "../src/mlCostos.js";

const C = "clasica", P = "premium";
const CASOS = [
  ["Limpiador 1 L", 199, "limpieza_hogar", C, 1.6, false, 110.14],
  ["Aroma 1 L", 239, "limpieza_hogar", C, 1.6, false, 140.52],
  ["Aroma 4 L", 449, "limpieza_hogar", C, 4.8, true, 253.0],
  ["Aroma 20 L", 1759, "limpieza_hogar", C, 22.5, true, 1054.43],
  ["Biotechx galón (manda volumen)", 399, "limpieza_hogar", C, 2.448, true, 227.03],
  ["Lavagarrafones galón", 399, "limpieza_hogar", C, 2.618, true, 227.03],
  ["Rompe Grasa galón", 399, "limpieza_hogar", C, 3.8, true, 220.63],
  ["Enzimático 4 L", 449, "limpieza_hogar", P, 4.6, true, 232.79],
  ["Enzimático 1 L", 239, "limpieza_hogar", P, 1.6, false, 129.77],
  ["Quita Olores 500 ml", 119, "limpieza_hogar", C, 0.9, false, 60.17],
  ["Shampoo con Cera 1 L", 199, "shampoos", C, 2.05, false, 109.11],
  ["Black Revive 500 ml", 299, "limpiador_multiusos_auto", C, 0.62, true, 176.46],
  ["Crema de Silicón 300 g", 63, "abrillantadores", C, 0.5, false, 27.19],
  ["Wiper 1 L", 81.72, "limpiaparabrisas", C, 1.4, false, 34.5],
  ["Cera Rápida 600 ml", 159.27, "ceras", C, 0.9, false, 87.75],
  ["Cera Rápida 600 ml", 165.58, "ceras", P, 0.9, false, 87.75],
  ["Agua 24 × 1 L (IVA 0%)", 468.99, "alimentos_bebidas", C, 25, true, 180.48],
  ["Vinagre de arroz (IVA 0%)", 65, "alimentos_bebidas", C, 1.448, false, 26.21],
  ["Shampoo cabello 1 L", 99, "shampoo_cabello", C, 0.9, false, 50.03],
  ["Calma Piel", 189, "cuidado_piel", C, 0.6, false, 107.44],
  ["Repelente 130 ml", 89, "repelente_insectos", C, 0.6, false, 41.07],
];

let fallas = 0;
const ok = (cond, msg) => { if (!cond) { fallas++; console.log("  FALLA:", msg); } };
const fmt = (n) => n.toFixed(2).padStart(8);

console.log("Caso                              Precio  Esperado Calculado  Dif");
for (const [nombre, precio, categoria, tipo, pesoKg, envioGratis, esperado] of CASOS) {
  const d = desglose(precio, { categoria, tipo, pesoKg, envioGratis });
  const dif = Math.abs(d.recibes - esperado);
  console.log(`${(nombre + (tipo === P ? " (Premium)" : "")).padEnd(32)} ${fmt(precio)} ${fmt(esperado)} ${fmt(d.recibes)} ${dif.toFixed(2)}${dif > 0.001 ? "  <-- FALLA" : ""}`);
  if (dif > 0.001) fallas++;
}

// Extra 1: Shampoo con Cera a $133 con 2.05 kg.
const extra = desglose(133, { categoria: "shampoos", pesoKg: 2.05 });
ok(extra.recibes === 65.55, `Shampoo con Cera $133 da ${extra.recibes}, esperado 65.55`);

// Extra 2: precioParaRecibir nunca deja menos del objetivo.
for (const categoria of ["limpieza_hogar", "abrillantadores", "shampoos", "alimentos_bebidas"]) {
  for (const pesoKg of [0.5, 1.6, 4.8, 22]) {
    for (let neto = 20; neto <= 900; neto += 7) {
      const d = precioParaRecibir(neto, { categoria, pesoKg });
      ok(d && d.recibes >= neto, `precioParaRecibir(${neto}, ${categoria}, ${pesoKg} kg) dejó ${d?.recibes}`);
    }
  }
}

// Extra 3: sin categoría da aviso, no un número.
let aviso = null;
try { desglose(199, { pesoKg: 1 }); } catch (e) { aviso = e.message; }
ok(aviso === "Falta categoría ML", `sin categoría: ${aviso}`);

// Extra 4: más de 50 kg avisa.
aviso = null;
try { desglose(999, { categoria: "limpieza_hogar", pesoKg: 51 }); } catch (e) { aviso = e.message; }
ok(/simulador/.test(aviso || ""), `51 kg: ${aviso}`);

// Extra 5: zonas muertas de la tabla (limpieza del hogar, Clásica).
const ZONAS = [
  // recuperaEn: primer centavo desde el corte que iguala lo de un centavo antes.
  [1, 148, 82.77, 149, 75.16, 160.03, 298, 187.33, 299, 167.49, 326.12],
  [2, 148, 81.06, 149, 73.16, 160.41, 298, 185.33, 299, 159.49, 334.02],
  [5, 148, 69.91, 149, 60.16, 162.85, 298, 167.33, 299, 139.09, 337.18],
];
for (const [kg, a, ra, b, rb, recB, c, rc, d, rd, recD] of ZONAS) {
  const o = { categoria: "limpieza_hogar", pesoKg: kg };
  ok(desglose(a, o).recibes === ra && desglose(b, o).recibes === rb, `zona $149 ${kg} kg`);
  ok(desglose(c, o).recibes === rc && desglose(d, o).recibes === rd, `zona $299 ${kg} kg`);
  const z1 = zonaMuerta(149, o), z2 = zonaMuerta(299, o);
  ok(z1?.recuperaEn === recB, `recupera $149 ${kg} kg: ${z1?.recuperaEn} vs ${recB}`);
  ok(z2?.recuperaEn === recD, `recupera $299 ${kg} kg: ${z2?.recuperaEn} vs ${recD}`);
}
ok(zonaMuerta(340, { categoria: "limpieza_hogar", pesoKg: 2 }) === null, "a $340 no debe haber zona muerta");


/* ============================================================
 * Regresión del 30-dic-2026 (simulador oficial y fichas de kits).
 * Solo cargos de ML: aquí no van costos internos ni cuentas.
 * Tolerancia $0.00.
 * ============================================================ */

// Extra 6: 36 simulaciones, mismo producto, 2 kg, envío a cargo del
// comprador hasta $298.99 y envío gratis obligatorio en $299.
const SIM_PRECIOS = [90, 98.99, 99, 148.99, 149, 198.99, 199, 298.99, 299];
const SIM_ENVIO = [30.01, 30.01, 34.3, 34.3, 40, 40, 41, 41, 67.6];
const SIM_RECIBES = {
  "abrillantadores clasica": [43.74, 51.11, 46.83, 87.79, 82.1, 123.07, 122.08, 204.02, 177.43],
  "abrillantadores premium": [41.04, 48.14, 43.86, 83.32, 77.63, 117.1, 116.11, 195.05, 168.46],
  "otros_cuidado_auto clasica": [40.14, 47.15, 42.87, 81.83, 73.16, 111.13, 110.14, 186.08, 159.49],
  "otros_cuidado_auto premium": [36.09, 42.7, 38.42, 75.13, 66.45, 102.18, 101.19, 172.63, 146.04],
};
const SIM_PCT = {
  "abrillantadores clasica": [9, 9],
  "abrillantadores premium": [12, 12],
  "otros_cuidado_auto clasica": [13, 15],
  "otros_cuidado_auto premium": [17.5, 19.5],
};
for (const [clave, lista] of Object.entries(SIM_RECIBES)) {
  const [categoria, tipo] = clave.split(" ");
  SIM_PRECIOS.forEach((precio, i) => {
    const pct = SIM_PCT[clave][precio < 149 ? 0 : 1];
    const d = desglose(precio, { categoria, tipo, pesoKg: 2 });
    ok(d.comisionPct === pct, `simulación ${clave} $${precio}: ${d.comisionPct}% vs ${pct}%`);
    ok(d.costoEnvio === SIM_ENVIO[i], `simulación ${clave} $${precio}: envío ${d.costoEnvio} vs ${SIM_ENVIO[i]}`);
    ok(d.recibes === lista[i], `simulación ${clave} $${precio}: Recibes ${d.recibes} vs ${lista[i]}`);
  });
}

// Extra 7: comisión con empates al par ($99 × 17.5% = $17.325 → $17.32).
ok(importeComision(99, 17.5) === 17.32, `empate $99 × 17.5%: ${importeComision(99, 17.5)}`);
ok(importeComision(199, 19.5) === 38.8, `empate $199 × 19.5%: ${importeComision(199, 19.5)}`);
ok(importeComision(299, 19.5) === 58.3, `empate $299 × 19.5%: ${importeComision(299, 19.5)}`);
ok(importeComision(90, 9) === 8.1, `$90 × 9%: ${importeComision(90, 9)}`);

// Extra 8: envío con reputación amarilla, un solo redondeo.
ok(costoEnvio(2, 90, false, "amarilla") === 36.02, `amarilla 2 kg <$99: ${costoEnvio(2, 90, false, "amarilla")}`);
ok(costoEnvio(2, 140, false, "amarilla") === 41.16, `amarilla 2 kg $99–148.99: ${costoEnvio(2, 140, false, "amarilla")}`);
ok(costoEnvio(1, 140, false, "amarilla") === 39.1, `amarilla 1 kg $99–148.99: ${costoEnvio(1, 140, false, "amarilla")}`);
ok(costoEnvio(2, 190, false, "amarilla") === 48, `amarilla 2 kg $149–198.99: ${costoEnvio(2, 190, false, "amarilla")}`);
ok(costoEnvio(3, 229.13, false, "amarilla") === 57.6, `amarilla 3 kg $199–298.99: ${costoEnvio(3, 229.13, false, "amarilla")}`);

// Extra 9: fichas de kits en Cuidado Automotriz › Otros, Clásica, envío a
// cargo del comprador (panel del 30-dic-2026): [precio, envío, Recibes].
const FICHAS_OTROS = [
  [118.92, 34.3, 58.4], [98, 30.01, 46.38], [107.15, 34.3, 49.22], [145.4, 34.3, 79.04],
  [141.42, 32.59, 77.65], [135.63, 29.16, 76.57], [213.05, 41, 120.81], [210.02, 39, 120.51],
  [176.66, 40, 94.17], [229.13, 57.6, 116.42], [294.94, 41, 183], [256.42, 57.6, 137.15],
];
for (const [precio, envio, recibes] of FICHAS_OTROS) {
  const d = desglose(precio, { categoria: "otros_cuidado_auto", pesoKg: 2 });
  const r = Math.round((precio - d.cargoPorVenta - envio - d.impuestos) * 100) / 100;
  ok(r === recibes, `ficha Otros $${precio} con envío ${envio}: ${r} vs ${recibes}`);
}

// Extra 10: Premium debajo de $149 en Otros es 17.5%, no 19.5%.
ok(comision("otros_cuidado_auto", "premium", 148.99) === 17.5, "Otros Premium <$149");
ok(comision("otros_cuidado_auto", "premium", 149) === 19.5, "Otros Premium desde $149");

// Extra 11: valores ausentes no son cero. Sin tasa desde $149 da error.
aviso = null;
try { desglose(199, { categoria: "repelente_insectos", pesoKg: 0.6 }); } catch (e) { aviso = e.message; }
ok(/Sin comisión/.test(aviso || ""), `repelente desde $149: ${aviso}`);
aviso = null;
try { desglose(199, { categoria: "limpiador_solar", tipo: "premium", pesoKg: 1 }); } catch (e) { aviso = e.message; }
ok(/Sin comisión/.test(aviso || ""), `paneles Premium: ${aviso}`);

// Extra 12: precios con más de dos decimales se rechazan.
aviso = null;
try { desglose(93.475, { categoria: "abrillantadores", pesoKg: 2 }); } catch (e) { aviso = e.message; }
ok(/dos decimales/.test(aviso || ""), `$93.475: ${aviso}`);

// Extra 13: búsqueda al centavo. Para un neto fijo y para un margen, el
// resultado es el primer centavo que cumple: el centavo anterior no.
const cumpleMargen = (d, costo, pct) =>
  Math.round((d.recibes - costo) * 1e6) >= Math.round(d.precio * pct * 1e4);
const casosMargen = [
  [{ categoria: "abrillantadores", pesoKg: 2 }, 30],
  [{ categoria: "abrillantadores", pesoKg: 2, reputacion: "amarilla" }, 30],
  [{ categoria: "otros_cuidado_auto", pesoKg: 2 }, 60],
  [{ categoria: "otros_cuidado_auto", pesoKg: 2 }, 95],
  [{ categoria: "limpieza_hogar", pesoKg: 1.6 }, 70],
];
for (const [opts, costo] of casosMargen) {
  const d = precioParaRecibir(null, opts, { margenPct: 10, costo });
  ok(d && cumpleMargen(d, costo, 10), `margen 10% costo ${costo}: ${d?.precio}`);
  const antes = d && desglose(Math.round(d.precio * 100 - 1) / 100, opts);
  ok(antes && !cumpleMargen(antes, costo, 10), `margen 10% costo ${costo}: el centavo anterior a ${d?.precio} también cumple`);
}
for (const neto of [43.75, 51.12, 87.8, 120.5]) {
  const o = { categoria: "abrillantadores", pesoKg: 2 };
  const d = precioParaRecibir(neto, o);
  ok(d && d.recibes >= neto, `neto ${neto}: ${d?.recibes}`);
  const antes = d && desglose(Math.round(d.precio * 100 - 1) / 100, o);
  ok(antes && antes.recibes < neto, `neto ${neto}: el centavo anterior a ${d?.precio} también alcanza`);
}
// En $98.99 se recibe más que en $99: un neto de $51.11 se logra en $98.99.
ok(precioParaRecibir(51.11, { categoria: "abrillantadores", pesoKg: 2 })?.precio === 98.99, "neto 51.11 en $98.99");

// Extra 14: con tope de precio, si no hay solución regresa null.
ok(precioParaRecibir(null, { categoria: "otros_cuidado_auto", pesoKg: 2 }, { margenPct: 10, costo: 170, precioMaximo: 297.99 }) === null, "tope $297.99 sin solución");
ok(precioParaRecibir(null, { categoria: "otros_cuidado_auto", pesoKg: 2 }, { margenPct: 10, costo: 60, precioMaximo: 297.99 })?.precio <= 297.99, "tope $297.99 con solución");

// Extra 15: zona muerta contra el centavo anterior al corte.
const zm = zonaMuerta(299, { categoria: "abrillantadores", pesoKg: 2 });
ok(zm?.precioMejor === 298.99 && zm?.recibesMejor === 204.02, `zona $299: ${zm?.precioMejor} ${zm?.recibesMejor}`);

// Extra 16: retenciones de un precio con centavos (ISR e IVA por separado).
const ret = retenciones(213.05);
ok(ret.isr === 4.59 && ret.iva === 14.69 && ret.total === 19.28, `retenciones $213.05: ${JSON.stringify(ret)}`);

console.log(fallas ? `\n${fallas} FALLAS` : "\nTodas las pruebas pasan.");
process.exit(fallas ? 1 : 0);
