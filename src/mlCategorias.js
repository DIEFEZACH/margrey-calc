// src/mlCategorias.js
// Categoría ML sugerida por producto, para lo que no está en ML_PRODUCTOS
// (Margrey). ML cobra según la subcategoría donde se publica, no según la
// marca, así que en la pantalla siempre se puede cambiar.
//
// Marcas sin categoría confirmada (no se adivina, la calculadora avisa):
// RetoKcar, Verde Santo, Cuatro Abuelas, Monares, Fratelo, Sorella,
// OZ Automotriz, Pureza Divina, Magno Clean y Accesorios. También los
// productos de alberca de Magníficos, las melazas de Zach Food y algunos
// Zach Automotriz sin equivalente claro.

const norm = (s = "") =>
  String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

export function categoriaMLSugerida(producto = {}) {
  const marca = norm(producto.brand || "Margrey");
  const nombre = norm(producto.product);

  if (marca === "ZACH CHEMICAL") {
    if (nombre.includes("SOLVEX")) return "limpiador_multiusos_auto";
    if (nombre.includes("PANELES SOLARES")) return "limpiador_solar";
    if (nombre.includes("REPELENTE")) return "repelente_insectos";
    if (nombre.includes("CALMAPIEL") || nombre.includes("CALMA PIEL")) return "cuidado_piel";
    return "limpieza_hogar";
  }

  if (marca === "MAGNIFICOS DE LA LIMPIEZA" || marca === "DTUP") {
    if (/ALBERCA|TRICLORO/.test(nombre)) return null;
    return "limpieza_hogar";
  }

  if (marca === "ZACH AUTOMOTRIZ") {
    // El tarro solo está en Abrillantadores en sus 6 fichas activas
    // (30-dic-2026). Un kit o un paquete de tarros no hereda la
    // categoría: ver categoriaMLSoloPieza.
    if (nombre.includes("PASTA QUITAGOTAS")) return "abrillantadores";
    if (nombre.includes("BLACK REVIVE")) return "limpiador_multiusos_auto";
    if (nombre.includes("SHAMPOO")) return "shampoos";
    if (nombre.includes("CERA")) return "ceras";
    if (nombre.includes("PULIMENTO")) return "rayones";
    if (nombre.includes("HIDRATADOR DE PIEL")) return "limpiadores";
    if (nombre.includes("PARABRISAS")) return "limpiaparabrisas";
    if (nombre.includes("RINES")) return "desengrasantes";
    if (/SILICON|GEL AZUL|GEL NEGRO|BRILLO LLANTAS|GLICEROL/.test(nombre)) return "abrillantadores";
    return null; // anticongelante, gel desmanchador, brilla motores
  }

  if (marca === "ZACH BEAUTY") return "shampoo_cabello";
  if (marca === "AQUA ZACH") return "alimentos_bebidas";
  if (marca === "ZACH FOOD") return nombre.includes("VINAGRE") ? "alimentos_bebidas" : null;

  return null;
}

// true si la categoría sugerida solo vale para la pieza sola: en un kit,
// una caja o varias piezas en una publicación hay que elegirla a mano.
export function categoriaMLSoloPieza(producto = {}) {
  const marca = norm(producto.brand || "");
  const nombre = norm(producto.product);
  return marca === "ZACH AUTOMOTRIZ" && nombre.includes("PASTA QUITAGOTAS");
}
