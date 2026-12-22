// Pruebas del motor de costos ML contra cobros reales de la cuenta
// (columna "Recibes" de Publicaciones, 21 y 22 de diciembre de 2026).
// Uso: npm run test:ml
import { desglose, precioParaRecibir, zonaMuerta } from "../src/mlCostos.js";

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
  console.log(`${(nombre + (tipo === P ? " (Premium)" : "")).padEnd(32)} ${fmt(precio)} ${fmt(esperado)} ${fmt(d.recibes)} ${dif.toFixed(2)}${dif > 0.02 ? "  <-- FALLA" : ""}`);
  if (dif > 0.02) fallas++;
}

// Extra 1: Shampoo con Cera a $133 con 2.05 kg.
const extra = desglose(133, { categoria: "shampoos", pesoKg: 2.05 });
ok(Math.abs(extra.recibes - 65.55) <= 0.02, `Shampoo con Cera $133 da ${extra.recibes}, esperado 65.55`);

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
  [1, 148, 82.77, 149, 75.16, 160, 298, 187.33, 299, 167.49, 326],
  [2, 148, 81.06, 149, 73.16, 160, 298, 185.33, 299, 159.49, 334],
  [5, 148, 69.91, 149, 60.16, 162, 298, 167.33, 299, 139.09, 337],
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

console.log(fallas ? `\n${fallas} FALLAS` : "\nTodas las pruebas pasan.");
process.exit(fallas ? 1 : 0);
