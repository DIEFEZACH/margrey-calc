// src/PedidoMargrey.jsx
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  generarImagenKitCanvas,
  getKitProductImage,
  MAX_KIT_ACCESSORIES,
  MAX_KIT_PRODUCTS,
} from "./kitImagen";
import {
  CATEGORIAS_ML,
  PESO_MAXIMO_ML,
  PRECIO_MINIMO_ML,
  REPUTACIONES_ML,
  TARIFAS_ML_VIGENTES,
  UMBRAL_ENVIO_GRATIS,
  comision,
  comisionPorValidar,
  textoTasas,
  desglose,
  pesoFacturable,
  precioParaRecibir,
  rangoEnvio,
  zonaMuerta,
} from "./mlCostos";
import { categoriaMLSugerida, categoriaMLSoloPieza } from "./mlCategorias";
import { imagenesZach } from "./zachImagenes";
import VistaDetalles from "./VistaDetalles";
import { idDetalleProducto } from "./detallesProductos";

/* Abre la ficha de un producto en la pestaña Detalles. */
const VerFichaContext = createContext(() => {});

/* Abre las fotos de un producto (portada y secundaria) en grande. */
const GaleriaContext = createContext(() => {});

/* Portada y, si la hay, imagen secundaria (`imagenSecundaria`). */
function fotosDeProducto(p = {}) {
  return [
    p.image && { src: p.image, etiqueta: "Portada" },
    p.imagenSecundaria && { src: p.imagenSecundaria, etiqueta: "Secundaria" },
    ...(p.fotosExtra || []),
    p.caja?.image && { src: p.caja.image, etiqueta: `Caja ${p.caja.piezas} pzs` },
  ].filter(Boolean);
}

/*
 * Productos de precio por pieza que también se venden en caja
 * (campo `caja`: piezas, foto y PNG del kit). Regresa el producto
 * como caja: precios × piezas en cada nivel, su foto y su descripción.
 */
function presentacionCaja(p = {}) {
  const c = p.caja;
  if (!c) return p;
  const n = Number(c.piezas || 1);
  const por = (v) => (v == null ? v : Number((Number(v) * n).toFixed(2)));
  return {
    ...p,
    price: por(p.price),
    unitPrice: por(p.unitPrice),
    distribuidor: por(p.distribuidor),
    mayoreo: por(p.mayoreo),
    mostrador: por(p.mostrador),
    digital: por(p.digital),
    description: `CAJA ${n} PIEZAS · ${p.description || ""}`,
    image: c.image || p.image,
    kitImage: c.kitImage || p.kitImage,
    kitVolumenMl: c.kitVolumenMl || p.kitVolumenMl,
    imagenSecundaria: undefined,
    fotosExtra: undefined,
    caja: undefined,
  };
}

/* Con Caja elegida, el producto se muestra con la foto de la caja. */
function productoSegunModo(p, mode) {
  return mode === "pack" && p?.caja ? { ...p, image: p.caja.image || p.image } : p;
}

/*
 * Botón sobre la miniatura para ver la foto en grande (Diego,
 * 2026-12-29: en todos los productos). Con más de una foto muestra
 * cuántas son. Es un botón, así que tocarlo no marca la tarjeta.
 */
function BotonMasFotos({ p }) {
  const abrirGaleria = useContext(GaleriaContext);
  const fotos = fotosDeProducto(p);
  if (fotos.length < 1) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        abrirGaleria(p);
      }}
      title={fotos.length > 1 ? "Ver fotos" : "Ver foto en grande"}
      aria-label={
        fotos.length > 1
          ? `Ver las ${fotos.length} fotos de ${p.product}`
          : `Ver en grande la foto de ${p.product}`
      }
      className="absolute bottom-0.5 right-0.5 min-w-6 h-6 px-1 rounded-full bg-black/70 text-white text-[10px] font-semibold flex items-center justify-center gap-0.5 hover:bg-black"
    >
      <i className="fas fa-images" aria-hidden="true" />
      {fotos.length > 1 && fotos.length}
    </button>
  );
}

/* Visor de fotos en la página (sin ventanas nativas). Esc o fondo cierran. */
function ModalGaleria({ producto, onCerrar }) {
  const fotos = fotosDeProducto(producto || {});
  const [indice, setIndice] = useState(0);

  useEffect(() => {
    setIndice(0);
  }, [producto]);

  useEffect(() => {
    if (!producto) return undefined;
    function tecla(e) {
      if (e.key === "Escape") onCerrar();
      if (e.key === "ArrowRight") setIndice((i) => Math.min(i + 1, fotos.length - 1));
      if (e.key === "ArrowLeft") setIndice((i) => Math.max(i - 1, 0));
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [producto, fotos.length, onCerrar]);

  if (!producto || fotos.length === 0) return null;
  const foto = fotos[Math.min(indice, fotos.length - 1)];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Fotos de ${producto.product}`}
      className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-4"
      onClick={onCerrar}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl bg-white p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="absolute top-2 right-2 w-9 h-9 rounded-full bg-gray-100 text-gray-700 text-xl leading-none hover:bg-gray-200"
        >
          ×
        </button>
        <p className="pr-10 text-sm font-semibold text-gray-900 leading-tight">
          {producto.product}
        </p>
        <p className="text-xs text-gray-500 mb-3">{foto.etiqueta}</p>
        <img
          src={foto.src}
          alt={`${producto.product} · ${foto.etiqueta}`}
          className="w-full aspect-square object-contain bg-white rounded-xl"
        />
        {fotos.length > 1 && (
        <div className="mt-3 flex justify-center gap-2">
          {fotos.map((f, i) => (
            <button
              key={f.src}
              type="button"
              onClick={() => setIndice(i)}
              aria-label={f.etiqueta}
              aria-pressed={i === indice}
              className={`w-16 h-16 rounded-lg border-2 overflow-hidden bg-white ${
                i === indice ? "border-[#FF1419]" : "border-gray-200"
              }`}
            >
              <img src={f.src} alt="" className="w-full h-full object-contain" />
            </button>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}

/** =======================
 *  Base de productos
 *  ======================= */
const productCatalog = [
  { product: "AUTO BRILLO A", category: "AUTO BRILLO A", name: "auto brillo a" },
  { product: "AUTO BRILLO A", code: "7501716100013", sku: "0101-01-211", description: "PAQUETE 12 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 816.00, unitPrice: 68.00, link: "https://www.comercializadoradtup.com/products/autobrillo-a-margrey-500ml-abrillantador-tableros-llantas?variant=45042030673964", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0101-01-211-2026.jpg"},
  { product: "AUTO BRILLO A", code: "7501716100020", sku: "0101-01-213", description: "PAQUETE 12 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 1200.00, unitPrice: 100.00, link: "https://www.comercializadoradtup.com/products/autobrillo-a-margrey-1-l-tablero-llantas?variant=45041173561388", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0101-01-213-2026.jpg"},
  { product: "AUTO BRILLO A", code: "7501716100037", sku: "0101-01-301", description: "PORRON 5 LT", price: 456.50, unitPrice: 91.30, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291917/897a9f0c12d24e450295419043098a7234b08e3bd8735aeed3e16f39fd22917c_ktmyfe.png" },
  { product: "AUTO BRILLO A", code: "7501716100044", sku: "0101-01-303", description: "PORRON 25 LT", price: 2149.00, unitPrice: 85.96, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "AUTO BRILLO A", code: "7501716100068", sku: "0101-01-307", description: "TAMBOR 208 LT", price: 15683.50, unitPrice: 75.40, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291911/9c5fb46b5743e810b326d588833f16c3984ae579f78009ca90032acdd62de431_tovtvj.png" },
  { product: "AUTO BRILLO S", category: "AUTO BRILLO S", name: "auto brillo s" },
  { product: "AUTO BRILLO S", code: "7501716107838", sku: "0102-01-211", description: "CAJA 12 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 828.00, unitPrice: 69.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0102-01-211-2026.jpg", link: "https://www.comercializadoradtup.com/products/autobrillo-s-margrey-500ml-abrillantador-hules-plasticos?variant=45042041258028" },
  { product: "AUTO BRILLO S", code: "7501716100082", sku: "0102-01-213", description: "CAJA 12 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 1428.00, unitPrice: 119.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0102-01-213-2026.jpg", link: "https://www.comercializadoradtup.com/products/autobrillo-s-original-margrey-1-l?variant=45041195024428" },
  { product: "AUTO BRILLO S", code: "7501716100099", sku: "0102-01-301", description: "PORRON 5 LT", price: 563.50, unitPrice: 112.70, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291917/897a9f0c12d24e450295419043098a7234b08e3bd8735aeed3e16f39fd22917c_ktmyfe.png" },
  { product: "AUTO BRILLO S", code: "7501716100105", sku: "0102-01-303", description: "PORRON 25 LT", price: 2606.00, unitPrice: 104.24, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "AUTO BRILLO S", code: "7501716108507", sku: "0102-01-240", description: "CAJA 12 AEROSOL 495 ML", unitDescription: "PIEZA INDIVIDUAL 495 ML", price: 858.00, unitPrice: 71.50, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0102-01-240-2026.jpg", link:"https://www.comercializadoradtup.com/products/autobrillo-s-aerosol-margrey-495-ml?variant=45041236869164" },
  { product: "SILICREM", category: "SILICREM", name: "silicrem" },
  { product: "SILICREM C/E", code: "7501716107647", sku: "0105-01-221", description: "CAJA 24 PIEZAS 300 ML", unitDescription: "PIEZA INDIVIDUAL 300 ML", price: 1188.00, unitPrice: 49.50, link: "https://www.comercializadoradtup.com/products/silicrem-margrey-300g-con-2-esponjas?_pos=2&_psq=SILICREM&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0105-01-221-2026-foto.jpg"},
  { product: "SILICREM C/E", code: "7501716100143", sku: "0105-01-206", description: "CAJA 6 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 753.00, unitPrice: 125.50, link:"https://www.comercializadoradtup.com/products/silicrem-margrey-1kg-crema-silicones-llantas-vinil?variant=45203056197676", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0105-01-206-2026.jpg"},
  { product: "SILICREM", code: "7501716100167", sku: "0105-01-402", description: "CUBETA 19 LT", price: 1732.50, unitPrice: 91.18, image:"https://res.cloudinary.com/diefezach/image/upload/v1726875085/IMG_0777_lopebl.jpg" },
  { product: "LEATHER CLEAN", category: "LEATHER CLEAN", name: "leather clean" },
  { product: "LEATHER CLEAN", code: "7501716103854", sku: "0107-01-235", description: "PAQUETE 12 PIEZAS 250 ML", unitDescription: "PIEZA INDIVIDUAL 250 ML", price: 714.00, unitPrice: 59.50,  link: "https://www.comercializadoradtup.com/products/leather-clean-margrey-250-ml?_pos=1&_psq=leath&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0107-01-235-2026.jpg"},
  { product: "LEATHER CLEAN", code: "7501716102536", sku: "0107-01-401", description: "CUBETA 4 LT", price: 822.50, unitPrice: 205.63, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293528/.com.apple.Foundation.NSItemProvider.zsvAmv_yhajtd.jpg" },
  { product: "OIL RESTORER", category: "OIL RESTORER", name: "oil restore" },
  { product: "OIL RESTORER", code: "7501716106138", sku: "0116-22-278", description: "CAJA 12 PIEZAS 55 ML", unitDescription: "PIEZA INDIVIDUAL 55 ML", price: 672.00, unitPrice: 56.00, link: "https://www.comercializadoradtup.com/products/black-oil-restorer-margrey-50-ml?_pos=1&_psq=oil&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0116-22-278-2026.jpg"},
  { product: "BLACK NEW", category: "BLACK NEW", name: "black new" },
  { product: "BLACK NEW", code: "-", sku: "BLACK-NEW-500", description: "PIEZA INDIVIDUAL 500 ML RECUBRIMIENTO NEGRO BASE AGUA", unitDescription: "PIEZA INDIVIDUAL 500 ML RECUBRIMIENTO NEGRO BASE AGUA", unitPrice: 75.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/v1795118128/margrey/black-new-500ml.png"},
  { product: "AUTOBRILLO ATOMIZABLE", category: "AUTOBRILLO ATOMIZABLE", name: "autobrillo atomizable" },
  { product: "AUTOBRILLO ATOMIZABLE", code: "7501716107739", sku: "0120-01-231", description: "CAJA 6 PIEZAS 600 ML CON ATOMIZADOR", unitDescription: "PIEZA INDIVIDUAL 600 ML", price: 276.00, unitPrice: 46.00, link:"https://www.comercializadoradtup.com/products/autobrillo-margrey-600-ml-llantas-plasticos?_pos=4&_psq=autobrillo&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0120-01-231-2026.jpg"},
  { product: "ABRILLANTADOR QM", category: "ABRILLANTADOR QM", name: "abrillantador qm"},
  { product: "ABRILLANTADOR QM", code: "7501716100341", sku: "0401-01-211", description: "PAQUETE 12 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 1098.00, unitPrice: 91.50, link: "https://www.comercializadoradtup.com/products/abrillantador-qm-margrey-500-ml?_pos=1&_psq=qm&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0401-01-211-2026.jpg"},
  { product: "ABRILLANTADOR QM", code: "7501716100358", sku: "0401-01-301", description: "PORRON 5 LT", price: 682.00, unitPrice: 136.40, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291917/897a9f0c12d24e450295419043098a7234b08e3bd8735aeed3e16f39fd22917c_ktmyfe.png" },
  { product: "FINO TOUCH", category: "FINO TOUCH", name: "fino touch" },
  { product: "FINO TOUCH", code: "7501716100402", sku: "0402-01-211", description: "PAQUETE 12 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 990.00, unitPrice: 82.50, link: "https://www.comercializadoradtup.com/products/fino-touch-carnauba-margrey-500-ml?variant=45041413226540", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0402-01-211-2026.jpg"},
  { product: "PRE-LAVADOR", category: "PRE-LAVADOR", name: "prelavador" },
  { product: "PRELAVADOR ALCALINO", code: "-", sku: "0412-01-201", description: "PAQUETE 12 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 1176.00, unitPrice: 98.00, link: "https://www.comercializadoradtup.com/products/pre-lavado-shampoo-alcalino-margrey-1-l-descontaminante-auto-elimina-grasa-e-insectos?_pos=1&_psq=pre&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0412-01-201-2026.jpg"},
  { product: "PULIMENTO AZUL", category: "PULIMENTO AZUL", name: "pulimento azul" },
  { product: "PULIMENTO AZUL", code: "7501716100280", sku: "0403-01-211", description: "PAQUETE 12 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 1038.00, unitPrice: 86.50, link:"https://www.comercializadoradtup.com/products/pulimento-azul-margrey-500-ml?_pos=2&_psq=AZUL&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0403-01-211-2026.jpg"},
  { product: "PULIMENTO AZUL", code: "7501716100334", sku: "0403-01-402", description: "CUBETA 19 LT", price: 2344.50, unitPrice: 123.39, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293528/.com.apple.Foundation.NSItemProvider.zsvAmv_yhajtd.jpg" },
  { product: "PULIMENTO BLANCO", category: "PULIMENTO BLANCO", name: "pulimento blanco" },
  { product: "PULIMENTO BLANCO", code: "7501716106671", sku: "0404-01-211", description: "PAQUETE 12 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 1038.00, unitPrice: 86.50, link:"https://www.comercializadoradtup.com/products/pulimento-blanco-margrey-500-ml?_pos=2&_psq=blanco&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0404-01-211-2026.jpg"},
  { product: "PULIMENTO BLANCO", code: "7501716100242", sku: "0404-01-402", description: "CUBETA 19 LT", price: 2344.50, unitPrice: 123.39, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293528/.com.apple.Foundation.NSItemProvider.zsvAmv_yhajtd.jpg" },
  { product: "PULIMENTO ROSA", category: "PULIMENTO ROSA", name: "pulimento rosa" },
  { product: "PULIMENTO ROSA", code: "7501716100259", sku: "0406-01-211", description: "PAQUETE 12 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 1038.00, unitPrice: 86.50, link: "https://www.comercializadoradtup.com/products/pulimento-rosa-margrey-500-ml?_pos=2&_psq=rosa&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0406-01-211-2026.jpg"},
  { product: "PULIMENTO ROSA", code: "7501716100273", sku: "0406-01-402", description: "CUBETA 19 LT", price: 2344.50, unitPrice: 123.39, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293528/.com.apple.Foundation.NSItemProvider.zsvAmv_yhajtd.jpg" },
  { product: "CERA EXPRESS", category: "CERA EXPRESS", name: "cera express" },
  { product: "CERA EXPRESS", code: "7501716100488", sku: "0416-01-231", description: "CAJA 6 PIEZAS 600 ML CON ATOMIZADOR", unitDescription: "PIEZA INDIVIDUAL 600 ML", price: 351.00, unitPrice: 58.50, link: "https://www.comercializadoradtup.com/products/cera-rapida-margrey-600-ml-spray?_pos=2&_psq=rapida&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0416-01-231-2026.jpg"},
  { product: "CERA EXPRESS", code: "7501716102673", sku: "0416-01-303", description: "PORRON 25 LT", price: 1494.50, unitPrice: 59.78, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "PULIMENTO SUPER CORTE", category: "PULIMENTO SUPER CORTE", name: "pulimento super corte" },
  { product: "PULIMENTO SUPER CORTE", code: "7501716102277", sku: "0418-01-235", description: "PAQUETE 12 PIEZAS 250 ML", unitDescription: "PIEZA INDIVIDUAL 250 ML", price: 1062.00, unitPrice: 88.50, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0418-01-235-2026.jpg"},
  { product: "PULIMENTO SUPER CORTE", code: "7501716103045", sku: "0418-01-201", description: "CAJA 4 PIEZAS DE 3.8 LT", price: 3232.00, unitPrice: 808.00, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291917/897a9f0c12d24e450295419043098a7234b08e3bd8735aeed3e16f39fd22917c_ktmyfe.png" },
  { product: "PULIMENTO RESTAURADOR DE FAROS", category: "PULIMENTO RESTAURADOR DE FAROS", name: "pulimento restaurador de faros" },
  { product: "PULIMENTO RESTAURADOR DE FAROS", code: "7501716105582", sku: "0422-01-253", description: "PAQUETE 6 PIEZAS 130 ML", unitDescription: "PIEZA INDIVIDUAL 130 ML", price: 372.00, unitPrice: 31.00, link: "https://www.comercializadoradtup.com/products/restaurador-de-faros-margrey-130-ml?_pos=2&_psq=faros&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0422-01-253-2026.jpg"},
  { product: "PULIMENTO RESTAURADOR DE FAROS", code: "7501716104813", sku: "0422-01-235", description: "PAQUETE 12 PIEZAS 250 ML", unitDescription: "PIEZA INDIVIDUAL 250 ML", price: 630.00, unitPrice: 52.50, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0422-01-235-2026.jpg", link:"https://www.comercializadoradtup.com/products/restaurador-de-faros-margrey-250-ml?_pos=1&_psq=faros&_ss=e&_v=1.0"},
  { product: "PLASTI-MAGIC", category: "PLASTI-MAGIC", name: "plasti-magic" },
  { product: "PLASTI-MAGIC", code: "7501716108378", sku: "0423-01-247", description: "CAJA 12 PIEZAS 100 GR", unitDescription: "PIEZA INDIVIDUAL 100 GR", price: 696.00, unitPrice: 58.00, link:"https://www.comercializadoradtup.com/products/plasti-magic-margrey-100g-lubricante-60ml?_pos=1&_psq=plasti&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0423-01-247-2026.jpg"},
  { product: "PLASTI-MAGIC", code: "7502275980207", sku: "0423-01-238", description: "CAJA 12 PIEZAS 200 GR", unitDescription: "PIEZA INDIVIDUAL 200 GR", price: 1248.00, unitPrice: 104.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0423-01-238-2026.jpg", tag: "promotion", link:"https://www.comercializadoradtup.com/products/plasti-magic-margrey-200g-lubricante-60ml?_pos=7&_psq=plas&_ss=e&_v=1.0" },
  { product: "3 EN 1 TOP POLISH", category: "3 EN 1 TOP POLISH", name: "3 en 1 top polish" },
  { product: "3 EN 1 TOP POLISH", code: "7501716105957", sku: "0429-01-211", description: "PAQUETE 12 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 1038.00, unitPrice: 86.50, link: "https://www.comercializadoradtup.com/products/pulimento-3-en-1-top-polish-margrey-500-ml?_pos=1&_psq=3+en+1&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0429-01-211-2026.jpg"},
  { product: "ALUMBRA", category: "ALUMBRA", name: "alumbra" },
  { product: "ALUMBRA", code: "7501716100983", sku: "0501-01-213", description: "PAQUETE 12 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 768.00, unitPrice: 64.00, link:"https://www.comercializadoradtup.com/products/alumbra-margrey-1l-limpiador-aluminio-acero?_pos=1&_psq=alumbra&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0501-01-213-2026.jpg"},
  { product: "ALUMBRA", code: "7501716100990", sku: "0501-01-301", description: "PORRON 5 LT", price: 275.50, unitPrice: 55.10, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291917/897a9f0c12d24e450295419043098a7234b08e3bd8735aeed3e16f39fd22917c_ktmyfe.png" },
  { product: "ALUMBRA", code: "7501716101003", sku: "0501-01-303", description: "PORRON 25 LT", price: 1208.00, unitPrice: 48.32, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "DESGRAMOT", category: "DESGRAMOT", name: "desgramot" },
  { product: "DESGRAMOT", code: "7501716101096", sku: "0502-01-213", description: "PAQUETE 12 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 1350.00, unitPrice: 112.50, link:"https://www.comercializadoradtup.com/products/desgramot-margrey-1l-desengrasante-motor?_pos=1&_psq=desgramot&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0502-01-213-2026.jpg"},
  { product: "DESGRAMOT", code: "7501716110119", sku: "0502-01-303", description: "PORRON 25 LT", price: 2150.50, unitPrice: 86.02, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "FINGRAS", category: "FINGRAS", name: "fingras" },
  { product: "FINGRAS", code: "7501716101041", sku: "0504-01-213", description: "PAQUETE 12 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 678.00, unitPrice: 56.50, link:"https://www.comercializadoradtup.com/products/fin-gras-margrey-1l-desengrasante-alcalino?_pos=2&_psq=fin+gra&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0504-01-213-2026.jpg"},
  { product: "FINGRAS", code: "7501716101058", sku: "0504-01-301", description: "PORRON 5 LT", price: 253.00, unitPrice: 50.60, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291917/897a9f0c12d24e450295419043098a7234b08e3bd8735aeed3e16f39fd22917c_ktmyfe.png" },
  { product: "FINGRAS", code: "7501716101065", sku: "0504-01-303", description: "PORRON 25 LT", price: 912.50, unitPrice: 36.50, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "FINGRAS", code: "7501716101089", sku: "0504-01-307", description: "TAMBOR 208 LT", price: 6758.50, unitPrice: 32.49, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291911/9c5fb46b5743e810b326d588833f16c3984ae579f78009ca90032acdd62de431_tovtvj.png" },
  { product: "QUITA GOMA", category: "QUITA GOMA", name: "quita goma" },
  { product: "QUITA GOMA", code: "7501716108811", sku: "0506-01-254", description: "CAJA 12 PIEZAS 130 ML", unitDescription: "PIEZA INDIVIDUAL 130 ML", price: 348.00, unitPrice: 29.00, link:"", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0506-01-254-2026.jpg"},
  { product: "QUITA GOMA", code: "7501716108903", sku: "0506-01-201", description: "CAJA 4 PIEZAS 3.8 LT", unitDescription: "PIEZA INDIVIDUAL 3.8 LT", price: 2038.00, unitPrice: 509.50, link:"", image:"https://res.cloudinary.com/diefezach/image/upload/v1759291917/897a9f0c12d24e450295419043098a7234b08e3bd8735aeed3e16f39fd22917c_ktmyfe.png"},
  { product: "AFLOJA FÁCIL", category: "AFLOJA FÁCIL", name: "afloja fácil" },
  { product: "AFLOJA FACIL", code: "7501716108866", sku: "0506-01-242", description: "CAJA 12 PIEZAS 296 ML", unitDescription: "PIEZA INDIVIDUAL 296 ML", price: 564.00, unitPrice: 47.00, link:"https://www.comercializadoradtup.com/products/afloja-facil-margrey-296-ml?_pos=1&_psq=afloja&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0506-01-242-2026.jpg"},
  { product: "LIMPIADOR DE RINES Y MOTORES", category: "LIMPIADOR DE RINES Y MOTORES", name: "limpiador de rines y motores" },
  { product: "LIMPIADOR DE RINES Y MOTORES", code: "7501716107722", sku: "0532-01-231", description: "CAJA 6 PIEZAS 600 ML CON ATOMIZADOR", unitDescription: "PIEZA INDIVIDUAL 600 ML", price: 276.00, unitPrice: 46.00, link:"https://www.comercializadoradtup.com/products/limpiador-rines-motores-llantas-margrey-600-ml?_pos=7&_psq=limpi&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0532-01-231-2026.jpg"},
  { product: "FRAGANCIA VAINILLA", category: "FRAGANCIA VAINILLA", name: "fragancia vainilla" },
  { product: "FRAGANCIA VAINILLA", code: "7501716101614", sku: "0706-01-213", description: "PAQUETE 12 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 1140.00, unitPrice: 95.00, link:"https://www.comercializadoradtup.com/products/fragancia-concentrada-vainilla-margrey-1l?_pos=1&_psq=vaini&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0706-01-213-2026.jpg"},
  { product: "MANO CLEAN", category: "MANO CLEAN", name: "mano clean" },
  { product: "MANO CLEAN", code: "7501716101495", sku: "0901-01-206", description: "PAQUETE 6 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 465.00, unitPrice: 77.50, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0901-01-206-2026.jpg" },
  { product: "MANO CLEAN", code: "7501716100518", sku: "0901-01-402", description: "CUBETA 19 LT", price: 1179.00, unitPrice: 62.05, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293528/.com.apple.Foundation.NSItemProvider.zsvAmv_yhajtd.jpg" },
  { product: "QUITA GOTAS", category: "QUITA GOTAS", name: "quita gotas" },
  { product: "QUITA GOTAS", code: "7501716105186", sku: "0901-01-250", description: "PAQUETE 24 PIEZAS 130 ML", unitDescription: "PIEZA INDIVIDUAL 130 ML", price: 612.00, unitPrice: 25.50, link:"https://www.comercializadoradtup.com/products/quita-gotas-margrey-130-ml?_pos=4&_psq=quita&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0901-01-250-2026.jpg"},
  { product: "QUITA GOTAS", code: "7501716100914", sku: "0901-01-211", description: "PAQUETE 20 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 1720.00, unitPrice: 86.00, link:"https://www.comercializadoradtup.com/products/quita-gotas-margrey-500-ml?_pos=3&_psq=quita+g&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0901-01-211-2026.jpg"},
  { product: "QUITA GOTAS", code: "7501716100938", sku: "0901-01-301", description: "PORRON 5 LT", price: 716.00, unitPrice: 143.20, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291917/897a9f0c12d24e450295419043098a7234b08e3bd8735aeed3e16f39fd22917c_ktmyfe.png" },
  { product: "QUITA GOTAS", code: "7501716100945", sku: "0901-01-303", description: "PORRON 25 LT", price: 3241.00, unitPrice: 129.64, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" }, 
  { product: "CREMA QUITAGOTAS", category: "CREMA QUITAGOTAS", name: "crema quitagotas" },
  { product: "CREMA QUITAGOTAS", code: "7501716107753", sku: "1006-01-232", description: "PAQUETE 6 PIEZAS 300 ML", unitDescription: "PIEZA INDIVIDUAL 300 ML", price: 201.00, unitPrice: 33.50, link:"https://www.comercializadoradtup.com/products/crema-quita-gotas-margrey-300-ml?_pos=1&_psq=crema&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1006-01-232-2026.jpg"},
  { product: "CREMA QUITAGOTAS", code: "-", sku: "1006-01-401", description: "CUBETA 4 LT", price: 350.00, unitPrice: 87.50, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1006-01-401-2026.jpg", link:"https://www.comercializadoradtup.com/MLM-3350916446-crema-quita-gotas-vidrios-y-cristales-cubeta-4-lts-margrey-_JM"},
  { product: "CREMA QUITAGOTAS", code: "-", sku: "1006-01-402", description: "CUBETA 19 LT", price: 1406.00, unitPrice: 74.00, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293528/.com.apple.Foundation.NSItemProvider.zsvAmv_yhajtd.jpg"},
  { product: "HOME CREMA QUITA GOTAS PREMIUM", category: "HOME CREMA QUITA GOTAS PREMIUM", name: "home crema quita gotas premium" },
  { product: "HOME CREMA QUITA GOTAS PREMIUM", code: "-", sku: "HOME-QG-500", description: "PIEZA INDIVIDUAL 500 ML MULTIUSOS", unitDescription: "PIEZA INDIVIDUAL 500 ML MULTIUSOS", unitPrice: 44.50, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/home-qg-500-2026.jpg"},
  { product: "HOME LEATHER CLEAN PREMIUM", category: "HOME LEATHER CLEAN PREMIUM", name: "home leather clean premium" },
  { product: "HOME LEATHER CLEAN PREMIUM", code: "-", sku: "HOME-LEATHER-300", description: "PIEZA INDIVIDUAL 300 ML LIMPIADOR E HIDRATANTE DE PIELES", unitDescription: "PIEZA INDIVIDUAL 300 ML LIMPIADOR E HIDRATANTE DE PIELES", unitPrice: 51.50, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/home-leather-300-2026.jpg"},
  { product: "HOME CREMA QUITA COCHAMBRE", category: "HOME CREMA QUITA COCHAMBRE", name: "home crema quita cochambre" },
  { product: "HOME CREMA QUITA COCHAMBRE", code: "7501716109047", sku: "HOME-COCHAMBRE-300", description: "PIEZA INDIVIDUAL 300 ML", unitDescription: "PIEZA INDIVIDUAL 300 ML", unitPrice: 39.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/home-cochambre-300-2026.jpg"},
  { product: "HOME LUSTRADOR DE MADERA PREMIUM", category: "HOME LUSTRADOR DE MADERA PREMIUM", name: "home lustrador de madera premium" },
  { product: "HOME LUSTRADOR DE MADERA PREMIUM", code: "-", sku: "HOME-MADERA-300", description: "PIEZA INDIVIDUAL 300 ML CON CERA DE ABEJA", unitDescription: "PIEZA INDIVIDUAL 300 ML CON CERA DE ABEJA", unitPrice: 39.50, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/home-madera-300-2026.jpg"},
  { product: "WIPER CLEANER", category: "WIPER CLEANER", name: "wiper cleaner" },
  { product: "WIPER CLEANER", code: "7501716108385", sku: "1007-01-206", description: "PAQUETE 6 PIEZAS 1 L", unitDescription: "PIEZA INDIVIDUAL 1 L", price: 138.00, unitPrice: 23.00,   image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1007-01-206-2026.jpg", link:"https://www.comercializadoradtup.com/products/wiper-cleaner-margrey-1l-liquido-limpiaparabrisas?_pos=1&_psq=wiper&_ss=e&_v=1.0", tag: "new-presentation"},
  { product: "REPELENTE DE AGUA", category: "REPELENTE DE AGUA", name: "repelente de agua" },
  { product: "REPELENTE DE AGUA", code: "7501716100600", sku: "1008-01-254", description: "CAJA 12 PIEZAS 130 ML", unitDescription: "PIEZA INDIVIDUAL 130 ML", price: 354.00, unitPrice: 29.50, link:"https://www.comercializadoradtup.com/products/repelente-de-agua-margrey-130-ml?_pos=1&_psq=repe&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1008-01-254-2026.jpg"},
  { product: "SHAMPOO CON CERA", category: "SHAMPOO CON CERA", name: "shampoo con cera" },
  { product: "SHAMPOO CON CERA", code: "7501716137132", sku: "1401-01-206", description: "PAQUETE 6 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 255.00, unitPrice: 42.50, link:"https://www.comercializadoradtup.com/products/shampoo-con-cera-carnauba-margrey-1l?_pos=3&_psq=sham&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1401-01-206-2026.jpg"},
  { product: "SHAMPOO CON CERA", code: "7501716100587", sku: "1401-01-303", description: "PORRON 25 LT", price: 876.50, unitPrice: 35.06, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "SHAMPOO CON CERA", code: "7501716100600", sku: "1401-01-307", description: "TAMBOR 208 LT", price: 6548.00, unitPrice: 31.48, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291911/9c5fb46b5743e810b326d588833f16c3984ae579f78009ca90032acdd62de431_tovtvj.png" },
  { product: "PUM SHAMPOO PARA TAPICERIAS", category: "PUM SHAMPOO PARA TAPICERIAS", name: "pum shampoo para tapicerias" },
  { product: "PUM SHAMPOO PARA TAPICERIAS", code: "7501716102253", sku: "1402-01-231", description: "CAJA 6 PIEZAS 600 ML CON ATOMIZADOR", unitDescription: "PIEZA INDIVIDUAL 600 ML", price: 255.00, unitPrice: 42.50, link:"https://www.comercializadoradtup.com/products/shampoo-pum-margrey-600-ml-telas-tapices?_pos=1&_psq=pum&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1402-01-231-2026.jpg"},
  { product: "AROMATIZANTE COOL GREY", category: "AROMATIZANTE COOL GREY", name: "aromatizante cool grey" },
  { product: "AROMATIZANTE COOL GREY UVA", code: "-", sku: "2002-01-291", description: "UVA SILVESTRE PIEZA INDIVIDUAL (SIN CAJA)", unitDescription: "PIEZA INDIVIDUAL", unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1795589762/margrey/cool-grey-uva-v2.jpg"},
  { product: "AROMATIZANTE COOL GREY UVA", code: "7501716105230", sku: "2002-01-291", description: "UVA SILVESTRE CAJA 12 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 156.00, unitPrice: 13.00, link:"https://www.comercializadoradtup.com/products/aromatizante-colgante-margrey-cool-grey-6-piezas?_pos=1&_psq=cool&_ss=e&_v=1.0", image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796191688/margrey/cool-grey-uva-caja-12.jpg"},
  { product: "AROMATIZANTE COOL GREY UVA", code: "7501716105223", sku: "2002-01-291", description: "UVA SILVESTRE CAJA 36 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 468.00, unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796193501/margrey/cool-grey-uva-caja-36.jpg"},
  { product: "AROMATIZANTE COOL GREY BANANA", code: "-", sku: "2003-01-294", description: "HAPPY BANANA PIEZA INDIVIDUAL (SIN CAJA)", unitDescription: "PIEZA INDIVIDUAL", unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1795589762/margrey/cool-grey-banana-v2.jpg"},
  { product: "AROMATIZANTE COOL GREY BANANA", code: "7501716105247", sku: "2003-01-294", description: "HAPPY BANANA CAJA 12 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 156.00, unitPrice: 13.00, link:"https://www.comercializadoradtup.com/products/aromatizante-colgante-margrey-cool-grey-6-piezas?_pos=1&_psq=cool&_ss=e&_v=1.0", image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796191690/margrey/cool-grey-banana-caja-12.jpg"},
  { product: "AROMATIZANTE COOL GREY BANANA", code: "7501716105247", sku: "2003-01-294", description: "HAPPY BANANA CAJA 36 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 468.00, unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796193502/margrey/cool-grey-banana-caja-36.jpg"},
  { product: "AROMATIZANTE COOL GREY CARRO NUEVO", code: "-", sku: "2008-01-291", description: "CARRO NUEVO PIEZA INDIVIDUAL (SIN CAJA)", unitDescription: "PIEZA INDIVIDUAL", unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1795589763/margrey/cool-grey-carro-nuevo-v2.jpg"},
  { product: "AROMATIZANTE COOL GREY CARRO NUEVO", code: "7501716105209", sku: "2008-01-291", description: "CARRO NUEVO CAJA 12 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 156.00, unitPrice: 13.00, link:"https://www.comercializadoradtup.com/products/aromatizante-colgante-margrey-cool-grey-6-piezas?_pos=1&_psq=cool&_ss=e&_v=1.0", image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796191692/margrey/cool-grey-carro-nuevo-caja-12.jpg"},
  { product: "AROMATIZANTE COOL GREY CARRO NUEVO", code: "7501716105209", sku: "2008-01-291", description: "CARRO NUEVO CAJA 36 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 468.00, unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796193503/margrey/cool-grey-carro-nuevo-caja-36.jpg"},
  { product: "AROMATIZANTE COOL GREY CEREZA", code: "-", sku: "2008-01-294", description: "CHERRY PIEZA INDIVIDUAL (SIN CAJA)", unitDescription: "PIEZA INDIVIDUAL", unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1795589764/margrey/cool-grey-cereza-v2.jpg"},
  { product: "AROMATIZANTE COOL GREY CEREZA", code: "7501716108453", sku: "2008-01-294", description: "CHERRY CAJA 12 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 156.00, unitPrice: 13.00,   link:"https://www.comercializadoradtup.com/products/aromatizante-colgante-margrey-cool-grey-6-piezas?_pos=1&_psq=cool&_ss=e&_v=1.0", image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796191694/margrey/cool-grey-cereza-caja-12.jpg"},
  { product: "AROMATIZANTE COOL GREY CEREZA", code: "7501716108453", sku: "2008-01-294", description: "CHERRY CAJA 36 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 468.00, unitPrice: 13.00,   image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796193504/margrey/cool-grey-cereza-caja-36.jpg"},
  { product: "AROMATIZANTE COOL GREY FRESA", code: "-", sku: "2016-01-291", description: "STRAWBERRY-FRESA PIEZA INDIVIDUAL (SIN CAJA)", unitDescription: "PIEZA INDIVIDUAL", unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1795589765/margrey/cool-grey-fresa-v2.jpg"},
  { product: "AROMATIZANTE COOL GREY FRESA", code: "7501716108521", sku: "2016-01-291", description: "STRAWBERRY-FRESA CAJA 12 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 156.00, unitPrice: 13.00,   link:"https://www.comercializadoradtup.com/products/aromatizante-colgante-margrey-cool-grey-6-piezas?_pos=1&_psq=cool&_ss=e&_v=1.0", image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796191696/margrey/cool-grey-fresa-caja-12.jpg"},
  { product: "AROMATIZANTE COOL GREY FRESA", code: "7501716108521", sku: "2016-01-291", description: "STRAWBERRY-FRESA CAJA 36 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 468.00, unitPrice: 13.00,   image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796193505/margrey/cool-grey-fresa-caja-36.jpg"},
  { product: "AROMATIZANTE COOL GREY MORAS", code: "-", sku: "2017-01-291", description: "BERRIES PIEZA INDIVIDUAL (SIN CAJA)", unitDescription: "PIEZA INDIVIDUAL", unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1795589766/margrey/cool-grey-moras-v2.jpg"},
  { product: "AROMATIZANTE COOL GREY MORAS", code: "7501716108514", sku: "2017-01-291", description: "BERRIES CAJA 12 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 156.00, unitPrice: 13.00,   link:"https://www.comercializadoradtup.com/products/aromatizante-colgante-margrey-cool-grey-6-piezas?_pos=1&_psq=cool&_ss=e&_v=1.0", image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796191697/margrey/cool-grey-moras-caja-12.jpg"},
  { product: "AROMATIZANTE COOL GREY MORAS", code: "7501716108514", sku: "2017-01-291", description: "BERRIES CAJA 36 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 468.00, unitPrice: 13.00,   image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796193505/margrey/cool-grey-moras-caja-36.jpg"},
  { product: "AROMATIZANTE COOL GREY MIXTO", code: "", sku: "2007-01-294", description: "MIXTO CAJA 12 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 156.00, unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796193507/margrey/cool-grey-mixto-caja-12-v2.jpg"},
  { product: "AROMATIZANTE COOL GREY MIXTO", code: "", sku: "2007-01-291", description: "MIXTO CAJA 36 PIEZAS", unitDescription: "PIEZA INDIVIDUAL", price: 468.00, unitPrice: 13.00, image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/v1796193506/margrey/cool-grey-mixto-caja-36.jpg"},
  { product: "GEL AZUL W", category: "GEL AZUL W", name: "gel azul w" },
  { product: "GEL AZUL W", code: "7501716137118", sku: "0104-21-205", description: "PAQUETE 6 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 246.00, unitPrice: 41.00, link: "https://www.comercializadoradtup.com/products/gel-azul-margrey-500-ml-abrillantador-llantas?_pos=1&_psq=gel&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0104-21-205-2026.jpg"},
  { product: "GEL AZUL W", code: "-", sku: "0104-21-309", description: "PORRON 20 LT", price: 1070.50, unitPrice: 53.53, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "SILICREM W", category: "SILICREM W", name: "silicrem w" },
  { product: "SILICREM W S/E", code: "7501716100136", sku: "0105-95-232", description: "PAQUETE 6 PIEZAS 300 ML", unitDescription: "PIEZA INDIVIDUAL 300 ML", price: 198.00, unitPrice: 33.00, link:"https://www.comercializadoradtup.com/products/silicrem-margrey-300-g?variant=45041283858476", image:"https://res.cloudinary.com/dl2s0vpwb/image/upload/v1795488627/margrey/silicrem-w-300ml-v2.jpg"},
  { product: "BRILLO PLATINUM", category: "BRILLO PLATINUM", name: "brillo platinum" },
  { product: "BRILLO PLATINUM", code: "7501716106336", sku: "0118-21-206", description: "PAQUETE 6 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 258.00, unitPrice: 43.00, link: "https://www.comercializadoradtup.com/products/brillo-platinum-margrey-1l-abrillantador-tableros-llantas?_pos=1&_psq=brillo&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0118-21-206-2026.jpg"},
  { product: "CERA LIQUIDA W", category: "CERA LIQUIDA W", name: "cera liquida w" },
  { product: "CERA LIQUIDA W", code: "7501716106411", sku: "0402-21-205", description: "PAQUETE 6 PIEZAS 500 ML", unitDescription: "PIEZA INDIVIDUAL 500 ML", price: 294.00, unitPrice: 49.00, link: "https://www.comercializadoradtup.com/products/cera-liquida-margrey-500-ml?_pos=2&_psq=liquida&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0402-21-205-2026.jpg"},
  { product: "CERA LIQUIDA W", code: "7501716107524", sku: "0402-21-301", description: "PORRON 5 LT", price: 376.50, unitPrice: 75.30, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291917/897a9f0c12d24e450295419043098a7234b08e3bd8735aeed3e16f39fd22917c_ktmyfe.png" },
  { product: "POLISH BLANCO", category: "POLISH BLANCO", name: "polish blanco" },
  { product: "POLISH BLANCO", code: "7501716100228", sku: "0404-95-290", description: "PAQUETE 12 PIEZAS 300 GR", unitDescription: "PIEZA INDIVIDUAL 300 GR", price: 282.00, unitPrice: 23.50, link: "https://www.comercializadoradtup.com/products/polish-blanco-margrey-300g-pulimento-rayones?variant=45041847369772", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0404-95-290-2026.jpg"},
  { product: "POLISH BLANCO", code: "-", sku: "0404-95-402", description: "CUBETA 19 LT", price: 1017.00, unitPrice: 53.53, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293528/.com.apple.Foundation.NSItemProvider.zsvAmv_yhajtd.jpg" },
  { product: "POLISH ROJO", category: "POLISH ROJO", name: "polish rojo" },
  { product: "POLISH ROJO", code: "7501716100310", sku: "0405-21-290", description: "PAQUETE 12 PIEZAS 300 GR", unitDescription: "PIEZA INDIVIDUAL 300 GR", price: 282.00, unitPrice: 23.50, link: "https://www.comercializadoradtup.com/products/polish-rojo-margrey-300g-pulimento-corte?variant=45041849597996", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0405-21-290-2026.jpg"},
  { product: "POLISH ROJO", code: "-", sku: "0405-21-402", description: "CUBETA 19 LT", price: 1017.00, unitPrice: 53.53, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293528/.com.apple.Foundation.NSItemProvider.zsvAmv_yhajtd.jpg" },
  { product: "POLISH ROSA", category: "POLISH ROSA", name: "polish rosa" },
  { product: "POLISH ROSA", code: "7501716106855", sku: "0406-21-290", description: "PAQUETE 12 PIEZAS 300 GR", unitDescription: "PIEZA INDIVIDUAL 300 GR", price: 282.00, unitPrice: 23.50, link: "https://www.comercializadoradtup.com/products/polish-rosa-margrey-300g-pulimento-medio?variant=45041858871340", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0406-21-290-2026.jpg"},
  { product: "POLISH ROSA", code: "-", sku: "0406-21-402", description: "CUBETA 19 LT", price: 1017.00, unitPrice: 53.53, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293528/.com.apple.Foundation.NSItemProvider.zsvAmv_yhajtd.jpg" },
  { product: "CERA ACRÍLICA EN PASTA", category: "CERA ACRÍLICA EN PASTA", name: "cera acrílica en pasta", busqueda: "cera acrilica" },
  { product: "CERA ACRÍLICA EN PASTA", busqueda: "cera acrilica", code: "7501716106886", sku: "0414-21-289", description: "PAQUETE 6 PIEZAS 355 ML", unitDescription: "PIEZA INDIVIDUAL 355 ML", price: 363.00, unitPrice: 60.50, link: "https://www.comercializadoradtup.com/products/cera-en-pasta-margrey-355-ml-carnauba?_pos=4&_psq=cera&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0414-21-289-2026.jpg"},
  { product: "ALUMINOX", category: "ALUMINOX", name: "aluminox" },
  { product: "ALUMINOX", code: "7502275980573", sku: "0501-21-206", description: "PAQUETE 6 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 486.00, unitPrice: 40.50, link:"https://www.comercializadoradtup.com/products/aluminox-margrey-1l-limpiador-aluminio-inoxidable?_pos=1&_psq=aluminox&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0501-21-206-2026.jpg"},
  { product: "ALUMINOX", code: "-", sku: "0501-21-309", description: "PORRON 20 LT", price: 659.50, unitPrice: 32.98, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "GRAS-FIN", category: "GRAS-FIN", name: "gras-fin" },
  { product: "GRAS-FIN", code: "7502275980559", sku: "0509-21-206", description: "PAQUETE 6 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 456.00, unitPrice: 38.00, link:"https://www.comercializadoradtup.com/products/gras-fin-margrey-1l-desengrasante-alcalino?_pos=2&_psq=gras+fin&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/0509-21-206-2026.jpg"},
  { product: "GRAS-FIN", code: "-", sku: "0509-21-307", description: "PORRON 20 LT", price: 487.00, unitPrice: 24.35, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "GRAS-FIN", code: "-", sku: "0509-21-307", description: "TAMBOR 208 LT", price: 4108.50, unitPrice: 19.75, image:"https://res.cloudinary.com/diefezach/image/upload/v1759291911/9c5fb46b5743e810b326d588833f16c3984ae579f78009ca90032acdd62de431_tovtvj.png" },
  { product: "SHAMPOO CON CERA PLATINUM", category: "SHAMPOO CON CERA PLATINUM", name: "shampoo con cera platinum" },
  { product: "SHAMPOO CON CERA PLATINUM", code: "7501716106442", sku: "1401-21-206", description: "PAQUETE 12 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 384.00, unitPrice: 32.00, link:"https://www.comercializadoradtup.com/products/shampoo-con-cera-platinum-margrey-1l?_pos=2&_psq=plat&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1401-21-206-2026.jpg"},
  { product: "SHAMPOO AUTO CAR WASH", category: "SHAMPOO AUTO CAR WASH", name: "shampoo auto car wash" },
  { product: "SHAMPOO AUTO CAR WASH", code: "7502275980771", sku: "1405-95-206", description: "PAQUETE 6 PIEZAS 1 LT", unitDescription: "PIEZA INDIVIDUAL 1 LT", price: 162.00, unitPrice: 27.00, link:"https://www.comercializadoradtup.com/products/shampoo-car-wash-margrey-1l-cera-carnauba?variant=45042022350892", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1405-95-206-2026.jpg"},
  { product: "SHAMPOO AUTO CAR WASH", code: "7501716107326", sku: "1405-95-402", description: "PAQUETE 4 PIEZAS 3.8 LT", unitDescription: "PIEZA INDIVIDUAL 3.8 LT", price: 258.00, unitPrice: 64.50, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1405-95-402-2026.jpg", link:"https://www.comercializadoradtup.com/products/shampoo-car-wash-margrey-3-8l-cera-carnauba?variant=45042023301164"},
  { product: "SHAMPOO AUTO CAR WASH", code: "-", sku: "1405-95-309", description: "PORRON 20 LT", price: 352.00, unitPrice: 17.60, image:"https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { product: "BUBBLE WASH", category: "BUBBLE WASH", name: "shampoo bubble wash" },
  { product: "SHAMPOO BUBBLE WASH", code: "7502275980771", sku: "1414-21-299", description: "PAQUETE 4 PIEZAS 1.89 LT", unitDescription: "PIEZA INDIVIDUAL 1.89 LT", price: 182.00, tag: "new", unitPrice: 45.50, link:"https://www.comercializadoradtup.com/products/shampoo-auto-bubble-wash-margrey-1-89-l?_pos=1&_psq=bubble&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1414-21-299-2026.jpg"},
  { product: "BLISTER", category: "BLISTER", name: "blister crema y repelente" },
  { product: "BLISTER CREMA Y REPELENTE", code: "-", sku: "1415-21-300", description: "PAQUETE 2 PIEZAS 130 ML", unitDescription: "PIEZA BLISTER DUO", price: 182.00, tag: "new", unitPrice: 45.50, link:"https://www.comercializadoradtup.com/products/shampoo-auto-bubble-wash-margrey-1-89-l?_pos=1&_psq=bubble&_ss=e&_v=1.0", image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_600/margrey/1415-21-300-2026.jpg"},

  // Zach (lista de precios de Diego, 2026-11-17): price = costo (columna izquierda),
  // digital = precio al público (columna derecha). Distribuidor = costo × 1.30 (Diego: "empezando
  // del 30%") y Mayoreo = punto medio entre Distribuidor y Digital, redondeados al peso.
  // Mostrador queda oculto (MOSTRADOR_VISIBLE).
  { id: "zach-rompe-grasas-1l", brand: "Zach Chemical", product: "ROMPE GRASAS", category: "Zach Chemical", description: "1 LT", price: 55.00, unitPrice: 55.00, distribuidor: 72.00, mayoreo: 156.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-rompe-grasas-4l", brand: "Zach Chemical", product: "ROMPE GRASAS", category: "Zach Chemical", description: "4 LT", price: 160.00, unitPrice: 160.00, distribuidor: 208.00, mayoreo: 329.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-rompe-grasas-20l", brand: "Zach Chemical", product: "ROMPE GRASAS", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-apc-orange-neutro-1l", brand: "Zach Chemical", product: "APC ORANGE NEUTRO", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-apc-orange-neutro-4l", brand: "Zach Chemical", product: "APC ORANGE NEUTRO", category: "Zach Chemical", description: "4 LT", price: 113.00, unitPrice: 113.00, distribuidor: 147.00, mayoreo: 298.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-apc-orange-neutro-20l", brand: "Zach Chemical", product: "APC ORANGE NEUTRO", category: "Zach Chemical", description: "20 LT", price: 533.00, unitPrice: 533.00, distribuidor: 693.00, mayoreo: 1226.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach/zach-apc-orange-neutro-20l-v2", kitVolumenMl: 25200 },
  { id: "zach-detergente-alcalino-1l", brand: "Zach Chemical", product: "DETERGENTE ALCALINO", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-detergente-alcalino-4l", brand: "Zach Chemical", product: "DETERGENTE ALCALINO", category: "Zach Chemical", description: "4 LT", price: 113.00, unitPrice: 113.00, distribuidor: 147.00, mayoreo: 298.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-detergente-alcalino-20l", brand: "Zach Chemical", product: "DETERGENTE ALCALINO", category: "Zach Chemical", description: "20 LT", price: 533.00, unitPrice: 533.00, distribuidor: 693.00, mayoreo: 1226.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach/zach-detergente-alcalino-20l-v3", kitVolumenMl: 18740 },
  { id: "zach-lavagarrafones-1l", brand: "Zach Chemical", product: "LAVAGARRAFONES", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-lavagarrafones-4l", brand: "Zach Chemical", product: "LAVAGARRAFONES", category: "Zach Chemical", description: "4 LT", price: 113.00, unitPrice: 113.00, distribuidor: 147.00, mayoreo: 298.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-lavagarrafones-20l", brand: "Zach Chemical", product: "LAVAGARRAFONES", category: "Zach Chemical", description: "20 LT", price: 533.00, unitPrice: 533.00, distribuidor: 693.00, mayoreo: 1226.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-solvex-n6-1l", brand: "Zach Chemical", product: "SOLVEX N6", category: "Zach Chemical", description: "1 LT", price: 46.00, unitPrice: 46.00, distribuidor: 60.00, mayoreo: 150.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-solvex-n6-4l", brand: "Zach Chemical", product: "SOLVEX N6", category: "Zach Chemical", description: "4 LT", price: 133.00, unitPrice: 133.00, distribuidor: 173.00, mayoreo: 311.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-solvex-n6-20l", brand: "Zach Chemical", product: "SOLVEX N6", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach/zach-solvex-n6-20l-v2", kitVolumenMl: 25200 },
  { id: "zach-shampoo-neutro-limpiador-1l", brand: "Zach Chemical", product: "SHAMPOO NEUTRO LIMPIADOR", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-shampoo-neutro-limpiador-4l", brand: "Zach Chemical", product: "SHAMPOO NEUTRO LIMPIADOR", category: "Zach Chemical", description: "4 LT", price: 113.00, unitPrice: 113.00, distribuidor: 147.00, mayoreo: 298.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-shampoo-neutro-limpiador-20l", brand: "Zach Chemical", product: "SHAMPOO NEUTRO LIMPIADOR", category: "Zach Chemical", description: "20 LT", price: 533.00, unitPrice: 533.00, distribuidor: 693.00, mayoreo: 1226.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-detergente-acaros-1l", brand: "Zach Chemical", product: "DETERGENTE PARA ACAROS", category: "Zach Chemical", description: "1 LT", price: 55.00, unitPrice: 55.00, distribuidor: 72.00, mayoreo: 156.00, mostrador: 239.00, digital: 239.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach/zach-detergente-acaros-1l-v3" },
  { id: "zach-detergente-acaros-4l", brand: "Zach Chemical", product: "DETERGENTE PARA ACAROS", category: "Zach Chemical", description: "4 LT", price: 160.00, unitPrice: 160.00, distribuidor: 208.00, mayoreo: 329.00, mostrador: 449.00, digital: 449.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach/zach-detergente-acaros-4l-v3" },
  { id: "zach-detergente-acaros-20l", brand: "Zach Chemical", product: "DETERGENTE PARA ACAROS", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach/zach-detergente-acaros-20l-v3", kitVolumenMl: 18740 },
  { id: "zach-rompe-manchas-organicas-1l", brand: "Zach Chemical", product: "ROMPE MANCHAS ORGANICAS", category: "Zach Chemical", description: "1 LT", price: 55.00, unitPrice: 55.00, distribuidor: 72.00, mayoreo: 156.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-rompe-manchas-organicas-4l", brand: "Zach Chemical", product: "ROMPE MANCHAS ORGANICAS", category: "Zach Chemical", description: "4 LT", price: 165.00, unitPrice: 165.00, distribuidor: 215.00, mayoreo: 332.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-rompe-manchas-organicas-20l", brand: "Zach Chemical", product: "ROMPE MANCHAS ORGANICAS", category: "Zach Chemical", description: "20 LT", price: 832.00, unitPrice: 832.00, distribuidor: 1082.00, mayoreo: 1421.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-detergente-limpiador-colchones-1l", brand: "Zach Chemical", product: "DETERGENTE LIMPIADOR DE COLCHONES", category: "Zach Chemical", description: "1 LT", price: 55.00, unitPrice: 55.00, distribuidor: 72.00, mayoreo: 156.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-detergente-limpiador-colchones-4l", brand: "Zach Chemical", product: "DETERGENTE LIMPIADOR DE COLCHONES", category: "Zach Chemical", description: "4 LT", price: 165.00, unitPrice: 165.00, distribuidor: 215.00, mayoreo: 332.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-detergente-limpiador-colchones-20l", brand: "Zach Chemical", product: "DETERGENTE LIMPIADOR DE COLCHONES", category: "Zach Chemical", description: "20 LT", price: 832.00, unitPrice: 832.00, distribuidor: 1082.00, mayoreo: 1421.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach/zach-detergente-limpiador-colchones-20l-v3", kitVolumenMl: 18740 },
  { id: "zach-vinagre-limpieza-8-1l", brand: "Zach Chemical", product: "VINAGRE DE LIMPIEZA 8%", category: "Zach Chemical", description: "1 LT", price: 16.00, unitPrice: 16.00, distribuidor: 21.00, mayoreo: 60.00, mostrador: 99.00, digital: 99.00, image: "" },
  { id: "zach-vinagre-limpieza-8-4l", brand: "Zach Chemical", product: "VINAGRE DE LIMPIEZA 8%", category: "Zach Chemical", description: "4 LT", price: 38.00, unitPrice: 38.00, distribuidor: 49.00, mayoreo: 124.00, mostrador: 199.00, digital: 199.00, image: "" },
  { id: "zach-vinagre-limpieza-8-20l", brand: "Zach Chemical", product: "VINAGRE DE LIMPIEZA 8%", category: "Zach Chemical", description: "20 LT", price: 136.00, unitPrice: 136.00, distribuidor: 177.00, mayoreo: 488.00, mostrador: 799.00, digital: 799.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-vinagre-limpieza-8-25l", brand: "Zach Chemical", product: "VINAGRE DE LIMPIEZA 8%", category: "Zach Chemical", description: "25 LT", price: 195.00, unitPrice: 195.00, distribuidor: 254.00, mayoreo: 642.00, mostrador: 1029.00, digital: 1029.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-black-revive-500ml", brand: "Zach Automotriz", product: "BLACK REVIVE", category: "Zach Automotriz", description: "500 ML", price: 65.00, unitPrice: 65.00, distribuidor: 85.00, mayoreo: 132.00, mostrador: 179.00, digital: 179.00, image: "" },
  { id: "zach-plancha-facil-1l", brand: "Zach Chemical", product: "PLANCHA FACIL", category: "Zach Chemical", description: "1 LT", price: 42.00, unitPrice: 42.00, distribuidor: 55.00, mayoreo: 147.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-plancha-facil-4l", brand: "Zach Chemical", product: "PLANCHA FACIL", category: "Zach Chemical", description: "4 LT", price: 115.00, unitPrice: 115.00, distribuidor: 150.00, mayoreo: 300.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-plancha-facil-20l", brand: "Zach Chemical", product: "PLANCHA FACIL", category: "Zach Chemical", description: "20 LT", price: 559.00, unitPrice: 559.00, distribuidor: 727.00, mayoreo: 1243.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-biotechx-1l", brand: "Zach Chemical", product: "BIOTECHX", category: "Zach Chemical", description: "1 LT", price: 46.00, unitPrice: 46.00, distribuidor: 60.00, mayoreo: 150.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-biotechx-4l", brand: "Zach Chemical", product: "BIOTECHX", category: "Zach Chemical", description: "4 LT", price: 130.00, unitPrice: 130.00, distribuidor: 169.00, mayoreo: 309.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-biotechx-20l", brand: "Zach Chemical", product: "BIOTECHX", category: "Zach Chemical", description: "20 LT", price: 660.00, unitPrice: 660.00, distribuidor: 858.00, mayoreo: 1309.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  // Aromas Kiwi y Cereza (Diego, 2026-10-16): la hoja no los separa por
  // aroma, así que llevan el costo y el Mayoreo del BIOTECHX de su tamaño.
  { id: "zach-biotechx-kiwi-1l", brand: "Zach Chemical", product: "BIOTECHX KIWI", category: "Zach Chemical", description: "1 LT", price: 46.00, unitPrice: 46.00, distribuidor: 60.00, mayoreo: 150.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-biotechx-kiwi-4l", brand: "Zach Chemical", product: "BIOTECHX KIWI", category: "Zach Chemical", description: "4 LT", price: 130.00, unitPrice: 130.00, distribuidor: 169.00, mayoreo: 309.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-biotechx-kiwi-20l", brand: "Zach Chemical", product: "BIOTECHX KIWI", category: "Zach Chemical", description: "20 LT", price: 660.00, unitPrice: 660.00, distribuidor: 858.00, mayoreo: 1309.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-biotechx-cereza-1l", brand: "Zach Chemical", product: "BIOTECHX CEREZA", category: "Zach Chemical", description: "1 LT", price: 46.00, unitPrice: 46.00, distribuidor: 60.00, mayoreo: 150.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-biotechx-cereza-4l", brand: "Zach Chemical", product: "BIOTECHX CEREZA", category: "Zach Chemical", description: "4 LT", price: 130.00, unitPrice: 130.00, distribuidor: 169.00, mayoreo: 309.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-biotechx-cereza-20l", brand: "Zach Chemical", product: "BIOTECHX CEREZA", category: "Zach Chemical", description: "20 LT", price: 660.00, unitPrice: 660.00, distribuidor: 858.00, mayoreo: 1309.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-gel-limpiador-colchones-1l", brand: "Zach Chemical", product: "GEL LIMPIADOR DE COLCHONES", category: "Zach Chemical", description: "1 LT", price: 55.00, unitPrice: 55.00, distribuidor: 72.00, mayoreo: 156.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-gel-limpiador-colchones-4l", brand: "Zach Chemical", product: "GEL LIMPIADOR DE COLCHONES", category: "Zach Chemical", description: "4 LT", price: 160.00, unitPrice: 160.00, distribuidor: 208.00, mayoreo: 329.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-gel-limpiador-colchones-20l", brand: "Zach Chemical", product: "GEL LIMPIADOR DE COLCHONES", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-eliminador-olores-mascota-enzimatico-1l", brand: "Zach Chemical", product: "ELIMINADOR DE OLORES MASCOTA ENZIMATICO", category: "Zach Chemical", description: "1 LT", price: 49.00, unitPrice: 49.00, distribuidor: 64.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-eliminador-olores-mascota-enzimatico-4l", brand: "Zach Chemical", product: "ELIMINADOR DE OLORES MASCOTA ENZIMATICO", category: "Zach Chemical", description: "4 LT", price: 130.00, unitPrice: 130.00, distribuidor: 169.00, mayoreo: 309.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-eliminador-olores-mascota-enzimatico-20l", brand: "Zach Chemical", product: "ELIMINADOR DE OLORES MASCOTA ENZIMATICO", category: "Zach Chemical", description: "20 LT", price: 660.00, unitPrice: 660.00, distribuidor: 858.00, mayoreo: 1309.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  // Aromas Kiwi y Cereza (Diego, 2026-10-16): costo y Mayoreo del de su tamaño.
  { id: "zach-eliminador-olores-mascota-enzimatico-kiwi-1l", brand: "Zach Chemical", product: "ELIMINADOR DE OLORES MASCOTA ENZIMATICO KIWI", category: "Zach Chemical", description: "1 LT", price: 49.00, unitPrice: 49.00, distribuidor: 64.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-eliminador-olores-mascota-enzimatico-kiwi-4l", brand: "Zach Chemical", product: "ELIMINADOR DE OLORES MASCOTA ENZIMATICO KIWI", category: "Zach Chemical", description: "4 LT", price: 130.00, unitPrice: 130.00, distribuidor: 169.00, mayoreo: 309.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-eliminador-olores-mascota-enzimatico-cereza-1l", brand: "Zach Chemical", product: "ELIMINADOR DE OLORES MASCOTA ENZIMATICO CEREZA", category: "Zach Chemical", description: "1 LT", price: 49.00, unitPrice: 49.00, distribuidor: 64.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-eliminador-olores-mascota-enzimatico-cereza-4l", brand: "Zach Chemical", product: "ELIMINADOR DE OLORES MASCOTA ENZIMATICO CEREZA", category: "Zach Chemical", description: "4 LT", price: 130.00, unitPrice: 130.00, distribuidor: 169.00, mayoreo: 309.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-eliminador-olores-mascota-enzimatico-kiwi-20l", brand: "Zach Chemical", product: "ELIMINADOR DE OLORES MASCOTA ENZIMATICO KIWI", category: "Zach Chemical", description: "20 LT", price: 660.00, unitPrice: 660.00, distribuidor: 858.00, mayoreo: 1309.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-eliminador-olores-mascota-enzimatico-cereza-20l", brand: "Zach Chemical", product: "ELIMINADOR DE OLORES MASCOTA ENZIMATICO CEREZA", category: "Zach Chemical", description: "20 LT", price: 660.00, unitPrice: 660.00, distribuidor: 858.00, mayoreo: 1309.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-aroma-finalizador-canela-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO CANELA", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-menta-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO MENTA", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-cherry-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO CHERRY", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-drakar-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO DRAKAR", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-fresh-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO FRESH", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-hugo-magno-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO HUGO MAGNO", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-ferra-magno-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO FERRA MAGNO", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-vainilla-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO VAINILLA", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-eterno-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO ETERNO", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-ralph-magno-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO RALPH MAGNO", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-aqua-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO AQUA", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-petalos-1l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO PETALOS", category: "Zach Chemical", description: "1 LT", price: 61.00, unitPrice: 61.00, distribuidor: 79.00, mayoreo: 159.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-aroma-finalizador-canela-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO CANELA", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-menta-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO MENTA", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-cherry-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO CHERRY", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-drakar-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO DRAKAR", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-fresh-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO FRESH", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-hugo-magno-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO HUGO MAGNO", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-ferra-magno-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO FERRA MAGNO", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-vainilla-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO VAINILLA", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-eterno-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO ETERNO", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-petalos-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO PETALOS", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-ralph-magno-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO RALPH MAGNO", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-aqua-4l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO AQUA", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-aroma-finalizador-canela-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO CANELA", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-menta-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO MENTA", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-cherry-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO CHERRY", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-drakar-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO DRAKAR", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-fresh-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO FRESH", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-hugo-magno-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO HUGO MAGNO", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-ferra-magno-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO FERRA MAGNO", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-vainilla-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO VAINILLA", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-eterno-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO ETERNO", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-petalos-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO PETALOS", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-ralph-magno-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO RALPH MAGNO", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-aroma-finalizador-aqua-20l", brand: "Zach Chemical", product: "AROMA FINALIZADOR DE SERVICIO AQUA", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-shampoo-con-cera-1l", brand: "Zach Automotriz", product: "SHAMPOO CON CERA", category: "Zach Automotriz", description: "1 LT", price: 55.00, unitPrice: 55.00, distribuidor: 72.00, mayoreo: 96.00, mostrador: 120.00, digital: 120.00, image: "" },
  { id: "zach-prelavador-neutro-1l", brand: "Zach Chemical", product: "PRELAVADOR NEUTRO", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-prelavador-neutro-4l", brand: "Zach Chemical", product: "PRELAVADOR NEUTRO", category: "Zach Chemical", description: "4 LT", price: 113.00, unitPrice: 113.00, distribuidor: 147.00, mayoreo: 298.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-prelavador-neutro-20l", brand: "Zach Chemical", product: "PRELAVADOR NEUTRO", category: "Zach Chemical", description: "20 LT", price: 533.00, unitPrice: 533.00, distribuidor: 693.00, mayoreo: 1226.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-prelavador-desmanchador-ph12-1l", brand: "Zach Chemical", product: "PRELAVADOR DESMANCHADOR PH 12", category: "Zach Chemical", description: "1 LT", price: 55.00, unitPrice: 55.00, distribuidor: 72.00, mayoreo: 156.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-prelavador-desmanchador-ph12-4l", brand: "Zach Chemical", product: "PRELAVADOR DESMANCHADOR PH 12", category: "Zach Chemical", description: "4 LT", price: 160.00, unitPrice: 160.00, distribuidor: 208.00, mayoreo: 329.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-prelavador-desmanchador-ph12-20l", brand: "Zach Chemical", product: "PRELAVADOR DESMANCHADOR PH 12", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-shampoo-tapicerias-negras-1l", brand: "Zach Chemical", product: "SHAMPOO PARA TAPICERIAS NEGRAS", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-shampoo-tapicerias-negras-4l", brand: "Zach Chemical", product: "SHAMPOO PARA TAPICERIAS NEGRAS", category: "Zach Chemical", description: "4 LT", price: 113.00, unitPrice: 113.00, distribuidor: 147.00, mayoreo: 298.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-shampoo-tapicerias-negras-20l", brand: "Zach Chemical", product: "SHAMPOO PARA TAPICERIAS NEGRAS", category: "Zach Chemical", description: "20 LT", price: 533.00, unitPrice: 533.00, distribuidor: 693.00, mayoreo: 1226.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-enjuague-final-citrus-1l", brand: "Zach Chemical", product: "ENJUAGUE FINAL CITRUS", category: "Zach Chemical", description: "1 LT", price: 58.00, unitPrice: 58.00, distribuidor: 75.00, mayoreo: 157.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-enjuague-final-cereza-1l", brand: "Zach Chemical", product: "ENJUAGUE FINAL CEREZA", category: "Zach Chemical", description: "1 LT", price: 58.00, unitPrice: 58.00, distribuidor: 75.00, mayoreo: 157.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-enjuague-final-carro-nuevo-1l", brand: "Zach Chemical", product: "ENJUAGUE FINAL CARRO NUEVO", category: "Zach Chemical", description: "1 LT", price: 58.00, unitPrice: 58.00, distribuidor: 75.00, mayoreo: 157.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-enjuague-final-coco-1l", brand: "Zach Chemical", product: "ENJUAGUE FINAL COCO", category: "Zach Chemical", description: "1 LT", price: 58.00, unitPrice: 58.00, distribuidor: 75.00, mayoreo: 157.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-enjuague-final-menta-1l", brand: "Zach Chemical", product: "ENJUAGUE FINAL MENTA", category: "Zach Chemical", description: "1 LT", price: 58.00, unitPrice: 58.00, distribuidor: 75.00, mayoreo: 157.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-enjuague-final-citricos-4l", brand: "Zach Chemical", product: "ENJUAGUE FINAL CITRICOS", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-enjuague-final-citricos-20l", brand: "Zach Chemical", product: "ENJUAGUE FINAL CITRICOS", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-enjuague-final-cereza-4l", brand: "Zach Chemical", product: "ENJUAGUE FINAL CEREZA", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-enjuague-final-cereza-20l", brand: "Zach Chemical", product: "ENJUAGUE FINAL CEREZA", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-enjuague-final-carro-nuevo-4l", brand: "Zach Chemical", product: "ENJUAGUE FINAL CARRO NUEVO", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-enjuague-final-carro-nuevo-20l", brand: "Zach Chemical", product: "ENJUAGUE FINAL CARRO NUEVO", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-enjuague-final-coco-4l", brand: "Zach Chemical", product: "ENJUAGUE FINAL COCO", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-enjuague-final-coco-20l", brand: "Zach Chemical", product: "ENJUAGUE FINAL COCO", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-enjuague-final-menta-4l", brand: "Zach Chemical", product: "ENJUAGUE FINAL MENTA", category: "Zach Chemical", description: "4 LT", price: 180.00, unitPrice: 180.00, distribuidor: 234.00, mayoreo: 342.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-enjuague-final-menta-20l", brand: "Zach Chemical", product: "ENJUAGUE FINAL MENTA", category: "Zach Chemical", description: "20 LT", price: 799.00, unitPrice: 799.00, distribuidor: 1039.00, mayoreo: 1399.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-desodorante-calzado-1l", brand: "Zach Chemical", product: "DESODORANTE PARA CALZADO", category: "Zach Chemical", description: "1 LT", price: 55.00, unitPrice: 55.00, distribuidor: 72.00, mayoreo: 156.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-desodorante-calzado-4l", brand: "Zach Chemical", product: "DESODORANTE PARA CALZADO", category: "Zach Chemical", description: "4 LT", price: 160.00, unitPrice: 160.00, distribuidor: 208.00, mayoreo: 329.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-desodorante-calzado-20l", brand: "Zach Chemical", product: "DESODORANTE PARA CALZADO", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "" },
  { id: "zach-talco-liquido-1l", brand: "Zach Chemical", product: "TALCO LIQUIDO", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-talco-liquido-4l", brand: "Zach Chemical", product: "TALCO LIQUIDO", category: "Zach Chemical", description: "4 LT", price: 123.00, unitPrice: 123.00, distribuidor: 160.00, mayoreo: 305.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-talco-liquido-20l", brand: "Zach Chemical", product: "TALCO LIQUIDO", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-shampoo-tenis-1l", brand: "Zach Chemical", product: "SHAMPOO PARA TENIS", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-shampoo-tenis-4l", brand: "Zach Chemical", product: "SHAMPOO PARA TENIS", category: "Zach Chemical", description: "4 LT", price: 123.00, unitPrice: 123.00, distribuidor: 160.00, mayoreo: 305.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-shampoo-tenis-20l", brand: "Zach Chemical", product: "SHAMPOO PARA TENIS", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-limpiador-gamuza-1l", brand: "Zach Chemical", product: "LIMPIADOR DE GAMUZA", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-limpiador-gamuza-4l", brand: "Zach Chemical", product: "LIMPIADOR DE GAMUZA", category: "Zach Chemical", description: "4 LT", price: 123.00, unitPrice: 123.00, distribuidor: 160.00, mayoreo: 305.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-limpiador-gamuza-20l", brand: "Zach Chemical", product: "LIMPIADOR DE GAMUZA", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-limpiador-gorras-1l", brand: "Zach Chemical", product: "LIMPIADOR PARA GORRAS", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-limpiador-gorras-4l", brand: "Zach Chemical", product: "LIMPIADOR PARA GORRAS", category: "Zach Chemical", description: "4 LT", price: 123.00, unitPrice: 123.00, distribuidor: 160.00, mayoreo: 305.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-limpiador-gorras-20l", brand: "Zach Chemical", product: "LIMPIADOR PARA GORRAS", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  { id: "zach-paneles-solares-1l", brand: "Zach Chemical", product: "PANELES SOLARES", category: "Zach Chemical", description: "1 LT", price: 50.00, unitPrice: 50.00, distribuidor: 65.00, mayoreo: 152.00, mostrador: 239.00, digital: 239.00, image: "" },
  { id: "zach-paneles-solares-4l", brand: "Zach Chemical", product: "PANELES SOLARES", category: "Zach Chemical", description: "4 LT", price: 110.00, unitPrice: 110.00, distribuidor: 143.00, mayoreo: 296.00, mostrador: 449.00, digital: 449.00, image: "" },
  { id: "zach-paneles-solares-20l", brand: "Zach Chemical", product: "PANELES SOLARES", category: "Zach Chemical", description: "20 LT", price: 580.00, unitPrice: 580.00, distribuidor: 754.00, mayoreo: 1257.00, mostrador: 1759.00, digital: 1759.00, image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg" },
  // Repelente: Diego lo dio a $89 (2026-10-13); no está en la hoja de costos.
  // Costo y Mayoreo van iguales al Digital hasta que Diego dé el costo.
  { id: "zach-repelente-mosquitos-130ml", brand: "Zach Chemical", product: "REPELENTE DE MOSQUITOS CUIDADO FAMILIAR", category: "Zach Chemical", description: "SPRAY 130 ML", price: 89.00, unitPrice: 89.00, mayoreo: 89.00, mostrador: 71.20, digital: 89.00, image: "" },
  { id: "zach-calmapiel-pro-crema", brand: "Zach Chemical", product: "CALMAPIEL PRO CREMA DERMATOLÓGICA REPARACIÓN INTENSIVA", category: "Zach Chemical", description: "BOTE · PIEL IRRITADA Y DAÑADA", busqueda: "calma piel calmapiel crema dermatologica pantenol aloe vera", price: 30.00, unitPrice: 30.00, distribuidor: 39.00, mayoreo: 114.00, mostrador: 189.00, digital: 189.00, kitVolumenMl: 250, image: "" },
  // Faltantes del catálogo maestro de Zach (2026-12-30).
  {
    id: "zach-seca-todo-220g",
    brand: "Zach Chemical",
    product: "SECA TODO",
    category: "Zach Chemical",
    description: "220 GR",
    busqueda: "seca todo absorbente",
    price: 20.57,
    unitPrice: 20.57,
    distribuidor: 27.00,
    mayoreo: 58.00,
    mostrador: 89.00,
    digital: 89.00,
    image: "",
  },
  {
    id: "zach-seca-todo-650g",
    brand: "Zach Chemical",
    product: "SECA TODO",
    category: "Zach Chemical",
    description: "650 GR",
    busqueda: "seca todo absorbente",
    price: 45.03,
    unitPrice: 45.03,
    distribuidor: 59.00,
    mayoreo: 99.00,
    mostrador: 139.00,
    digital: 139.00,
    image: "",
  },
  {
    id: "zach-pomada-ajo-negro-250g",
    brand: "Zach Chemical",
    product: "POMADA DE AJO NEGRO",
    category: "Zach Chemical",
    description: "250 GR",
    busqueda: "pomada ajo negro generico",
    price: 40.00,
    unitPrice: 40.00,
    distribuidor: 52.00,
    mayoreo: 76.00,
    mostrador: 99.00,
    digital: 99.00,
    image: "",
  },
  {
    id: "zach-pomada-manzana-130g",
    brand: "Zach Chemical",
    product: "POMADA DE MANZANA",
    category: "Zach Chemical",
    description: "130 GR",
    busqueda: "pomada manzana generico",
    price: 20.00,
    unitPrice: 20.00,
    distribuidor: 26.00,
    mayoreo: 43.00,
    mostrador: 59.00,
    digital: 59.00,
    image: "",
  },
  {
    id: "zach-pomada-manzana-1kg",
    brand: "Zach Chemical",
    product: "POMADA DE MANZANA",
    category: "Zach Chemical",
    description: "1 KG",
    busqueda: "pomada manzana generico",
    price: 108.00,
    unitPrice: 108.00,
    distribuidor: 140.00,
    mayoreo: 220.00,
    mostrador: 299.00,
    digital: 299.00,
    image: "",
  },
  {
    id: "zach-tex-limpieza-express-tapicerias-600ml",
    brand: "Zach Automotriz",
    product: "TEX SISTEMA LIMPIEZA EXPRESS PARA TAPICERÍAS",
    category: "Zach Automotriz",
    description: "600 ML",
    busqueda: "tex limpieza express tapicerias",
    price: 0.00,
    unitPrice: 0.00,
    // Sin precio de plataforma en el catálogo maestro: oculto hasta que Diego dé el precio.
    oculto: true,
    image: "",
  },
  {
    id: "zach-animal-care-croquetas-cagno-26kg",
    brand: "Zach Animal Care",
    product: "CROQUETAS CAGNO",
    category: "Zach Animal Care",
    description: "26 KG",
    busqueda: "croquetas perro cagno",
    price: 550.00,
    unitPrice: 550.00,
    // Sin precio de plataforma en el catálogo maestro: oculto hasta que Diego dé el precio.
    oculto: true,
    image: "",
  },
  {
    id: "zach-animal-care-croquetas-cagno-cero-olores-30kg",
    brand: "Zach Animal Care",
    product: "CROQUETAS CAGNO + CERO OLORES NARANJA",
    category: "Zach Animal Care",
    description: "KIT 30 KG",
    busqueda: "croquetas perro cagno",
    price: 650.00,
    unitPrice: 650.00,
    // Sin precio de plataforma en el catálogo maestro: oculto hasta que Diego dé el precio.
    oculto: true,
    image: "",
  },
  {
    id: "global-zago-aceite-oregano-30ml",
    brand: "Global Zago",
    product: "ACEITE DE ORÉGANO LEGÍTIMO",
    category: "Global Zago",
    description: "30 ML",
    busqueda: "aceite oregano",
    price: 55.00,
    unitPrice: 55.00,
    // Sin precio de plataforma en el catálogo maestro: oculto hasta que Diego dé el precio.
    oculto: true,
    image: "",
  },
  // Zach Automotriz: sublínea con marca propia (Diego, 2026-11-02). Precio Digital de Diego (2026-11-02).
  // Costo del catálogo maestro de Zach (2026-12-30); Distribuidor = costo × 1.30, Mayoreo = punto medio.
  { id: "zach-cera-suave-300g", brand: "Zach Automotriz", product: "CERA SUAVE", category: "Zach Automotriz", description: "TARRO 300 GR · PARA PINTURA AUTOMOTRIZ", price: 37.17, unitPrice: 37.17, distribuidor: 48.00, mayoreo: 64.00, mostrador: 63.20, digital: 79.00, image: "" },
  { id: "zach-limpiador-hidratador-piel-300g", brand: "Zach Automotriz", product: "LIMPIADOR HIDRATADOR DE PIEL", category: "Zach Automotriz", description: "TARRO 300 GR · PARA PIEL EN GENERAL", price: 37.71, unitPrice: 37.71, distribuidor: 49.00, mayoreo: 64.00, mostrador: 63.20, digital: 79.00, image: "" },
  { id: "zach-gel-azul-abrillantador-llantas-300g", brand: "Zach Automotriz", product: "GEL AZUL ABRILLANTADOR DE LLANTAS", category: "Zach Automotriz", description: "TARRO 300 GR · LLANTAS, HULES Y MOLDURAS EXTERIORES", price: 34.24, unitPrice: 34.24, distribuidor: 45.00, mayoreo: 59.00, mostrador: 57.60, digital: 72.00, image: "" },
  { id: "zach-crema-silicon-300g", brand: "Zach Automotriz", product: "CREMA DE SILICÓN", category: "Zach Automotriz", description: "TARRO 300 GR · HULES, PLÁSTICO, VINIL, PIEL Y MADERA", price: 30.00, unitPrice: 30.00, distribuidor: 39.00, mayoreo: 51.00, mostrador: 50.40, digital: 63.00, image: "" },
  { id: "zach-pulimento-suave-300g", brand: "Zach Automotriz", product: "PULIMENTO SUAVE", category: "Zach Automotriz", description: "TARRO 300 GR · PARA PINTURA AUTOMOTRIZ", price: 32.12, unitPrice: 32.12, distribuidor: 42.00, mayoreo: 54.00, mostrador: 52.00, digital: 65.00, image: "" },
  // Óxido de Cerio (Diego, 2026-12-27: "Agregalo a $129"). Costo $34 (Diego, 2026-12-29); Distribuidor = costo × 1.30, Mayoreo = punto medio.
  { id: "zach-oxido-cerio-300g", brand: "Zach Automotriz", product: "ÓXIDO DE CERIO", category: "Zach Automotriz", description: "TARRO 300 GR · PULIMENTO PROFESIONAL PARA VIDRIO", busqueda: "oxido de cerio pulimento vidrio cristal parabrisas ZEA-ODC-300G", price: 34.00, unitPrice: 34.00, distribuidor: 44.00, mayoreo: 87.00, mostrador: 103.20, digital: 129.00, image: "",
    // Conserva su Digital de lista en vez de costo × 3 (Diego, 2026-12-29).
    respetarPrecioLista: true,
    // Fotos afinadas de Diego (2026-12-29): reverso de la etiqueta y caja de 6 emplayada.
    imagenSecundaria: "/assets/zach/catalogo/zach-oxido-cerio-300g-reverso.webp",
    fotosExtra: [{ src: "/assets/zach/catalogo/zach-oxido-cerio-300g-reverso-2.webp", etiqueta: "Reverso" }],
    // Opción Caja (Diego, 2026-12-29). 6 piezas según la foto; precio = 6 × pieza en cada nivel hasta que Diego dé uno.
    caja: { piezas: 6, image: "/assets/zach/catalogo/zach-oxido-cerio-300g-caja.webp", kitImage: "/assets/zach/productos/zach-oxido-cerio-300g-caja.png", kitVolumenMl: 2100 } },
  // Pasta Quitagotas (Diego, 2026-12-29: "Publica este nuevo, $30 mi costo"; Digital "$98"). Distribuidor = costo × 1.30, Mayoreo = punto medio.
  { id: "zach-pasta-quitagotas-400g", brand: "Zach Automotriz", product: "PASTA QUITAGOTAS", category: "Zach Automotriz", description: "TARRO 400 GR · REMUEVE MARCAS DE AGUA Y DEPÓSITOS MINERALES EN CRISTALES", busqueda: "pasta quitagotas quita gotas sarro marcas de agua cristal parabrisas ZCHE-PQG-400G", price: 30.00, unitPrice: 30.00, distribuidor: 39.00, mayoreo: 69.00, mostrador: 78.40, digital: 98.00, image: "",
    imagenSecundaria: "/assets/zach/catalogo/zach-pasta-quitagotas-400g-reverso.webp",
    fotosExtra: [{ src: "/assets/zach/catalogo/zach-pasta-quitagotas-400g-reverso-2.webp", etiqueta: "Reverso" }],
    // Opción Caja de 6 emplayada (Diego, 2026-12-29: "el similar para la quita gotas"); precio = 6 × pieza en cada nivel.
    caja: { piezas: 6, image: "/assets/zach/catalogo/zach-pasta-quitagotas-400g-caja.webp", kitImage: "/assets/zach/productos/zach-pasta-quitagotas-400g-caja.png", kitVolumenMl: 2100 } },
  { id: "zach-anticongelante-concentrado-4l", brand: "Zach Automotriz", product: "ANTICONGELANTE REFRIGERANTE AUTOMOTRIZ CONCENTRADO", category: "Zach Automotriz", description: "4 LT · DILUCIÓN 1:1", price: 112.70, unitPrice: 112.70, distribuidor: 147.00, mayoreo: 192.00, mostrador: 189.60, digital: 237.00, image: "" },
  { id: "zach-gel-desmanchador-textiles-500ml", brand: "Zach Automotriz", product: "GEL DESMANCHADOR DE TEXTILES", category: "Zach Automotriz", description: "500 ML", price: 30.00, unitPrice: 30.00, distribuidor: 39.00, mayoreo: 51.00, mostrador: 50.40, digital: 63.00, image: "" },
  { id: "zach-gel-negro-llantas-500ml", brand: "Zach Automotriz", product: "GEL NEGRO PARA LLANTAS", category: "Zach Automotriz", description: "500 ML", price: 37.60, unitPrice: 37.60, distribuidor: 49.00, mayoreo: 64.00, mostrador: 63.20, digital: 79.00, image: "" },
  { id: "zach-limpiador-rines-500ml", brand: "Zach Automotriz", product: "LIMPIADOR DE RINES", category: "Zach Automotriz", description: "500 ML CON ATOMIZADOR · RINES Y ALUMINIO", price: 49.00, unitPrice: 49.00, distribuidor: 64.00, mayoreo: 84.00, mostrador: 82.40, digital: 103.00, image: "" },
  { id: "zach-glicerol-llantas-500ml", brand: "Zach Automotriz", product: "GLICEROL PARA LLANTAS", category: "Zach Automotriz", description: "500 ML CON ATOMIZADOR", price: 51.00, unitPrice: 51.00, distribuidor: 66.00, mayoreo: 87.00, mostrador: 85.60, digital: 107.00, image: "" },
  { id: "zach-brillo-llantas-500ml", brand: "Zach Automotriz", product: "BRILLO LLANTAS", category: "Zach Automotriz", description: "500 ML CON ATOMIZADOR · ANTIPOLVO", price: 63.21, unitPrice: 63.21, distribuidor: 82.00, mayoreo: 108.00, mostrador: 106.40, digital: 133.00, image: "" },
  { id: "zach-brilla-motores-tolvas-500ml", brand: "Zach Automotriz", product: "BRILLA MOTORES Y TOLVAS", category: "Zach Automotriz", description: "500 ML CON ATOMIZADOR", price: 62.47, unitPrice: 62.47, distribuidor: 81.00, mayoreo: 106.00, mostrador: 104.80, digital: 131.00, image: "" },
  { id: "zach-cera-liquida-brillo-express-500ml", brand: "Zach Automotriz", product: "CERA LÍQUIDA BRILLO EXPRESS", category: "Zach Automotriz", description: "500 ML CON ATOMIZADOR · CON CARNAUBA", price: 46.73, unitPrice: 46.73, distribuidor: 61.00, mayoreo: 130.00, mostrador: 159.20, digital: 199.00, image: "" },
  { id: "zach-liquido-limpia-parabrisas-1l", brand: "Zach Automotriz", product: "LÍQUIDO LIMPIA PARABRISAS", category: "Zach Automotriz", description: "1 LT", price: 24.00, unitPrice: 24.00, distribuidor: 31.00, mayoreo: 49.00, mostrador: 52.80, digital: 66.00, image: "" },
  { id: "zach-shampoo-tapicerias-oscuras-1l", brand: "Zach Automotriz", product: "SHAMPOO PARA TAPICERÍAS OSCURAS", category: "Zach Automotriz", description: "1 LT · INTERIORES AUTOMOTRICES", price: 38.53, unitPrice: 38.53, distribuidor: 50.00, mayoreo: 73.00, mostrador: 76.80, digital: 96.00, image: "" },
  { id: "zach-shampoo-neutro-automotriz-1l", brand: "Zach Automotriz", product: "SHAMPOO NEUTRO AUTOMOTRIZ", category: "Zach Automotriz", description: "1 LT · PH NEUTRO", price: 37.00, unitPrice: 37.00, distribuidor: 48.00, mayoreo: 71.00, mostrador: 74.40, digital: 93.00, image: "" },
  { id: "zach-shampoo-con-cera-rosa-1l", brand: "Zach Automotriz", product: "SHAMPOO CON CERA ROSA", category: "Zach Automotriz", description: "1 LT · PH NEUTRO", price: 39.30, unitPrice: 39.30, distribuidor: 51.00, mayoreo: 75.00, mostrador: 78.40, digital: 98.00, image: "" },
  { id: "aqua-zach-agua-alcalina-1l", brand: "Aqua Zach", product: "AGUA ALCALINA", category: "Aqua Zach", description: "1 LITRO", price: 7.50, unitPrice: 7.50, distribuidor: 10.00, mayoreo: 17.00, mostrador: 24.00, digital: 24.00, image: "" },
  { id: "aqua-zach-agua-alcalina-500ml", brand: "Aqua Zach", product: "AGUA ALCALINA", category: "Aqua Zach", description: "500 ML", price: 6.50, unitPrice: 6.50, distribuidor: 8.00, mayoreo: 12.00, mostrador: 16.00, digital: 16.00, image: "" },
  { id: "zach-food-vinagre-arroz-350ml", brand: "Zach Food", product: "VINAGRE DE ARROZ", category: "Zach Food", description: "350 ML", price: 11.50, unitPrice: 11.50, distribuidor: 15.00, mayoreo: 25.00, mostrador: 35.00, digital: 35.00, image: "" },
  // Melazas Zach Food (Diego, 2026-12-08: "$99 en el cotizador"). Costo $35 del catálogo maestro de Zach (2026-12-30);
  // Distribuidor = costo × 1.30, Mayoreo = punto medio.
  { id: "zach-food-melaza-agricola-1kg", brand: "Zach Food", product: "MELAZA AGRÍCOLA", category: "Zach Food", description: "PARA HUERTOS Y COMPOSTAS · NO APTO PARA CONSUMO HUMANO · BOTE 1 KG", busqueda: "zach food melaza agricola huerto composta caña", price: 35.00, unitPrice: 35.00, distribuidor: 46.00, mayoreo: 73.00, mostrador: 99.00, digital: 99.00, image: "" },
  { id: "zach-food-melaza-agroecologica-1kg", brand: "Zach Food", product: "MELAZA AGROECOLÓGICA", category: "Zach Food", description: "FERTILIZANTE LÍQUIDO · MELAZA DE CAÑA DE AZÚCAR · BOTE 1 KG", busqueda: "zach food melaza agroecologica fertilizante liquido caña huerto suelo composta", price: 35.00, unitPrice: 35.00, distribuidor: 46.00, mayoreo: 73.00, mostrador: 99.00, digital: 99.00, image: "" },
  { id: "zach-food-melaza-ganadera-1kg", brand: "Zach Food", product: "MELAZA GANADERA", category: "Zach Food", description: "COMPLEMENTA LA ALIMENTACIÓN DEL GANADO · NO APTO PARA CONSUMO HUMANO · BOTE 1 KG", busqueda: "zach food melaza ganadera ganado animales energia caña", price: 35.00, unitPrice: 35.00, distribuidor: 46.00, mayoreo: 73.00, mostrador: 99.00, digital: 99.00, image: "" },
  { id: "zach-food-melaza-blackstrap-1kg", brand: "Zach Food", product: "MELAZA BLACKSTRAP NO SULFURADA", category: "Zach Food", description: "APORTE ENERGÉTICO · FUENTE DE MINERALES · BOTE 1 KG", busqueda: "zach food melaza blackstrap no sulfurada caña", price: 35.00, unitPrice: 35.00, distribuidor: 46.00, mayoreo: 73.00, mostrador: 99.00, digital: 99.00, image: "" },
  { id: "zach-food-melaza-activador-composta-1kg", brand: "Zach Food", product: "MELAZA ACTIVADOR DE COMPOSTA", category: "Zach Food", description: "NO APTO PARA CONSUMO HUMANO · BOTE 1 KG", busqueda: "zach food melaza activador composta compost caña", price: 35.00, unitPrice: 35.00, distribuidor: 46.00, mayoreo: 73.00, mostrador: 99.00, digital: 99.00, image: "" },
  { brand: "Magno Clean", product: "CITRICAL", category: "Magno", code: "PLCT1", kitImage: "/assets/magno-clean/productos/plct1.png", description: "1 KG", price: 179.92, unitPrice: 179.92, mayoreo: 239.90, mostrador: 349.00, digital: 349.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785509/leb4kir7flzokbmrxejf_f77ggo.webp" },
  { brand: "Magno Clean", product: "CITRICAL", category: "Magno", code: "PLCT2", kitImage: "/assets/magno-clean/productos/plct2.png", description: "2 KG", price: 343.19, unitPrice: 343.19, mayoreo: 457.58, mostrador: 649.00, digital: 649.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1796774582/magno-clean/citrical-2kg-v3.jpg"},
  { brand: "Magno Clean", product: "CITRICAL", category: "Magno", code: "PLCT3", kitImage: "/assets/magno-clean/productos/plct3.png", description: "3 KG", price: 466.84, unitPrice: 466.84, mayoreo: 622.45, mostrador: 849.00, digital: 849.00, image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785508/ypk0sr8oowjqua51qio3_olbjdx.webp"},
  { brand: "Magno Clean", product: "CHAZAM", category: "Magno", code: "PLCZ1", kitImage: "/assets/magno-clean/productos/plcz1.png", description: "1 KG", price: 239.40, unitPrice: 239.40, mayoreo: 319.20, mostrador: 449.00, digital: 449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785513/lw3ky8vr4zaum5jsxaab_rfkups.webp"},
  { brand: "Magno Clean", product: "CHAZAM", category: "Magno", code: "PLCZ2", kitImage: "/assets/magno-clean/productos/plcz2.png", description: "2 KG", price: 359.40, unitPrice: 359.40, mayoreo: 479.20, mostrador: 688.00, digital: 688.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785513/lw3ky8vr4zaum5jsxaab_rfkups.webp"},
  { brand: "Magno Clean", product: "CHAZAM", category: "Magno", code: "PLCZ3", kitImage: "/assets/magno-clean/productos/plcz3.png", description: "3 KG", price: 539.40, unitPrice: 539.40, mayoreo: 719.20, mostrador: 988.00, digital: 988.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1796774583/magno-clean/chazam-extremo-3kg-v3.jpg"},
  { brand: "Magno Clean", product: "BIO WASH KIWI", category: "Magno", code: "PLBW2_1", kitImage: "/assets/magno-clean/productos/plbw2_1.png", description: "2 KG", price: 515.26, unitPrice: 515.26, mayoreo: 687.01, mostrador: 944.00, digital: 944.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785506/49_su6q1f.webp"},
  { brand: "Magno Clean", product: "BIO WASH MENTA", category: "Magno", code: "PLBW2_1", kitImage: "/assets/magno-clean/productos/plbw2_1.png", description: "2 KG", price: 515.26, unitPrice: 515.26, mayoreo: 687.01, mostrador: 944.00, digital: 944.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785506/49_su6q1f.webp"},
  { brand: "Magno Clean", product: "BIO WASH NARANJA", category: "Magno", code: "PLBW2_1", kitImage: "/assets/magno-clean/productos/plbw2_1.png", description: "2 KG", price: 515.26, unitPrice: 515.26, mayoreo: 687.01, mostrador: 944.00, digital: 944.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785506/49_su6q1f.webp"},
  { brand: "Magno Clean", product: "LYPTUS LIQUID", category: "Magno", code: "PLLL1", kitImage: "/assets/magno-clean/productos/plll1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785521/mrlva6c8thc45bsekbby_vws2e3.webp"},
  { brand: "Magno Clean", product: "LYPTUS LIQUID", category: "Magno", code: "PLLL5", kitImage: "/assets/magno-clean/productos/plll5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785519/uuitauh2rbngl8l0u3kc_mvp0tb.webp"},
  { brand: "Magno Clean", product: "LYPTUS LIQUID", category: "Magno", code: "PLLL20", kitImage: "/assets/magno-clean/productos/plll20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785518/iqm2ulcclotueyitb5ty_vlu4cc.webp"},
  { brand: "Magno Clean", product: "ORANGE LIQUID", category: "Magno", code: "PLOL1", kitImage: "/assets/magno-clean/productos/plol1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785522/hid10sssiunmt1tdkqfk_olinh1.webp"},
  { brand: "Magno Clean", product: "ORANGE LIQUID", category: "Magno", code: "PLOLG", kitImage: "/assets/magno-clean/productos/plolg.png", description: "3.78 L", price: 239.40, unitPrice: 239.40, mayoreo: 319.20, mostrador: 449.00, digital: 449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869394/25c5e5b307d791c8f7e2397fed88b1ec58b8a424e879d7f8333c7ca0f7772bea_stqfsc.webp"},
  { brand: "Magno Clean", product: "ORANGE LIQUID", category: "Magno", code: "PLOL5", kitImage: "/assets/magno-clean/productos/plol5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785524/jkwmsgx0fe9bsf7pyqtc_wiiszr.webp"},
  { brand: "Magno Clean", product: "ORANGE LIQUID", category: "Magno", code: "PLOL20", kitImage: "/assets/magno-clean/productos/plol20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785525/rmjoon5jru9wf4f9cqei_aaftjl.webp"},
  { brand: "Magno Clean", product: "SEVEN NEUTRO", category: "Magno", code: "PLSN1", kitImage: "/assets/magno-clean/productos/plsn1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785530/fjl3xqu6izomkaw5fa64_rzyvnj.webp"},
  { brand: "Magno Clean", product: "SEVEN NEUTRO", category: "Magno", code: "PLSN5", kitImage: "/assets/magno-clean/productos/plsn5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785528/q6lnw89zsefpq5vxryep_ic9obi.webp"},
  { brand: "Magno Clean", product: "SEVEN NEUTRO", category: "Magno", code: "PLSN20", kitImage: "/assets/magno-clean/productos/plsn20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785527/kud7qyqhr2spytybdz0v_uk7sww.webp"},
  { brand: "Magno Clean", product: "FINE CLEANNER", category: "Magno", code: "PLFC1_5", kitImage: "/assets/magno-clean/productos/plfc1_5.png", description: "1.5 KG", price: 329.34, unitPrice: 329.34, mayoreo: 439.12, mostrador: 629.00, digital: 629.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785516/l8ocngsjbiwx8xob4qtj_e12mfr.webp"},
  { brand: "Magno Clean", product: "MULTIFIBRAS", category: "Magno", code: "EMLF1", kitImage: "/assets/magno-clean/productos/emlf1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785502/pt0vwjikljjjmsgrtbsw_adlx0q.webp"},
  { brand: "Magno Clean", product: "MULTIFIBRAS", category: "Magno", code: "EMLFG", kitImage: "/assets/magno-clean/productos/emlfg.png", description: "3.78 L", price: 239.40, unitPrice: 239.40, mayoreo: 319.20, mostrador: 449.00, digital: 449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869377/d206d91dd60a10e717e86c01d77a460b1d1769c80281d311c9339aa00d73019f_bqumep.webp"},
  { brand: "Magno Clean", product: "MULTIFIBRAS", category: "Magno", code: "EMLF5", kitImage: "/assets/magno-clean/productos/emlf5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785499/qmlgz3ralxeh3swlmjqk_x6excq.webp"},
  { brand: "Magno Clean", product: "MULTIFIBRAS", category: "Magno", code: "EMLF20", kitImage: "/assets/magno-clean/productos/emlf20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785500/mh45krswvx8xcukz4uxm_oefeeo.webp"},
  { brand: "Magno Clean", product: "MULTIFIBRAS ORANGE", category: "Magno", code: "EMLFO1", kitImage: "/assets/magno-clean/productos/emlfo1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785493/tbqtypn8csm5eeluogtz_ndj0vt.webp"},
  { brand: "Magno Clean", product: "MULTIFIBRAS ORANGE", category: "Magno", code: "EMLFO5", kitImage: "/assets/magno-clean/productos/emlfo5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785492/crhe6ybny8fxecil91de_cubuyh.webp"},
  { brand: "Magno Clean", product: "MULTIFIBRAS ORANGE", category: "Magno", code: "EMLFO20", kitImage: "/assets/magno-clean/productos/emlfo20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785490/nufw0ourncssbtqs7e4l_rikfkn.webp"},
  { brand: "Magno Clean", product: "MULTIFIBRAS LYPTUS", category: "Magno", code: "EMLFL1", kitImage: "/assets/magno-clean/productos/emlfl1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785494/srggs66wsxull7qz1oeo_kzngvd.webp"},
  { brand: "Magno Clean", product: "MULTIFIBRAS LYPTUS", category: "Magno", code: "EMLFL5", kitImage: "/assets/magno-clean/productos/emlfl5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785496/nwr9yaujrlw6biqfe2c9_trjlko.webp"},
  { brand: "Magno Clean", product: "MULTIFIBRAS LYPTUS", category: "Magno", code: "EMLFL20", kitImage: "/assets/magno-clean/productos/emlfl20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784793439/40_xhtx0v.webp"},
  { brand: "Magno Clean", product: "BIO WASH ENJUAGUE KIWI", category: "Magno", code: "EBW1_5_1", kitImage: "/assets/magno-clean/productos/ebw1_5_1.png", description: "1.5 KG", price: 332.97, unitPrice: 332.97, mayoreo: 443.96, mostrador: 554.95, digital: 554.95 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785487/34_z0nux1.webp"},
  { brand: "Magno Clean", product: "BIO WASH ENJUAGUE MENTA", category: "Magno", code: "EBW1_5_1", kitImage: "/assets/magno-clean/productos/ebw1_5_1.png", description: "1.5 KG", price: 332.97, unitPrice: 332.97, mayoreo: 443.96, mostrador: 554.95, digital: 554.95 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785487/34_z0nux1.webp"},
  { brand: "Magno Clean", product: "BIO WASH ENJUAGUE NARANJA", category: "Magno", code: "EBW1_5_1", kitImage: "/assets/magno-clean/productos/ebw1_5_1.png", description: "1.5 KG", price: 332.97, unitPrice: 332.97, mayoreo: 443.96, mostrador: 554.95, digital: 554.95 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785487/34_z0nux1.webp"},
  { brand: "Magno Clean", product: "FINE ENJUAGUE", category: "Magno", code: "EFN1_5", kitImage: "/assets/magno-clean/productos/efn1_5.png", description: "1.5 KG", price: 475.06, unitPrice: 475.06, mayoreo: 633.41, mostrador: 791.76, digital: 791.76 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784793468/87_ywb1ta.webp"},
  { brand: "Magno Clean", product: "BLANCOLCHON FORTE", category: "Magno", code: "DBCF1", kitImage: "/assets/magno-clean/productos/dbcf1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785470/vhdhv5xmmatafp6eqmce_zmtkwx.webp"},
  { brand: "Magno Clean", product: "BLANCOLCHON FORTE", category: "Magno", code: "DBCFG", kitImage: "/assets/magno-clean/productos/dbcfg.png", description: "3.78 L", price: 239.40, unitPrice: 239.40, mayoreo: 319.20, mostrador: 449.00, digital: 449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869273/093e45fa9709561f1e1687fcbcc48910f56d2f7fda00d13c984abeb3b945a36d_zaxy8i.webp"},
  { brand: "Magno Clean", product: "BLANCOLCHON FORTE", category: "Magno", code: "DBCF5", kitImage: "/assets/magno-clean/productos/dbcf5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785472/apjqs4s2itvczprywsjt_ctpl8l.webp"},
  { brand: "Magno Clean", product: "BLANCOLCHON FORTE", category: "Magno", code: "DBCF20", kitImage: "/assets/magno-clean/productos/dbcf20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785469/jk8satqgjzjqynpqktsb_pziztg.webp"},
  { brand: "Magno Clean", product: "CITRIMAG", category: "Magno", code: "DCM2", kitImage: "/assets/magno-clean/productos/dcm2.png", description: "500 ML", price: 236.69, unitPrice: 236.69, mayoreo: 315.58, mostrador: 449.00, digital: 449.00 , image: "/assets/magno-clean/catalogo/citrimag-500ml.webp"},
  { brand: "Magno Clean", product: "CITRIMAG", category: "Magno", code: "DCM4", kitVolumenMl: 320, kitImage: "/assets/magno-clean/productos/dcm4.png", description: "250 ML", price: 173.40, unitPrice: 173.40, mayoreo: 231.20, mostrador: 289.00, digital: 289.00, image: "/assets/magno-clean/catalogo/citrimag-250ml.webp" },
  { brand: "Magno Clean", product: "PERMAG", category: "Magno", code: "DPM2", kitImage: "/assets/magno-clean/productos/dpm2.png", description: "500 ML", price: 142.12, unitPrice: 142.12, mayoreo: 189.50, mostrador: 259.00, digital: 259.00 , image: "/assets/magno-clean/catalogo/permag-500ml.webp"},
  { brand: "Magno Clean", product: "PERMAG", category: "Magno", code: "DPM4", kitVolumenMl: 320, kitImage: "/assets/magno-clean/productos/dpm4.png", description: "250 ML", price: 89.40, unitPrice: 89.40, mayoreo: 119.20, mostrador: 149.00, digital: 149.00, image: "/assets/magno-clean/catalogo/permag-250ml.webp" },
  { brand: "Magno Clean", product: "PROTEMAG", category: "Magno", code: "DPT2", kitImage: "/assets/magno-clean/productos/dpt2.png", description: "500 ML", price: 311.41, unitPrice: 311.41, mayoreo: 415.21, mostrador: 579.00, digital: 579.00 , image: "/assets/magno-clean/catalogo/protemag-500ml.webp"},
  { brand: "Magno Clean", product: "PROTEMAG", category: "Magno", code: "DPT4", kitVolumenMl: 320, kitImage: "/assets/magno-clean/productos/dpt4.png", description: "250 ML", price: 191.40, unitPrice: 191.40, mayoreo: 255.20, mostrador: 319.00, digital: 319.00, image: "/assets/magno-clean/catalogo/protemag-250ml.webp" },
  { brand: "Magno Clean", product: "OXIMAG", category: "Magno", code: "DOX2", kitImage: "/assets/magno-clean/productos/dox2.png", description: "500 ML", price: 139.27, unitPrice: 139.27, mayoreo: 185.70, mostrador: 259.00, digital: 259.00 , image: "/assets/magno-clean/catalogo/oximag-500ml.webp"},
  { brand: "Magno Clean", product: "OXIMAG", category: "Magno", code: "DOX4", kitVolumenMl: 320, kitImage: "/assets/magno-clean/productos/dox4.png", description: "250 ML", price: 104.40, unitPrice: 104.40, mayoreo: 139.20, mostrador: 174.00, digital: 174.00, image: "/assets/magno-clean/catalogo/oximag-250ml.webp" },
  { brand: "Magno Clean", product: "PEXIDIL", category: "Magno", code: "DPX1", kitImage: "/assets/magno-clean/productos/dpx1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785483/tl69mqn7vgs9td7dkxjl_kzc7b0.webp"},
  { brand: "Magno Clean", product: "PEXIDIL", category: "Magno", code: "DPX5", kitImage: "/assets/magno-clean/productos/dpx5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785485/nfqgzlizbumge9xynqlv_vz7bh2.webp"},
  { brand: "Magno Clean", product: "PEXIDIL", category: "Magno", code: "DPX20", kitImage: "/assets/magno-clean/productos/dpx20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785486/pynmqszx7iu7xmtawj6j_xnoac9.webp"},
  { brand: "Magno Clean", product: "BLUE GEL", category: "Magno", code: "DBG1", kitImage: "/assets/magno-clean/productos/dbg1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785476/tn1uhxd7bdn8obdmnxlk_l66yzs.webp"},
  { brand: "Magno Clean", product: "BLUE GEL", category: "Magno", code: "DBGG", kitImage: "/assets/magno-clean/productos/dbgg.png", description: "3.78 L", price: 239.40, unitPrice: 239.40, mayoreo: 319.20, mostrador: 449.00, digital: 449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784879672/d93cbd6429b6c8d3cac0d206461e9fa28286b270f77470c5e7079407853c542e_xqwufm.webp"},
  { brand: "Magno Clean", product: "BLUE GEL", category: "Magno", code: "DBG5", kitImage: "/assets/magno-clean/productos/dbg5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785473/aygnhaw3svamit0ndss7_bw1ahb.webp"},
  { brand: "Magno Clean", product: "BLUE GEL", category: "Magno", code: "DBG20", kitImage: "/assets/magno-clean/productos/dbg20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785474/j82vm91thfdujstup8ck_fk0wwt.webp"},
  { brand: "Magno Clean", product: "APC TNT", category: "Magno", code: "APC1", kitImage: "/assets/magno-clean/productos/apc1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785460/2_b5uqsn.webp"},
  { brand: "Magno Clean", product: "APC TNT", category: "Magno", code: "APCG", kitImage: "/assets/magno-clean/productos/apcg.png", description: "3.78 L", price: 239.40, unitPrice: 239.40, mayoreo: 319.20, mostrador: 449.00, digital: 449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869321/c2b03f6113da13e6c2baadd75823b71701b81978384ea416f34d0c2331ee524c_globs6.webp"},
  { brand: "Magno Clean", product: "APC TNT", category: "Magno", code: "APC5", kitImage: "/assets/magno-clean/productos/apc5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785459/3_zk33yb.webp"},
  { brand: "Magno Clean", product: "APC TNT", category: "Magno", code: "APC20", kitImage: "/assets/magno-clean/productos/apc20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785458/4_yds38o.webp"},
  { brand: "Magno Clean", product: "MAGNIFICO MAGNIFICO", category: "Magno", code: "APCMA1", kitImage: "/assets/magno-clean/productos/apcma1.png", description: "1 LT", price: 88.15, unitPrice: 88.15, mayoreo: 117.54, mostrador: 169.00, digital: 169.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785463/8_irlq87.webp"},
  { brand: "Magno Clean", product: "AMOXI ULTRA", category: "Magno", code: "APCAMU1", kitImage: "/assets/magno-clean/productos/apcamu1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785453/5_jmpqmj.webp"},
  { brand: "Magno Clean", product: "AMOXI ULTRA", category: "Magno", code: "APCAMUG", kitImage: "/assets/magno-clean/productos/apcamug.png", description: "3.78 L", price: 239.40, unitPrice: 239.40, mayoreo: 319.20, mostrador: 449.00, digital: 449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869209/b97cb75145ac0fbe1e516e8c73389d36548ec627d8f84e0391ee66c3c4630f1f_u59tff.webp"},
  { brand: "Magno Clean", product: "AMOXI ULTRA", category: "Magno", code: "APCAMU5", kitImage: "/assets/magno-clean/productos/apcamu5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785457/6_ob8odc.webp"},
  { brand: "Magno Clean", product: "AMOXI ULTRA", category: "Magno", code: "APCAM20", kitImage: "/assets/magno-clean/productos/apcam20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785455/7_sqxulc.webp"},
  { brand: "Magno Clean", product: "MAGBOOSTER", category: "Magno", code: "ABS2", kitImage: "/assets/magno-clean/productos/abs2.png", description: "2 KG", price: 411.46, unitPrice: 411.46, mayoreo: 548.62, mostrador: 749.00, digital: 749.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785462/1_gzcc5o.webp"},
  { brand: "Magno Clean", product: "MATA OLORES ENZIMATICO", category: "Magno", code: "COME1", kitImage: "/assets/magno-clean/productos/come1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785449/lrxqzfvp46wncww6r9vo_id6rwz.webp"},
  { brand: "Magno Clean", product: "MATA OLORES ENZIMATICO", category: "Magno", code: "COMEG", kitImage: "/assets/magno-clean/productos/comeg.png", description: "3.78 L", price: 239.40, unitPrice: 239.40, mayoreo: 319.20, mostrador: 449.00, digital: 449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869307/c534750d2a95ed861f0368f5f44ab82aa70d7cc414652af9e09987e7a67425a8_oanxvo.webp"},
  { brand: "Magno Clean", product: "MATA OLORES ENZIMATICO", category: "Magno", code: "COME5", kitImage: "/assets/magno-clean/productos/come5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785452/kv4trnwtjohmafavjg8v_xbrtnt.webp"},
  { brand: "Magno Clean", product: "MATA OLORES ENZIMATICO", category: "Magno", code: "COME20", kitImage: "/assets/magno-clean/productos/come20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785450/t4lxhxiqjxqmp9icu8ws_oqmmuc.webp"},
  { brand: "Magno Clean", product: "SHAMPOO ALFOMBRAS", category: "Magno", code: "SAN1", kitImage: "/assets/magno-clean/productos/san1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785539/fvvewf9gku02sgzu1s3d_wwrmsm.webp"},
  { brand: "Magno Clean", product: "SHAMPOO ALFOMBRAS", category: "Magno", code: "SANG", kitImage: "/assets/magno-clean/productos/sang.png", description: "3.78 L", price: 239.40, unitPrice: 239.40, mayoreo: 319.20, mostrador: 449.00, digital: 449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869291/8b5620a09cf33b9d4350b81b015cd64fa7c88f3d177b8546aee5cd927304bc86_b7adg7.webp"},
  { brand: "Magno Clean", product: "SHAMPOO ALFOMBRAS", category: "Magno", code: "SAN5", kitImage: "/assets/magno-clean/productos/san5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785537/pcm7crlyufsv2nbroouk_ltcl2l.webp"},
  { brand: "Magno Clean", product: "SHAMPOO ALFOMBRAS", category: "Magno", code: "SAN20", kitImage: "/assets/magno-clean/productos/san20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785540/mdc4ozfkvna88lmtddhr_bbieud.webp"},
  { brand: "Magno Clean", product: "ULTRA BLACK", category: "Magno", code: "SUB1", kitImage: "/assets/magno-clean/productos/sub1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785552/w6ncpqxjcm1iemd885ev_vctxzz.webp"},
  { brand: "Magno Clean", product: "ULTRA BLACK", category: "Magno", code: "SUB5", kitImage: "/assets/magno-clean/productos/sub5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785554/enszpklvzanhzzog4egf_fjwip8.webp"},
  { brand: "Magno Clean", product: "ULTRA BLACK", category: "Magno", code: "SUB20", kitImage: "/assets/magno-clean/productos/sub20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785555/usuvvkctxzq2xgewlk8l_iwxy2o.webp"},
  { brand: "Magno Clean", product: "SHAMPOO GERMICIDA", category: "Magno", code: "SGA1", kitImage: "/assets/magno-clean/productos/sga1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785548/ypkuefklvyhudk1hgd4w_novhqv.webp"},
  { brand: "Magno Clean", product: "SHAMPOO GERMICIDA", category: "Magno", code: "SGA5", kitImage: "/assets/magno-clean/productos/sga5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785551/eelem9o7jcrttumrvb5t_chkrme.webp"},
  { brand: "Magno Clean", product: "SHAMPOO GERMICIDA", category: "Magno", code: "SGA20", kitImage: "/assets/magno-clean/productos/sga20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785549/s9am33argn2sy8iwvltr_fpv6an.webp"},
  { brand: "Magno Clean", product: "HIDRATADOR DE CUERO", category: "Magno", code: "TCPH1", kitImage: "/assets/magno-clean/productos/tcph1.png", description: "1 KG", price: 210.46, unitPrice: 210.46, mayoreo: 280.61, mostrador: 399.00, digital: 399.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785557/l0enxgjkjyjp2yhevnit_l6wzig.webp"},
  { brand: "Magno Clean", product: "HIDRATADOR DE CUERO", category: "Magno", code: "TCPH4", kitImage: "/assets/magno-clean/productos/tcph4.png", description: "4 KG", price: 619.13, unitPrice: 619.13, mayoreo: 825.51, mostrador: 1129.00, digital: 1129.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785558/xryrkgpt7xyln2qvwde7_ujmjwq.webp"},
  { brand: "Magno Clean", product: "LIMPIADOR DE CUERO", category: "Magno", code: "TCPL1", description: "1 KG", price: 245.11, unitPrice: 245.11, mayoreo: 326.81, mostrador: 459.00, digital: 459.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785558/xryrkgpt7xyln2qvwde7_ujmjwq.webp"},
  { brand: "Magno Clean", product: "LIMPIADOR DE CUERO", category: "Magno", code: "TCPL4", kitImage: "/assets/magno-clean/productos/tcpl4.png", description: "4 KG", price: 747.87, unitPrice: 747.87, mayoreo: 997.16, mostrador: 1359.00, digital: 1359.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785561/kj6wlcc9rfxwnoyihlzh_jrb7ih.webp"},
  { brand: "Magno Clean", product: "REPEL", category: "Magno", code: "PTR1", kitImage: "/assets/magno-clean/productos/ptr1.png", description: "1 LT", price: 289.53, unitPrice: 289.53, mayoreo: 386.04, mostrador: 529.00, digital: 529.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785533/zw21ceq8tn4pgyumqyhl_hgdelo.webp"},
  { brand: "Magno Clean", product: "REPEL", category: "Magno", code: "PTR4", kitImage: "/assets/magno-clean/productos/ptr4.png", description: "4 LTS", price: 786.05, unitPrice: 786.05, mayoreo: 1048.07, mostrador: 1441.00, digital: 1441.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785531/r6wdpja6t2qaqnmfi8ma_xntj45.webp"},
  { brand: "Magno Clean", product: "REPEL APPLY WET", category: "Magno", code: "PTRW1", kitImage: "/assets/magno-clean/productos/ptrw1.png", description: "1 LT", price: 324.51, unitPrice: 324.51, mayoreo: 432.68, mostrador: 589.00, digital: 589.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785534/njgyrsksdimk5gpirrlk_blu6if.webp"},
  { brand: "Magno Clean", product: "REPEL APPLY WET", category: "Magno", code: "PTRW4", kitImage: "/assets/magno-clean/productos/ptrw4.png", description: "4 LTS", price: 856.01, unitPrice: 856.01, mayoreo: 1141.35, mostrador: 1569.00, digital: 1569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785536/mpjgorqh3neppsv63sxr_tpzozj.webp"},
  { brand: "Magno Clean", product: "CRISTALIZADOR DON REMIGIO H.", category: "Magno", code: "PICD1", kitImage: "/assets/magno-clean/productos/picd1.png", description: "1 LT", price: 253.22, unitPrice: 253.22, mayoreo: 337.62, mostrador: 464.00, digital: 464.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785503/zfs8sezpopaupj5t24k0_tajmtp.webp"},
  { brand: "Magno Clean", product: "CRISTALIZADOR DON REMIGIO H.", category: "Magno", code: "PICD4", kitImage: "/assets/magno-clean/productos/picd4.png", description: "4 LTS", price: 807.30, unitPrice: 807.30, mayoreo: 1076.40, mostrador: 1449.00, digital: 1449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785505/sxk1s7yyorjhjs3qr3od_cwhxrn.webp"},
  { brand: "Magno Clean", product: "ACABA-ÁCAROS", category: "Magno", code: "DAA1", kitImage: "/assets/magno-clean/productos/daa1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785465/ynewbtkjogmc0ulrktmz_cwij7y.webp"},
  { brand: "Magno Clean", product: "ACABA-ÁCAROS", category: "Magno", code: "DAA5", kitImage: "/assets/magno-clean/productos/daa5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785467/yr41h7xrdf9utofb6fk2_cgf5h3.webp"},
  { brand: "Magno Clean", product: "ACABA-ÁCAROS", category: "Magno", code: "DAA20", kitImage: "/assets/magno-clean/productos/daa20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785466/l3w3ryxy0y1bkdzkyavo_ryodmu.webp"},
  { brand: "Magno Clean", product: "PLANCHA FACIL", category: "Magno", code: "LPF5", kitImage: "/assets/magno-clean/productos/lpf5.png", description: "5 LTS", price: 139.22, unitPrice: 139.22, mayoreo: 185.62, mostrador: 249.00, digital: 249.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785489/44_lb0hmx.webp"},
  { brand: "Magno Clean", product: "SILICREMA", category: "Magno", code: "SIL1", kitImage: "/assets/magno-clean/productos/sil1.png", description: "1 LT", price: 93.02, unitPrice: 93.02, mayoreo: 124.02, mostrador: 174.00, digital: 174.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785542/73_uj1rq6.webp"},
  { brand: "Magno Clean", product: "NEUTRO CAR", category: "Magno", code: "SCN1", kitImage: "/assets/magno-clean/productos/scn1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 159.20, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785545/aku56vga3hzza20uaanq_psxb6g.webp"},
  { brand: "Magno Clean", product: "NEUTRO CAR", category: "Magno", code: "SCN5", kitImage: "/assets/magno-clean/productos/scn5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 399.20, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785546/zunhjxjs1of5htnjnsaa_djsi9k.webp"},
  { brand: "Magno Clean", product: "NEUTRO CAR", category: "Magno", code: "SCN20", kitImage: "/assets/magno-clean/productos/scn20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1279.20, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784785543/qsxq7zhgttgtn0hbviqe_zmi5jf.webp"},

  {
    id: "vs-jugo-pet-puro-1l",
    sku: "VS001-PURO",
    brand: "Cuatro Abuelas",
    product: "JUGO DE MAGUEY PURO",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "100% PURO · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Puro",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/cuatro-abuelas/vs-jugo-pet-puro-1l-mejorada.jpg",
    kitImage:
      "/assets/cuatro-abuelas/productos/vs-jugo-pet-puro-1l.png",
  },

  {
    id: "vs-jugo-pet-10-plantas-1l",
    sku: "VS001-10PLANTAS",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY 10 PLANTAS",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "10 PLANTAS · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "10 Plantas",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-pet-10-plantas-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-pet-10-plantas-1l.png",
  },

  {
    id: "vs-jugo-pet-granada-1l",
    sku: "VS001-GRANADA",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON GRANADA",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "GRANADA · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Granada",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-pet-granada-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-pet-granada-1l.png",
  },

  {
    id: "vs-jugo-pet-muerdago-1l",
    sku: "VS001-MUERDAGO",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON MUÉRDAGO",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "MUÉRDAGO · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Muérdago",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-pet-muerdago-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-pet-muerdago-1l.png",
  },

  {
    id: "vs-jugo-pet-cardo-mariano-1l",
    sku: "VS001-CARDOMARIANO",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON CARDO MARIANO",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "CARDO MARIANO · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Cardo Mariano",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-pet-cardo-mariano-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-pet-cardo-mariano-1l.png",
  },

  {
    id: "vs-jugo-pet-curcuma-1l",
    sku: "VS001-CURCUMA",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON CÚRCUMA",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "CÚRCUMA · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Cúrcuma",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-pet-curcuma-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-pet-curcuma-1l.png",
  },

  {
    id: "vs-jugo-pet-clorofila-1l",
    sku: "VS001-CLOROFILA",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON CLOROFILA",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "CLOROFILA · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Clorofila",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-pet-clorofila-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-pet-clorofila-1l.png",
  },

  {
    id: "vs-jugo-pet-nopal-1l",
    sku: "VS001-NOPAL",
    brand: "Cuatro Abuelas",
    product: "JUGO DE MAGUEY CON NOPAL",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "NOPAL · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Nopal",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/cuatro-abuelas/vs-jugo-pet-nopal-1l-mejorada.jpg",
    kitImage:
      "/assets/cuatro-abuelas/productos/vs-jugo-pet-nopal-1l.png",
  },

  {
    id: "vs-jugo-pet-aloe-vera-1l",
    sku: "VS001-ALOEVERA",
    brand: "Cuatro Abuelas",
    product: "JUGO DE MAGUEY CON ALOE VERA",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "ALOE VERA · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Aloe Vera",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/cuatro-abuelas/vs-jugo-pet-aloe-vera-1l-mejorada.jpg",
    kitImage:
      "/assets/cuatro-abuelas/productos/vs-jugo-pet-aloe-vera-1l.png",
  },

  {
    id: "ca-jugo-tatemado-11-plantas-1l",
    sku: "CA-TATEMADO-11-PLANTAS",
    brand: "Cuatro Abuelas",
    product: "JUGO DE MAGUEY TATEMADO + 11 PLANTAS",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "EXTRACTO TATEMADO + 11 PLANTAS · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Tatemado",
    // $150 público (Diego, 2026-11-24: "los jugos 4 abuelas 150 publico"); costo igual a los demás jugos PET.
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/cuatro-abuelas/ca-jugo-tatemado-11-plantas-1l-mejorada.jpg",
    kitImage: "/assets/cuatro-abuelas/productos/ca-jugo-tatemado-11-plantas-1l.png",
  },

  {
    id: "vs-jugo-pet-arandano-1l",
    sku: "VS001-ARANDANO",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON ARÁNDANO",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "ARÁNDANO · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Arándano",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-pet-arandano-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-pet-arandano-1l.png",
  },
  {
    id: "vs-jugo-pet-puro-verde-santo-1l",
    sku: "VS001-PURO-VS",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY PURO",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "100% PURO · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Puro",
    // Versión con etiqueta Verde Santo (la de Cuatro Abuelas es otro producto).
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-pet-puro-verde-santo-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-pet-puro-verde-santo-1l.png",
  },
  {
    id: "vs-jugo-pet-nopal-verde-santo-1l",
    sku: "VS001-NOPAL-VS",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON NOPAL",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "NOPAL · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Nopal",
    // Versión con etiqueta Verde Santo (la de Cuatro Abuelas es otro producto).
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-pet-nopal-verde-santo-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-pet-nopal-verde-santo-1l.png",
  },
  {
    id: "vs-jugo-pet-aloe-vera-verde-santo-1l",
    sku: "VS001-ALOE-VS",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON ALOE VERA",
    category: "Jugo de Maguey",
    subcategory: "Jugo Pet",
    description: "ALOE VERA · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Aloe Vera",
    // Versión con etiqueta Verde Santo (la de Cuatro Abuelas es otro producto).
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 85.00,
    macro: 46.50,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-pet-aloe-vera-verde-santo-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-pet-aloe-vera-verde-santo-1l.png",
  },
  {
    id: "vs003-jugo-maguey-10-plantas-garrafon-4l",
    sku: "VS003",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY ASADO CON 10 PLANTAS",
    category: "Jugo de Maguey",
    subcategory: "Jugo Garrafón",
    description: "10 PLANTAS · GARRAFÓN PET 4 LT",
    presentation: "PET",
    variant: "Garrafón 4 L",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 199.00,
    unitPrice: 199.00,
    mayoreo: 449.00,
    mostrador: 449.00,
    digital: 449.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs003-jugo-maguey-10-plantas-garrafon-4l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs003-jugo-maguey-10-plantas-garrafon-4l.png",
  },

  // =========================================================
  // VERDE SANTO · JUGO DE MAGUEY CRISTAL 1 L
  // =========================================================

  {
    id: "vs-jugo-cristal-puro-1l",
    sku: "VS002-PURO",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY PURO",
    category: "Jugo de Maguey",
    subcategory: "Jugo Cristal",
    description: "100% PURO · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Puro",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 120.00,
    macro: 65.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042220/myyd4aovnjmukqug8rdi_lv2dyt.webp",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-cristal-puro-1l.png",
  },

  {
    id: "vs-jugo-cristal-10-plantas-1l",
    sku: "VS002-10PLANTAS",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY 10 PLANTAS",
    category: "Jugo de Maguey",
    subcategory: "Jugo Cristal",
    description: "10 PLANTAS · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "10 Plantas",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 120.00,
    macro: 65.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042234/i4bxjalokkhkdg03xxru_jggodc.webp",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-cristal-10-plantas-1l.png",
  },

  {
    id: "vs-jugo-cristal-granada-1l",
    sku: "VS002-GRANADA",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON GRANADA",
    category: "Jugo de Maguey",
    subcategory: "Jugo Cristal",
    description: "GRANADA · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Granada",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 120.00,
    macro: 65.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042258/ilg956vezqaoylot1gq8_xhutgy.webp",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-cristal-granada-1l.png",
  },

  {
    id: "vs-jugo-cristal-muerdago-1l",
    sku: "VS002-MUERDAGO",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON MUÉRDAGO",
    category: "Jugo de Maguey",
    subcategory: "Jugo Cristal",
    description: "MUÉRDAGO · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Muérdago",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 120.00,
    macro: 65.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042205/hn4bk9egahm5qvbl6xdq_bdetcc.webp",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-cristal-muerdago-1l.png",
  },

  {
    id: "vs-jugo-cristal-cardo-mariano-1l",
    sku: "VS002-CARDOMARIANO",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON CARDO MARIANO",
    category: "Jugo de Maguey",
    subcategory: "Jugo Cristal",
    description: "CARDO MARIANO · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Cardo Mariano",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 120.00,
    macro: 65.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042257/hncphkgij865hownh2o6_klfxwx.webp",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-cristal-cardo-mariano-1l.png",
  },

  {
    id: "vs-jugo-cristal-curcuma-1l",
    sku: "VS002-CURCUMA",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON CÚRCUMA",
    category: "Jugo de Maguey",
    subcategory: "Jugo Cristal",
    description: "CÚRCUMA · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Cúrcuma",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 120.00,
    macro: 65.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042221/cysnieaddubeziwugybd_cixcwy.webp",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-cristal-curcuma-1l.png",
  },

  {
    id: "vs-jugo-cristal-clorofila-1l",
    sku: "VS002-CLOROFILA",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON CLOROFILA",
    category: "Jugo de Maguey",
    subcategory: "Jugo Cristal",
    description: "CLOROFILA · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Clorofila",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 120.00,
    macro: 65.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042255/u2dsearu3vpi5cactnyv_l9d3fd.webp",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-cristal-clorofila-1l.png",
  },

  {
    id: "vs-jugo-cristal-nopal-1l",
    sku: "VS002-NOPAL",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON NOPAL",
    category: "Jugo de Maguey",
    subcategory: "Jugo Cristal",
    description: "NOPAL · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Nopal",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 120.00,
    macro: 65.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042253/re9z23wcrccekordldvc_hq7xh6.webp",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-cristal-nopal-1l.png",
  },

  {
    id: "vs-jugo-cristal-aloe-vera-1l",
    sku: "VS002-ALOEVERA",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON ALOE VERA",
    category: "Jugo de Maguey",
    subcategory: "Jugo Cristal",
    description: "ALOE VERA · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Aloe Vera",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 120.00,
    macro: 65.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042239/yotlvuhzhqsokupvmycp_r7wqeq.webp",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-cristal-aloe-vera-1l.png",
  },

  {
    id: "vs-jugo-cristal-arandano-1l",
    sku: "VS002-ARANDANO",
    brand: "Verde Santo",
    product: "JUGO DE MAGUEY CON ARÁNDANO",
    category: "Jugo de Maguey",
    subcategory: "Jugo Cristal",
    description: "ARÁNDANO · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Arándano",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 120.00,
    macro: 65.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042169/rzq1pfosy8bebvwprqee_hytyvf.webp",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-cristal-arandano-1l.png",
  },
  {
    id: "vs-jugo-monares-original-1l",
    sku: "VS-MONARES-ORIGINAL-1L",
    // Marca Monares, no Verde Santo (Diego, 2026-11-30). En almacén les dicen "panalito".
    brand: "Monares",
    product: "JUGO DE MAGUEY ORIGINAL",
    busqueda: "monares original panalito",
    category: "Jugo de Maguey",
    subcategory: "Jugo Monares",
    description: "ORIGINAL · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Original",
    price: 0,
    unitPrice: 0,
    mayoreo: 0,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-monares-original-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-monares-original-1l.png",
  },
  {
    id: "vs-jugo-monares-11-plantas-1l",
    sku: "VS-MONARES-10-PLANTAS-1L",
    // Marca Monares, no Verde Santo; la etiqueta lista 10 plantas (Diego, 2026-11-30).
    brand: "Monares",
    product: "JUGO DE MAGUEY CON 10 PLANTAS",
    busqueda: "monares 10 plantas 11 plantas panalito",
    category: "Jugo de Maguey",
    subcategory: "Jugo Monares",
    description: "10 PLANTAS · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "10 Plantas",
    price: 0,
    unitPrice: 0,
    mayoreo: 0,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-monares-11-plantas-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-monares-11-plantas-1l.png",
  },

  // GOLDEN MILK
  {
    id: "vs010-golden-milk-500g",
    sku: "VS010",
    brand: "Verde Santo",
    product: "GOLDEN MILK",
    category: "Golden Milk",
    subcategory: "Golden Milk",
    description: "LECHE DORADA EN POLVO · 500 GR",
    presentation: "500 GR",
    variant: "500 g",
    price: 169.00,
    unitPrice: 169.00,
    mayoreo: 225.00,
    mostrador: 299.00,
    digital: 299.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs010-golden-milk-500g-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs010-golden-milk-500g.png",
  },
  {
    id: "vs011-golden-milk-1kg",
    sku: "VS011",
    brand: "Verde Santo",
    product: "GOLDEN MILK",
    category: "Golden Milk",
    subcategory: "Golden Milk",
    description: "LECHE DORADA EN POLVO · 1 KG",
    presentation: "1 KG",
    variant: "1 kg",
    price: 254.00,
    unitPrice: 254.00,
    mayoreo: 310.00,
    mostrador: 399.00,
    digital: 399.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs011-golden-milk-1kg-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs011-golden-milk-1kg.png",
  },
  {
    id: "vs-golden-milk-250g",
    sku: "VS-GOLDEN-250",
    brand: "Verde Santo",
    product: "GOLDEN MILK",
    category: "Golden Milk",
    subcategory: "Golden Milk",
    description: "LECHE DORADA EN POLVO · 250 GR",
    presentation: "250 GR",
    variant: "250 g",
    // Precios de la lista Verde Santo DIC26 (costo = macro, mayoreo = distribuidor).
    price: 75.00,
    unitPrice: 75.00,
    mayoreo: 119.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-golden-milk-250g-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-golden-milk-250g.png",
  },
  {
    id: "vs-golden-milk-bolsa-chica",
    sku: "VS-GOLDEN-CHICA",
    brand: "Verde Santo",
    product: "GOLDEN MILK",
    category: "Golden Milk",
    subcategory: "Golden Milk",
    description: "LECHE DORADA EN POLVO · BOLSA CHICA",
    presentation: "BOLSA CHICA",
    variant: "Bolsa chica",
    // Sin precio en la lista NOV26: queda oculto (costo 0) hasta que Diego dé costo y precio. Falta también el contenido.
    price: 0.00,
    unitPrice: 0.00,
    mayoreo: 0.00,
    mostrador: 0.00,
    digital: 0.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-golden-milk-bolsa-chica-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-golden-milk-bolsa-chica.png",
    kitVolumenMl: 120,
  },

  // GREEN MULTIPOLISH
  {
    id: "vs006-green-multipolish-250ml",
    sku: "VS006",
    brand: "Verde Santo",
    product: "GREEN MULTIPOLISH",
    category: "Green Multipolish",
    subcategory: "Green Multipolish",
    description: "LIMPIADOR MULTISUPERFICIES · 250 ML",
    presentation: "250 ML",
    variant: "250 ml",
    price: 58.00,
    unitPrice: 58.00,
    mayoreo: 80.00,
    mostrador: 120.00,
    digital: 120.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042149/efha53inlwjrkwzv5lem_xxtobk.webp",
    kitImage:
      "/assets/verde-santo/productos/vs006-green-multipolish-250ml.png",
  },
  {
    id: "vs007-green-multipolish-500ml",
    sku: "VS007",
    brand: "Verde Santo",
    product: "GREEN MULTIPOLISH",
    category: "Green Multipolish",
    subcategory: "Green Multipolish",
    description: "LIMPIADOR MULTISUPERFICIES · 500 ML",
    presentation: "500 ML",
    variant: "500 ml",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 120.00,
    mostrador: 180.00,
    digital: 180.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042151/tkzyhibrdlskqv61ejod_o8ebwb.webp",
    kitImage:
      "/assets/verde-santo/productos/vs007-green-multipolish-500ml.png",
  },
  {
    id: "vs008-green-multipolish-1l",
    sku: "VS008",
    brand: "Verde Santo",
    product: "GREEN MULTIPOLISH",
    category: "Green Multipolish",
    subcategory: "Green Multipolish",
    description: "LIMPIADOR MULTISUPERFICIES · 1 LT",
    presentation: "1 LT",
    variant: "1 L",
    price: 138.00,
    unitPrice: 138.00,
    mayoreo: 200.00,
    mostrador: 299.00,
    digital: 299.00,
    image:
      "https://res.cloudinary.com/dhldooapx/image/upload/f_auto,q_auto,w_400/v1746042163/q1tftcwmafsc9o4xinay_a2fq0c.webp",
    kitImage:
      "/assets/verde-santo/productos/vs008-green-multipolish-1l.png",
  },
  {
    id: "vs009-green-multipolish-4l",
    sku: "VS009",
    brand: "Verde Santo",
    product: "GREEN MULTIPOLISH",
    category: "Green Multipolish",
    subcategory: "Green Multipolish",
    description: "LIMPIADOR MULTISUPERFICIES · 4 LT",
    presentation: "4 LT",
    variant: "4 L",
    price: 475.00,
    unitPrice: 475.00,
    mayoreo: 680.00,
    mostrador: 997.00,
    digital: 997.00,
    // Foto de Diego (2026-12-01): cubeta; la etiqueta del mockup dice 1L.
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs009-green-multipolish-4l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs009-green-multipolish-4l.png",
  },

  // VINAGRE DE MANZANA
  {
    id: "vs003-vinagre-manzana-pet-1l",
    sku: "VS003",
    brand: "Cuatro Abuelas",
    product: "VINAGRE DE MANZANA",
    category: "Vinagre de Manzana",
    subcategory: "Vinagre Pet",
    description: "CON MADRE · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Pet 1 L",
    price: 53.00,
    unitPrice: 53.00,
    mayoreo: 95.00,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/cuatro-abuelas/vs003-vinagre-manzana-pet-1l-mejorada.jpg",
    kitImage:
      "/assets/cuatro-abuelas/productos/vs003-vinagre-manzana-pet-1l.png",
  },
  {
    id: "vs004-vinagre-manzana-cristal-1l",
    sku: "VS004",
    brand: "Verde Santo",
    product: "VINAGRE DE MANZANA",
    category: "Vinagre de Manzana",
    subcategory: "Vinagre Cristal",
    description: "CON MADRE · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Cristal 1 L",
    price: 65.00,
    unitPrice: 65.00,
    mayoreo: 120.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs004-vinagre-manzana-cristal-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs004-vinagre-manzana-cristal-1l.png",
  },
  {
    id: "vs-vinagre-manzana-pet-2l",
    sku: "VS-VINAGRE-2L",
    brand: "Verde Santo",
    product: "VINAGRE DE MANZANA",
    category: "Vinagre de Manzana",
    subcategory: "Vinagre 2L",
    description: "CON MADRE · BOTELLA PET 2 LT",
    presentation: "PET",
    variant: "Pet 2 L",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 90.00,
    unitPrice: 90.00,
    mayoreo: 199.00,
    mostrador: 200.00,
    digital: 200.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-vinagre-manzana-pet-2l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-vinagre-manzana-pet-2l.png",
  },
  {
    id: "vs004-vinagre-manzana-pet-verde-santo-1l",
    sku: "VS004-PET",
    brand: "Verde Santo",
    product: "VINAGRE DE MANZANA",
    category: "Vinagre de Manzana",
    subcategory: "Vinagre Pet",
    description: "CON MADRE · BOTELLA PET 1 LT",
    presentation: "PET",
    variant: "Pet 1 L",
    // Versión con etiqueta Verde Santo. Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 53.00,
    unitPrice: 53.00,
    mayoreo: 150.00,
    mostrador: 150.00,
    digital: 150.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs004-vinagre-manzana-pet-verde-santo-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs004-vinagre-manzana-pet-verde-santo-1l.png",
  },
  {
    id: "vs006-vinagre-sidra-manzana-cristal-1l",
    sku: "VS006",
    brand: "Verde Santo",
    product: "VINAGRE DE SIDRA DE MANZANA ORGÁNICO",
    category: "Vinagre de Sidra",
    subcategory: "Vinagre de Sidra",
    description: "CON CULTIVO MADRE · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Manzana",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 75.00,
    unitPrice: 75.00,
    mayoreo: 199.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs006-vinagre-sidra-manzana-cristal-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs006-vinagre-sidra-manzana-cristal-1l.png",
  },
  {
    id: "vs007-vinagre-sidra-arandano-cristal-1l",
    sku: "VS007",
    brand: "Verde Santo",
    product: "VINAGRE DE SIDRA DE ARÁNDANO ORGÁNICO",
    category: "Vinagre de Sidra",
    subcategory: "Vinagre de Sidra",
    description: "CON CULTIVO MADRE · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Arándano",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 75.00,
    unitPrice: 75.00,
    mayoreo: 199.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs007-vinagre-sidra-arandano-cristal-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs007-vinagre-sidra-arandano-cristal-1l.png",
  },
  {
    id: "vs008-vinagre-sidra-pina-cristal-1l",
    sku: "VS008",
    brand: "Verde Santo",
    product: "VINAGRE DE SIDRA DE PIÑA ORGÁNICO",
    category: "Vinagre de Sidra",
    subcategory: "Vinagre de Sidra",
    description: "CON CULTIVO MADRE · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Piña",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 75.00,
    unitPrice: 75.00,
    mayoreo: 199.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs008-vinagre-sidra-pina-cristal-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs008-vinagre-sidra-pina-cristal-1l.png",
  },
  {
    id: "vs029-capsulas-vinagre-manzana-60",
    sku: "VS029",
    brand: "Verde Santo",
    product: "CÁPSULAS DE VINAGRE DE MANZANA",
    category: "Suplementos",
    subcategory: "Cápsulas",
    description: "SUPLEMENTO ALIMENTICIO · FRASCO 60 CÁPSULAS",
    presentation: "Frasco",
    variant: "60 cápsulas",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 59.00,
    unitPrice: 59.00,
    mayoreo: 199.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs029-capsulas-vinagre-manzana-60-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs029-capsulas-vinagre-manzana-60.png",
    kitVolumenMl: 150,
  },
  {
    id: "vs-curcuma-capsulas-60",
    sku: "VS-CURCUMA-60",
    brand: "Verde Santo",
    product: "CÚRCUMA 100%",
    category: "Suplementos",
    subcategory: "Cápsulas",
    description: "SUPLEMENTO ALIMENTICIO · FRASCO 60 CÁPSULAS",
    presentation: "Frasco",
    variant: "60 cápsulas",
    // Precios de la lista Verde Santo DIC26 (costo = macro, mayoreo = distribuidor).
    price: 59.00,
    unitPrice: 59.00,
    mayoreo: 99.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-curcuma-capsulas-60-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-curcuma-capsulas-60.png",
    kitVolumenMl: 150,
  },

  // MIEL DE AGAVE
  {
    id: "vs005-miel-agave-cristal-1370kg",
    sku: "VS005",
    brand: "Verde Santo",
    product: "MIEL DE AGAVE",
    category: "Miel de Agave",
    subcategory: "Miel de Agave",
    description: "MIEL ORGÁNICA · BOTELLA DE CRISTAL 1.370 KG",
    presentation: "Cristal",
    variant: "1.370 kg",
    price: 148.00,
    unitPrice: 148.00,
    mayoreo: 220.00,
    mostrador: 299.00,
    digital: 299.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs005-miel-agave-cristal-1370kg-mejorada.jpg",
    // 1.370 kg de miel caben en una botella de 1 L.
    kitVolumenMl: 1000,
    kitImage:
      "/assets/verde-santo/productos/vs005-miel-agave-cristal-1370kg.png",
  },
  {
    id: "vs-miel-cana-1l",
    sku: "VS-MIEL-CANA-1L",
    brand: "Verde Santo",
    product: "MIEL DE CAÑA",
    category: "Miel de Caña",
    subcategory: "Miel de Caña",
    description: "JARABE DE PILONCILLO BLACKSTRAP · BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "1 L",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 299.00,
    mostrador: 299.00,
    digital: 299.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-miel-cana-1l-mejorada.jpg",
    kitImage: "/assets/verde-santo/productos/vs-miel-cana-1l.png",
    // Misma botella que la Miel de Agave.
    kitVolumenMl: 1000,
  },

  // INULINA DE AGAVE
  {
    id: "vs012-inulina-agave-250g",
    sku: "VS012",
    brand: "Verde Santo",
    product: "INULINA DE AGAVE",
    category: "Inulina de Agave",
    subcategory: "Inulina de Agave",
    description: "PREBIÓTICO EN POLVO · 250 GR",
    presentation: "250 GR",
    variant: "250 g",
    price: 138.00,
    unitPrice: 138.00,
    mayoreo: 200.00,
    mostrador: 299.00,
    digital: 299.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs012-inulina-agave-250g-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs012-inulina-agave-250g.png",
  },

  // ACEITE DE ORÉGANO
  {
    id: "vs013-aceite-oregano-30ml",
    sku: "VS013",
    brand: "Verde Santo",
    product: "ACEITE DE ORÉGANO",
    category: "Aceite de Orégano",
    subcategory: "Aceite de Orégano",
    description: "ACEITE NATURAL · 30 ML",
    presentation: "30 ML",
    variant: "30 ml",
    price: 79.50,
    unitPrice: 79.50,
    mayoreo: 170.00,
    mostrador: 299.00,
    digital: 299.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs013-aceite-oregano-30ml-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs013-aceite-oregano-30ml.png",
  },
  {
    id: "vs014-aceite-oregano-250ml",
    sku: "VS014",
    brand: "Verde Santo",
    product: "ACEITE DE ORÉGANO",
    category: "Aceite de Orégano",
    subcategory: "Aceite de Orégano",
    description: "ACEITE NATURAL · 250 ML",
    presentation: "250 ML",
    variant: "250 ml",
    price: 210.00,
    unitPrice: 210.00,
    mayoreo: 450.00,
    mostrador: 999.00,
    digital: 999.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs014-aceite-oregano-250ml-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs014-aceite-oregano-250ml.png",
  },
  {
    id: "vs015-aceite-oregano-500ml",
    sku: "VS015",
    brand: "Verde Santo",
    product: "ACEITE DE ORÉGANO",
    category: "Aceite de Orégano",
    subcategory: "Aceite de Orégano",
    description: "ACEITE NATURAL · 500 ML",
    presentation: "500 ML",
    variant: "500 ml",
    price: 420.00,
    unitPrice: 420.00,
    mayoreo: 950.00,
    mostrador: 1799.00,
    digital: 1799.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs015-aceite-oregano-500ml-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs015-aceite-oregano-500ml.png",
  },
  {
    id: "vs016-aceite-oregano-1l",
    sku: "VS016",
    brand: "Verde Santo",
    product: "ACEITE DE ORÉGANO",
    category: "Aceite de Orégano",
    subcategory: "Aceite de Orégano",
    description: "ACEITE NATURAL · 1 LT",
    presentation: "1 LT",
    variant: "1 L",
    price: 790.00,
    unitPrice: 790.00,
    mayoreo: 1690.00,
    mostrador: 3199.00,
    digital: 3199.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs016-aceite-oregano-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs016-aceite-oregano-1l.png",
  },

  // JUGOS ORGÁNICOS
  {
    id: "vs021-jugo-arandano-organico-cristal-1l",
    sku: "VS021",
    brand: "Verde Santo",
    product: "JUGO DE ARÁNDANO ORGÁNICO",
    category: "Jugo Orgánico",
    subcategory: "Jugo de Arándano",
    description: "BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Arándano",
    price: 140.00,
    unitPrice: 140.00,
    mayoreo: 195.00,
    mostrador: 299.00,
    digital: 299.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs021-jugo-arandano-organico-cristal-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs021-jugo-arandano-organico-cristal-1l.png",
  },
  {
    id: "vs025-jugo-noni-organico-cristal-1l",
    sku: "VS025",
    brand: "Verde Santo",
    product: "JUGO DE NONI ORGÁNICO",
    category: "Jugo Orgánico",
    subcategory: "Jugo de Noni",
    description: "BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Noni",
    price: 210.00,
    unitPrice: 210.00,
    mayoreo: 210.00,
    mostrador: 349.00,
    digital: 349.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs025-jugo-noni-organico-cristal-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs025-jugo-noni-organico-cristal-1l.png",
  },
  {
    id: "vs-jugo-guanabana-organico-1l",
    sku: "VS-GUANABANA-1L",
    brand: "Verde Santo",
    product: "JUGO DE GUANÁBANA ORGÁNICO",
    category: "Jugo Orgánico",
    subcategory: "Jugo de Guanábana",
    description: "BOTELLA 1 LT",
    presentation: "1 LT",
    variant: "Guanábana",
    price: 0,
    unitPrice: 0,
    mayoreo: 0,
    mostrador: 299.00,
    digital: 299.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-jugo-guanabana-organico-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-jugo-guanabana-organico-1l.png",
  },
  {
    id: "vs034-jugo-aloe-vera-organico-cristal-1l",
    sku: "VS034",
    brand: "Verde Santo",
    product: "JUGO DE ALOE VERA ORGÁNICO",
    category: "Jugo Orgánico",
    subcategory: "Jugo de Aloe Vera",
    description: "BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Aloe Vera",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 299.00,
    mostrador: 299.00,
    digital: 299.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs034-jugo-aloe-vera-organico-cristal-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs034-jugo-aloe-vera-organico-cristal-1l.png",
  },
  {
    id: "vs041-prostaverde-cristal-1l",
    sku: "VS041",
    brand: "Verde Santo",
    product: "PROSTAVERDE",
    category: "Jugo Orgánico",
    subcategory: "Prostaverde",
    description: "BOTELLA DE CRISTAL 1 LT",
    presentation: "Cristal",
    variant: "Prostaverde",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 299.00,
    mostrador: 299.00,
    digital: 299.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs041-prostaverde-cristal-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs041-prostaverde-cristal-1l.png",
  },

  // ALIMENTO PARA COLIBRÍ
  {
    id: "vs-nectar-colibri-1l",
    sku: "VS-COLIBRI-1L",
    brand: "Verde Santo",
    product: "NÉCTAR PARA COLIBRÍ",
    category: "Alimento Mascotas",
    subcategory: "Colibrí",
    description: "ALIMENTO LÍQUIDO · 1 LT",
    presentation: "1 LT",
    variant: "1 L",
    price: 0,
    unitPrice: 0,
    mayoreo: 0,
    mostrador: 89.00,
    digital: 89.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-nectar-colibri-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-nectar-colibri-1l.png",
  },
  {
    id: "vs-nectar-colibri-4l",
    sku: "VS-COLIBRI-4L",
    brand: "Verde Santo",
    product: "NÉCTAR PARA COLIBRÍ",
    category: "Alimento Mascotas",
    subcategory: "Colibrí",
    description: "ALIMENTO LÍQUIDO · 4 LT",
    presentation: "4 LT",
    variant: "4 L",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    price: 98.00,
    unitPrice: 98.00,
    mayoreo: 169.00,
    mostrador: 249.00,
    digital: 249.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-nectar-colibri-4l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-nectar-colibri-4l.png",
  },

  // BEBIDAS EN GARRAFA
  {
    id: "vs-bebida-sabila-1l",
    sku: "VS-SABILA-1L",
    brand: "Verde Santo",
    product: "JUGO DE SÁBILA",
    category: "Bebida Garrafa",
    subcategory: "Sábila",
    description: "BEBIDA EN GARRAFA · 1 LT",
    presentation: "1 LT",
    variant: "Sábila",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    // Lista DIC26: $99 público (antes $199, Diego 2026-11-24: "los de galonsito 199").
    price: 45.00,
    unitPrice: 45.00,
    mayoreo: 45.00,
    mostrador: 99.00,
    digital: 99.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-bebida-sabila-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-bebida-sabila-1l.png",
  },
  {
    id: "vs-bebida-sabila-nopal-1l",
    sku: "VS-SABILA-NOPAL-1L",
    brand: "Verde Santo",
    product: "JUGO DE SÁBILA Y NOPAL",
    category: "Bebida Garrafa",
    subcategory: "Sábila y Nopal",
    description: "BEBIDA EN GARRAFA · 1 LT",
    presentation: "1 LT",
    variant: "Sábila y Nopal",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    // Lista DIC26: $99 público (antes $199, Diego 2026-11-24: "los de galonsito 199").
    price: 45.00,
    unitPrice: 45.00,
    mayoreo: 45.00,
    mostrador: 99.00,
    digital: 99.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-bebida-sabila-nopal-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-bebida-sabila-nopal-1l.png",
  },
  {
    id: "vs-bebida-sabila-nopal-cuachalalate-1l",
    sku: "VS-SABILA-NOPAL-CUACHALALATE-1L",
    brand: "Verde Santo",
    product: "JUGO DE SÁBILA, NOPAL Y CUACHALALATE",
    category: "Bebida Garrafa",
    subcategory: "Sábila, Nopal y Cuachalalate",
    description: "BEBIDA EN GARRAFA · 1 LT",
    presentation: "1 LT",
    variant: "Sábila, Nopal y Cuachalalate",
    // Costo = Macro de la lista Verde Santo NOV26 de Diego; Mayoreo = Digital hasta que Diego lo dé.
    // Lista DIC26: $99 público (antes $199, Diego 2026-11-24: "los de galonsito 199").
    price: 45.00,
    unitPrice: 45.00,
    mayoreo: 45.00,
    mostrador: 99.00,
    digital: 99.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/verde-santo/vs-bebida-sabila-nopal-cuachalalate-1l-mejorada.jpg",
    kitImage:
      "/assets/verde-santo/productos/vs-bebida-sabila-nopal-cuachalalate-1l.png",
  },

  // AGREGADOS DE LA LISTA DIC26
  {
    id: "vs-plata-coloidal-500ml",
    sku: "VS-PLATA-COLOIDAL-500",
    brand: "Verde Santo",
    product: "PLATA COLOIDAL",
    category: "Suplementos",
    subcategory: "Plata Coloidal",
    description: "500 ML",
    presentation: "500 ML",
    variant: "500 ML",
    // Lista Verde Santo DIC26 (Diego, 2026-12-18): costo = Macro, Mayoreo = Distribuidor.
    price: 132.00,
    unitPrice: 132.00,
    mayoreo: 175.00,
    mostrador: 250.00,
    digital: 250.00,
    // Foto de Diego (2026-12-29).
    image: "/assets/verde-santo/catalogo/vs-plata-coloidal-500ml.webp",
    kitImage: "/assets/verde-santo/productos/vs-plata-coloidal-500ml.png",
  },
  {
    id: "vs-capsulas-jugo-maguey-60",
    sku: "VS-CAPSULAS-MAGUEY-60",
    brand: "Verde Santo",
    product: "CÁPSULAS DE JUGO DE MAGUEY",
    category: "Suplementos",
    subcategory: "Cápsulas De Jugo De Maguey",
    description: "SUPLEMENTO ALIMENTICIO · FRASCO 60 CÁPSULAS",
    presentation: "60 PZA",
    variant: "60 PZA",
    // Lista Verde Santo DIC26 (Diego, 2026-12-18): costo = Macro, Mayoreo = Distribuidor.
    price: 59.00,
    unitPrice: 59.00,
    mayoreo: 99.00,
    mostrador: 199.00,
    digital: 199.00,
    // Foto de Diego (2026-12-29).
    image: "/assets/verde-santo/catalogo/vs-capsulas-jugo-maguey-60.webp",
    kitImage: "/assets/verde-santo/productos/vs-capsulas-jugo-maguey-60.png",
    // Mismo frasco que las cápsulas de vinagre y cúrcuma (150): la foto es más ancha,
    // así que 180 lo deja a la misma altura en el kit.
    kitVolumenMl: 180,
  },
  {
    id: "vs-shampoo-extractos-5l",
    // Diego (2026-12-29): no se venden en línea; oculto del cotizador.
    oculto: true,
    sku: "VS-SHAMPOO-EXTRACTOS-5L",
    brand: "Verde Santo",
    product: "SHAMPOO EXTRACTOS VARIOS",
    category: "Cuidado Personal",
    subcategory: "Shampoo Extractos Varios",
    description: "5 LT",
    presentation: "5 LT",
    variant: "5 LT",
    // Lista Verde Santo DIC26 (Diego, 2026-12-18): costo = Macro, Mayoreo = Distribuidor. Sin foto todavía.
    price: 190.00,
    unitPrice: 190.00,
    mayoreo: 250.00,
    mostrador: 399.00,
    digital: 399.00,
    image: "",
  },
  {
    id: "vs-gel-ajo-negro-130g",
    sku: "VS-GEL-AJO-NEGRO-130",
    brand: "Verde Santo",
    product: "GEL DE AJO NEGRO",
    category: "Cuidado Personal",
    subcategory: "Gel De Ajo Negro",
    description: "130 GR",
    presentation: "130 GR",
    variant: "130 GR",
    // Lista Verde Santo DIC26 (Diego, 2026-12-18): costo = Macro, Mayoreo = Distribuidor.
    price: 39.90,
    unitPrice: 39.90,
    mayoreo: 39.90,
    mostrador: 90.00,
    digital: 90.00,
    // Foto de Diego (2026-12-29).
    image: "/assets/verde-santo/catalogo/vs-gel-ajo-negro-130g.webp",
    kitImage: "/assets/verde-santo/productos/vs-gel-ajo-negro-130g.png",
  },
  {
    id: "vs-pomada-manzana-250g",
    sku: "VS-POMADA-MANZANA-250",
    brand: "Verde Santo",
    product: "POMADA DE MANZANA",
    category: "Cuidado Personal",
    subcategory: "Pomada De Manzana",
    description: "250 GR",
    presentation: "250 GR",
    variant: "250 GR",
    // Lista Verde Santo DIC26 (Diego, 2026-12-18): costo = Macro, Mayoreo = Distribuidor.
    price: 39.90,
    unitPrice: 39.90,
    mayoreo: 39.90,
    mostrador: 90.00,
    digital: 90.00,
    // Foto de Diego (2026-12-29).
    image: "/assets/verde-santo/catalogo/vs-pomada-manzana-250g.webp",
    kitImage: "/assets/verde-santo/productos/vs-pomada-manzana-250g.png",
  },
  {
    id: "vs-gel-reductivo-250g",
    // Diego (2026-12-29): no se venden en línea; oculto del cotizador.
    oculto: true,
    sku: "VS-GEL-REDUCTIVO-250",
    brand: "Verde Santo",
    product: "GEL REDUCTIVO",
    category: "Cuidado Personal",
    subcategory: "Gel Reductivo",
    description: "250 GR",
    presentation: "250 GR",
    variant: "250 GR",
    // Lista Verde Santo DIC26 (Diego, 2026-12-18): costo = Macro, Mayoreo = Distribuidor. Sin foto todavía.
    price: 39.90,
    unitPrice: 39.90,
    mayoreo: 39.90,
    mostrador: 90.00,
    digital: 90.00,
    image: "",
  },
  {
    id: "vs-shampoo-vinagre-500ml",
    // Diego (2026-12-29): no se venden en línea; oculto del cotizador.
    oculto: true,
    sku: "VS-SHAMPOO-VINAGRE-500",
    brand: "Verde Santo",
    product: "SHAMPOO DE VINAGRE",
    category: "Cuidado Personal",
    subcategory: "Shampoo De Vinagre",
    description: "500 ML",
    presentation: "500 ML",
    variant: "500 ML",
    // Lista Verde Santo DIC26 (Diego, 2026-12-18): costo = Macro, Mayoreo = Distribuidor. Sin foto todavía.
    price: 39.90,
    unitPrice: 39.90,
    mayoreo: 39.90,
    mostrador: 79.00,
    digital: 79.00,
    image: "",
  },

  // OZ AUTOMOTRIZ (fotos de Diego, 2026-11-24)
  // APC Citrus Neutro: antes estaba duplicado en Magno Clean y OZ (Diego, 2026-12-09).
  // Quedan los datos de Magno Clean bajo OZ. Mayoreo = costo × 1.5, lo que ya mostraba como Magno.
  { brand: "OZ Automotriz", product: "APC CITRUS NEUTRO", category: "OZ Automotriz", code: "APCCN1", kitImage: "/assets/magno-clean/productos/apccn1.png", description: "1 LT", price: 119.40, unitPrice: 119.40, mayoreo: 179.10, mostrador: 239.00, digital: 239.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869244/487a0916d56527e2c9c5522c78df6ecf428f4743c6c041f28de1be93d65c831d_iquhox.webp"},
  { brand: "OZ Automotriz", product: "APC CITRUS NEUTRO", category: "OZ Automotriz", code: "APCCNG", kitImage: "/assets/magno-clean/productos/apccng.png", description: "3.78 L", price: 239.40, unitPrice: 239.40, mayoreo: 359.10, mostrador: 449.00, digital: 449.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869248/34d48e02a079835d5d261080e6beb12b4a4adc6aeb4a845d859eadd1a932a17e_xwigne.webp"},
  { brand: "OZ Automotriz", product: "APC CITRUS NEUTRO", category: "OZ Automotriz", code: "APCCN5", kitImage: "/assets/magno-clean/productos/apccn5.png", description: "5 LTS", price: 299.40, unitPrice: 299.40, mayoreo: 449.10, mostrador: 569.00, digital: 569.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869241/42e74e7e28ece09162144da627b7deb365a5c3db1da79b2fe66963cea89f832b_w7xi4d.webp"},
  { brand: "OZ Automotriz", product: "APC CITRUS NEUTRO", category: "OZ Automotriz", code: "APCCN20", kitImage: "/assets/magno-clean/productos/apccn20.png", description: "20 LTS", price: 959.40, unitPrice: 959.40, mayoreo: 1439.10, mostrador: 1759.00, digital: 1759.00 , image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/v1784869251/69c5aef7c61bc67b4dc30c4f8321c6399ac78681cb402e5aad6337d14388faa2_sdsuxt.webp"},
  {
    id: "oz-gel-dark-250ml",
    sku: "OZ-GEL-DARK-250",
    brand: "OZ Automotriz",
    product: "GEL DARK",
    category: "OZ Automotriz",
    description: "GEL PARA LLANTAS Y VINIL · FRASCO 250 ML",
    variant: "250 ml",
    // $95 público (Diego, 2026-12-02). Costo y Mayoreo = Digital hasta que Diego los dé.
    price: 95.00,
    unitPrice: 95.00,
    mayoreo: 95.00,
    mostrador: 95.00,
    digital: 95.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/oz-automotriz/oz-gel-dark-250ml-mejorada.jpg",
    kitImage: "/assets/oz-automotriz/productos/oz-gel-dark-250ml.png",
  },
  {
    id: "oz-pintura-llantas-lata",
    sku: "OZ-PINTURA-LLANTAS",
    brand: "OZ Automotriz",
    product: "PINTURA PARA LLANTAS PROFESIONAL",
    category: "OZ Automotriz",
    description: "ACABADO INTENSO · LATA",
    variant: "Lata",
    // $199 público (Diego, 2026-11-24). Costo y Mayoreo = Digital hasta que Diego los dé.
    price: 199.00,
    unitPrice: 199.00,
    mayoreo: 199.00,
    mostrador: 199.00,
    digital: 199.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/oz-automotriz/oz-pintura-llantas-lata.png",
    kitImage: "/assets/oz-automotriz/productos/oz-pintura-llantas-lata.png",
  },
  {
    id: "oz-negro-absoluto-180g",
    sku: "OZ-NEGRO-ABSOLUTO-180",
    brand: "OZ Automotriz",
    product: "NEGRO ABSOLUTO RESTAURADOR",
    category: "OZ Automotriz",
    description: "RENOVADOR DE PLÁSTICOS, GOMAS, LLANTAS Y HULES · FRASCO 180 GR",
    variant: "180 g",
    // $89 público (Diego, 2026-11-24: "89 el oz 150 g"; la etiqueta dice 180 g). Costo y Mayoreo = Digital hasta que Diego los dé.
    price: 89.00,
    unitPrice: 89.00,
    mayoreo: 89.00,
    mostrador: 89.00,
    digital: 89.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/oz-automotriz/oz-negro-absoluto-180g-mejorada.jpg",
    kitImage: "/assets/oz-automotriz/productos/oz-negro-absoluto-180g.png",
  },

  // RETOKCAR · Esmalte retocador automotriz 15 ml.
  // price = costo; Mayoreo por pieza; Digital = Mostrador = precio público.
  // Nombre del color como sale en la página de colores de RetoKcar
  // (dtup-retocadores-zach.netlify.app) y, entre paréntesis, el color en
  // español; en la descripción, después del tamaño, el código de color del
  // inventario de Diego y la referencia VS de la página. Los códigos que no
  // se encontraron en esa página conservan el nombre en español. `busqueda`
  // guarda el nombre anterior para que el buscador los siga encontrando así.
  {
    id: "retokcar-honda-plata-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR HONDA URBAN GRAY (GRIS)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO NH912P · REF. VS5",
    busqueda: "ESMALTE RETOCADOR HONDA PLATA · GRIS URBAN GRAY NH912P",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-honda-plata-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-honda-plata-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-honda-plata-15ml.png",
  },
  {
    id: "retokcar-honda-rojo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR HONDA MILANO RED (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO R81 · REF. VS3",
    busqueda: "ESMALTE RETOCADOR HONDA ROJO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-honda-rojo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-honda-rojo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-honda-rojo-15ml.png",
  },
  {
    id: "retokcar-honda-blanco-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR HONDA WHITE ORCHID (BLANCO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO NH788 · REF. VS2",
    busqueda: "ESMALTE RETOCADOR HONDA BLANCO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-honda-blanco-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-honda-blanco-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-honda-blanco-15ml.png",
  },
  {
    id: "retokcar-honda-azul-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR HONDA SPORTY BLUE (AZUL)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO B593M · REF. VS6",
    busqueda: "ESMALTE RETOCADOR HONDA AZUL",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-honda-azul-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-honda-azul-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-honda-azul-15ml.png",
  },
  {
    id: "retokcar-honda-gris-oxford-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR HONDA MODERN STEEL (GRIS OXFORD)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO NH797M · REF. VS7",
    busqueda: "ESMALTE RETOCADOR HONDA GRIS OXFORD",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-honda-gris-oxford-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-honda-gris-oxford-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-honda-gris-oxford-15ml.png",
  },
  {
    id: "retokcar-nissan-naranja-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN SUNSET DRIFT PEARL (NARANJA COBRE)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO EBL",
    busqueda: "ESMALTE RETOCADOR NISSAN NARANJA COBRE EBL",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-naranja-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-naranja-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-naranja-15ml.png",
  },
  {
    id: "retokcar-nissan-plata-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN BRILLIANT SILVER (PLATA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO K23 · REF. VS4",
    busqueda: "ESMALTE RETOCADOR NISSAN PLATA",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-plata-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-plata-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-plata-15ml.png",
  },
  {
    id: "retokcar-nissan-rojo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN FORCE RED (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO NAH · REF. VS5",
    busqueda: "ESMALTE RETOCADOR NISSAN ROJO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-rojo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-rojo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-rojo-15ml.png",
  },
  {
    id: "retokcar-nissan-gris-oxford-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN GREY (GRIS OXFORD)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO KAD · REF. VS6",
    busqueda: "ESMALTE RETOCADOR NISSAN GRIS OXFORD",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-gris-oxford-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-gris-oxford-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-gris-oxford-15ml.png",
  },
  {
    id: "retokcar-chevrolet-rojo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET JINX (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GEJ · REF. VS5",
    busqueda: "ESMALTE RETOCADOR CHEVROLET ROJO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-rojo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-rojo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-rojo-15ml.png",
  },
  {
    id: "retokcar-chevrolet-blanco-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET WHITE DIAMOND (BLANCO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GBN · REF. VS2",
    busqueda: "ESMALTE RETOCADOR CHEVROLET BLANCO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-blanco-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-blanco-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-blanco-15ml.png",
  },
  {
    id: "retokcar-chevrolet-plata-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET SWITCHBLADE SILVER (PLATA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 636R · REF. VS4",
    busqueda: "ESMALTE RETOCADOR CHEVROLET PLATA",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-plata-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-plata-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-plata-15ml.png",
  },
  {
    id: "retokcar-hyundai-plata-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR HYUNDAI TYPHOON SILVER (PLATA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO T2X · REF. VS3",
    busqueda: "ESMALTE RETOCADOR HYUNDAI PLATA",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-hyundai-plata-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-hyundai-plata-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-hyundai-plata-15ml.png",
  },
  {
    id: "retokcar-hyundai-gris-oxford-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR HYUNDAI TITAN GREY (GRIS TITANIO)",
    category: "RetoKcar",
    // Gris titanio (R4G). El Hyundai gris oxford es el Magnetic Force (M2F).
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO R4G · REF. VS7",
    busqueda: "ESMALTE RETOCADOR HYUNDAI GRIS TITANIO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-hyundai-gris-oxford-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-hyundai-gris-oxford-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-hyundai-gris-oxford-15ml.png",
  },
  {
    id: "retokcar-hyundai-rojo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR HYUNDAI POMEGRANATE RED PEARL (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO R4R · REF. VS4",
    busqueda: "ESMALTE RETOCADOR HYUNDAI ROJO · FIERY RED R4R",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-hyundai-rojo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-hyundai-rojo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-hyundai-rojo-15ml.png",
  },
  {
    id: "retokcar-hyundai-magnetic-force-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR HYUNDAI MAGNETIC FORCE PRL (GRIS OXFORD)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO M2F",
    busqueda: "ESMALTE RETOCADOR HYUNDAI GRIS OXFORD",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-hyundai-magnetic-force-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-hyundai-magnetic-force-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-hyundai-magnetic-force-15ml.png",
  },
  {
    id: "retokcar-hyundai-blanco-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR HYUNDAI ATLAS WHITE (BLANCO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO SAW",
    busqueda: "ESMALTE RETOCADOR HYUNDAI BLANCO · SAW · ATLAS WHITE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-hyundai-blanco-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-hyundai-blanco-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-hyundai-blanco-15ml.png",
  },
  {
    id: "retokcar-bmw-gris-nardo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR BMW STORM BAY (GRIS NARDO)",
    busqueda: "ESMALTE RETOCADOR BMW GRIS NARDO · BMW C3N · STORM BAY · GRIS",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO C3N",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-bmw-gris-nardo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-bmw-gris-nardo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-bmw-gris-nardo-15ml.png",
  },
  {
    id: "retokcar-mg-gris-oxford-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR MG CYBER GREY (GRIS OXFORD)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LME · REF. VS6",
    busqueda: "ESMALTE RETOCADOR MG GRIS OXFORD",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-mg-gris-oxford-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-mg-gris-oxford-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-mg-gris-oxford-15ml.png",
  },
  {
    id: "retokcar-mg-plata-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR MG WESTMINSTER SILVER (PLATA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LMB · REF. VS5",
    busqueda: "ESMALTE RETOCADOR MG PLATA",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-mg-plata-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-mg-plata-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-mg-plata-15ml.png",
  },
  {
    id: "retokcar-toyota-gris-nardo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA CEMENT PRL (GRIS NARDO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 1H5",
    busqueda: "ESMALTE RETOCADOR TOYOTA GRIS NARDO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-gris-nardo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-gris-nardo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-toyota-gris-nardo-15ml.png",
  },
  {
    id: "retokcar-toyota-gris-oxford-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA GRIS OXFORD",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 1G3",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-gris-oxford-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-gris-oxford-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-toyota-gris-oxford-15ml.png",
  },
  {
    id: "retokcar-kia-azul-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR KIA DEEP SEA BLUE (AZUL)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO B2R · REF. VS7",
    busqueda: "ESMALTE RETOCADOR KIA AZUL",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-kia-azul-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-kia-azul-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-kia-azul-15ml.png",
  },
  {
    id: "retokcar-kia-rojo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR KIA CURRANT RED (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO R4R · REF. VS4",
    busqueda: "ESMALTE RETOCADOR KIA ROJO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-kia-rojo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-kia-rojo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-kia-rojo-15ml.png",
  },
  {
    id: "retokcar-mazda-gris-oxford-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR MAZDA MACHINE GRAY (GRIS OXFORD)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 46G · REF. VS7",
    busqueda: "ESMALTE RETOCADOR MAZDA GRIS OXFORD",
    price: 84.00,
    unitPrice: 84.00,
    mayoreo: 168.00,
    // Este color sale más caro que los demás retocadores.
    mostrador: 449.00,
    digital: 449.00,
    image: "/assets/retokcar/catalogo/retokcar-mazda-gris-oxford-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-mazda-gris-oxford-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-mazda-gris-oxford-15ml.png",
  },
  {
    id: "retokcar-mazda-gris-nardo-polymetal-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR MAZDA POLYMETAL GREY MET (GRIS NARDO POLYMETAL)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 47C",
    busqueda: "ESMALTE RETOCADOR MAZDA GRIS NARDO POLYMETAL",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-mazda-gris-nardo-polymetal-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-mazda-gris-nardo-polymetal-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-mazda-gris-nardo-polymetal-15ml.png",
  },
  {
    id: "retokcar-mazda-rojo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR MAZDA RED SOUL CRYSTAL (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 46V · REF. VS5",
    busqueda: "ESMALTE RETOCADOR MAZDA ROJO",
    // El retocador más caro: $499. Sin costo ni mayoreo de Diego todavía;
    // mientras tanto valen lo mismo que el precio público.
    price: 104.00,
    unitPrice: 104.00,
    mayoreo: 208.00,
    mostrador: 549.00,
    digital: 549.00,
    image: "/assets/retokcar/catalogo/retokcar-mazda-rojo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-mazda-rojo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-mazda-rojo-15ml.png",
  },
  {
    id: "retokcar-mazda-rojo-brillante-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR MAZDA SOUL RED METALLIC (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 41V · REF. VS4",
    busqueda: "ESMALTE RETOCADOR MAZDA ROJO BRILLANTE PRL",
    // Mismos precios que el Mazda Red Soul Crystal (46V): $549.
    price: 104.00,
    unitPrice: 104.00,
    mayoreo: 208.00,
    mostrador: 549.00,
    digital: 549.00,
    image: "/assets/retokcar/catalogo/retokcar-mazda-rojo-brillante-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-mazda-rojo-brillante-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-mazda-rojo-brillante-15ml.png",
  },
  {
    id: "retokcar-audi-gris-nardo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR AUDI GRIS NARDO (GRIS OSCURO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 2Z2Z · REF. VS4 · EDICIÓN 2025",
    busqueda: "AUDI GRIS LOTUS 2Z2Z VS4 AUDI GRIS NARDO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-audi-gris-nardo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-audi-gris-nardo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-audi-gris-nardo-15ml.png",
  },
  {
    id: "retokcar-volkswagen-negro-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN DEEP BLACK PEARL (NEGRO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 2T2T · REF. VS7",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN NEGRO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-negro-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-negro-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-negro-15ml.png",
  },
  {
    id: "retokcar-universal-negro-piano-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR UNIVERSAL NEGRO PIANO",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL",
    busqueda: "ESMALTE RETOCADOR NEGRO PIANO UNIVERSAL 702501205",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-universal-negro-piano-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-universal-negro-piano-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-universal-negro-piano-15ml.png",
  },
  {
    id: "retokcar-volkswagen-plata-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN PLATINUM GREY (GRIS OSCURO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LD7X · REF. VS7",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN PLATA · GRIS PLATINUM GRAY LD7X",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-plata-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-plata-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-plata-15ml.png",
  },
  {
    id: "retokcar-volkswagen-gris-oxford-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN PLATINUM GREY METALLIC (GRIS OXFORD)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 2R2R · REF. VS7",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN GRIS OXFORD",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-gris-oxford-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-gris-oxford-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-gris-oxford-15ml.png",
  },
  {
    id: "retokcar-volkswagen-rojo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VW/AUDI MISANOROT PRL (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LZ3M",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN ROJO AUDI MISANO RED",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-rojo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-rojo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-rojo-15ml.png",
  },
  {
    id: "retokcar-volkswagen-azul-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN BLUE SILK (AZUL)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LD5L",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN AZUL · SILK BLUE LD5L",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-azul-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-azul-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-azul-15ml.png",
  },
  {
    id: "retokcar-cupra-cobre-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CUPRA CUP COPPER MET MAT (CAFÉ OSCURO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO L27A",
    busqueda: "ESMALTE RETOCADOR CUPRA COBRE CAFE OSCURO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-cupra-cobre-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-cupra-cobre-15ml-secundaria.webp",
    // La foto sale un poco más angosta que la de los demás
    // retoques; con esto el kit lo dibuja de la misma altura.
    kitVolumenMl: 14.3,
    kitImage: "/assets/retokcar/productos/retokcar-cupra-cobre-15ml.png",
  },
  {
    id: "retokcar-toyota-rojo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA EMOTIONAL RED (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 3U5 · REF. VS4",
    busqueda: "ESMALTE RETOCADOR TOYOTA ROJO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-rojo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-rojo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-toyota-rojo-15ml.png",
  },
  {
    id: "retokcar-toyota-plata-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA CLASSIC SILVER (PLATA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 1F7 · REF. VS3",
    busqueda: "ESMALTE RETOCADOR TOYOTA PLATA · ULTRA SILVER 1F7",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-plata-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-plata-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-toyota-plata-15ml.png",
  },
  {
    id: "retokcar-kia-gris-oxford-perla-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR KIA GRAVITY GRAY (GRIS OXFORD PERLA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO KDG · REF. VS7",
    busqueda: "ESMALTE RETOCADOR KIA GRIS OXFORD PERLA",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-kia-gris-oxford-perla-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-kia-gris-oxford-perla-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-kia-gris-oxford-perla-15ml.png",
  },
  {
    id: "retokcar-byd-mercury-blue-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR BYD MERCURY BLUE (AZUL)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LAT · REF. VS4",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-byd-mercury-blue-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-byd-mercury-blue-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-byd-mercury-blue-15ml.png",
  },
  {
    id: "retokcar-tesla-steel-grey-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TESLA MIDNIGHT SILVER METALLIC (GRIS OSCURO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO PMNG · REF. VS7",
    busqueda: "ESMALTE RETOCADOR TESLA GRIS OXFORD · STEEL GREY PMNG",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-tesla-steel-grey-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-tesla-steel-grey-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-tesla-steel-grey-15ml.png",
  },
  {
    id: "retokcar-jeep-blanco-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR JEEP STONE WHITE (BLANCO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO SW1",
    busqueda: "ESMALTE RETOCADOR JEEP BLANCO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-jeep-blanco-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-jeep-blanco-15ml-secundaria.webp",
    // La foto sale un poco más angosta que la de los demás
    // retoques; con esto el kit lo dibuja de la misma altura.
    kitVolumenMl: 14.5,
    kitImage: "/assets/retokcar/productos/retokcar-jeep-blanco-15ml.png",
  },
  {
    id: "retokcar-suzuki-rojo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR SUZUKI BURNING RED (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO ZWP · REF. VS4",
    busqueda: "ESMALTE RETOCADOR SUZUKI ROJO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-suzuki-rojo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-suzuki-rojo-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-suzuki-rojo-15ml.png",
  },
  {
    id: "retokcar-dodge-plata-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR DODGE COOL SILVER (PLATA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO A66 · REF. VS4",
    busqueda: "ESMALTE RETOCADOR DODGE STELLANTIS A66 COOL SILVER PLATA",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-dodge-plata-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-dodge-plata-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-dodge-plata-15ml.png",
  },
  // Dúos: dos retocadores del mismo color (base y perla) que se venden
  // juntos. Costo y Mayoreo son el doble de los de un retocador. La foto
  // trae los dos frascos; con kitVolumenMl el kit los dibuja de la misma
  // altura que los retoques sueltos.
  {
    id: "retokcar-nissan-blanco-perla-duo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN VISUAL PEARL (BLANCO PERLA, DÚO)",
    category: "RetoKcar",
    description: "DÚO · 2 FRASCOS DE 15 ML CON PINCEL (BASE Y PERLA) · CÓDIGO QAC · REF. VS2",
    busqueda: "ESMALTE RETOCADOR NISSAN BLANCO PERLA (DÚO)",
    price: 112.00,
    unitPrice: 112.00,
    mayoreo: 204.00,
    mostrador: 549.00,
    digital: 549.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-blanco-perla-duo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-blanco-perla-duo-15ml-secundaria.webp",
    kitVolumenMl: 68.2,
    kitImage: "/assets/retokcar/productos/retokcar-nissan-blanco-perla-duo-15ml.png",
  },
  {
    id: "retokcar-kia-blanco-perla-duo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR KIA SNOW WHITE PEARL (BLANCO PERLA, DÚO)",
    category: "RetoKcar",
    description: "DÚO · 2 FRASCOS DE 15 ML CON PINCEL (BASE Y PERLA) · CÓDIGO SWP · REF. VS1",
    busqueda: "ESMALTE RETOCADOR KIA BLANCO PERLA (DÚO)",
    price: 112.00,
    unitPrice: 112.00,
    mayoreo: 204.00,
    mostrador: 549.00,
    digital: 549.00,
    image: "/assets/retokcar/catalogo/retokcar-kia-blanco-perla-duo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-kia-blanco-perla-duo-15ml-secundaria.webp",
    kitVolumenMl: 68.2,
    kitImage: "/assets/retokcar/productos/retokcar-kia-blanco-perla-duo-15ml.png",
  },
  // Colores del inventario RETOKCAR 2026 de Diego que faltaban (2026-12-23).
  // Sin foto hasta tener su render 3D; sin REF. VS (no se pudo consultar la página).
  {
    id: "retokcar-chevrolet-gae-drift-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET DRIFT (AZUL GRISÁCEO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GAE",
    busqueda: "ESMALTE RETOCADOR CHEVROLET AZUL GRISÁCEO GAE DRIFT",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-gae-drift-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-gae-drift-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-gae-drift-15ml.png",
  },
  {
    id: "retokcar-chevrolet-gag-habanero-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET HABANERO (NARANJA ROJIZO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GAG",
    busqueda: "ESMALTE RETOCADOR CHEVROLET NARANJA ROJIZO GAG HABANERO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-gag-habanero-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-gag-habanero-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-gag-habanero-15ml.png",
  },
  {
    id: "retokcar-chevrolet-gai-nagini-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET NAGINI (AZUL GRISÁCEO OSCURO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GAI",
    busqueda: "ESMALTE RETOCADOR CHEVROLET AZUL GRISÁCEO OSCURO GAI NAGINI",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-gai-nagini-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-gai-nagini-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-gai-nagini-15ml.png",
  },
  {
    id: "retokcar-chevrolet-gal-reef-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET REEF BLUE (AZUL)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GAL",
    busqueda: "ESMALTE RETOCADOR CHEVROLET AZUL GAL REEF BLUE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-gal-reef-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-gal-reef-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-gal-reef-15ml.png",
  },
  {
    id: "retokcar-chevrolet-gas-apex-red-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET APEX RED (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GAS",
    busqueda: "ESMALTE RETOCADOR CHEVROLET ROJO GAS APEX RED",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-gas-apex-red-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-gas-apex-red-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-gas-apex-red-15ml.png",
  },
  {
    id: "retokcar-chevrolet-gxl-hysteria-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET HYSTERIA (AZUL MARINO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GXL",
    busqueda: "ESMALTE RETOCADOR CHEVROLET AZUL MARINO GXL HYSTERIA",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-gxl-hysteria-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-gxl-hysteria-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-gxl-hysteria-15ml.png",
  },
  {
    id: "retokcar-chevrolet-gab-montero-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET MONTERO (NEGRO VINO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GAB",
    busqueda: "ESMALTE RETOCADOR CHEVROLET GAB MONTERO VINO CAFE OSCURO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-gab-montero-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-gab-montero-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-gab-montero-15ml.png",
  },
  {
    id: "retokcar-chevrolet-gbw-typhoon-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET TYPHOON (VERDE OSCURO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GBW",
    busqueda: "ESMALTE RETOCADOR CHEVROLET GBW TYPHOON VERDE AZULADO TEAL",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-gbw-typhoon-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-gbw-typhoon-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-gbw-typhoon-15ml.png",
  },
  {
    id: "retokcar-chevrolet-gxk-truffle-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR CHEVROLET TRUFFLE (BERENJENA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO GXK",
    busqueda: "ESMALTE RETOCADOR CHEVROLET GXK TRUFFLE CRYSTAL CAFE OSCURO MORADO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-chevrolet-gxk-truffle-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-chevrolet-gxk-truffle-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-chevrolet-gxk-truffle-15ml.png",
  },
  {
    id: "retokcar-kia-4ss-silky-silver-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR KIA SILKY SILVER (PLATA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 4SS",
    busqueda: "ESMALTE RETOCADOR KIA PLATA 4SS SILKY SILVER",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-kia-4ss-silky-silver-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-kia-4ss-silky-silver-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-kia-4ss-silky-silver-15ml.png",
  },
  {
    id: "retokcar-kia-abp-aurora-black-prl-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR KIA AURORA BLACK PRL (NEGRO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO ABP",
    busqueda: "ESMALTE RETOCADOR KIA NEGRO ABP AURORA BLACK PRL",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-kia-abp-aurora-black-prl-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-kia-abp-aurora-black-prl-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-kia-abp-aurora-black-prl-15ml.png",
  },
  {
    id: "retokcar-kia-ag9-interstellar-gray-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR KIA INTERSTELLAR GRAY (GRIS)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO AG9",
    busqueda: "ESMALTE RETOCADOR KIA GRIS AG9 INTERSTELLAR GRAY",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-kia-ag9-interstellar-gray-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-kia-ag9-interstellar-gray-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-kia-ag9-interstellar-gray-15ml.png",
  },
  {
    id: "retokcar-kia-ebb-frost-blue-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR KIA FROST BLUE (AZUL)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO EBB",
    busqueda: "ESMALTE RETOCADOR KIA AZUL EBB FROST BLUE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-kia-ebb-frost-blue-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-kia-ebb-frost-blue-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-kia-ebb-frost-blue-15ml.png",
  },
  {
    id: "retokcar-kia-klg-steel-gray-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR KIA STEEL GRAY (GRIS)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO KLG",
    busqueda: "ESMALTE RETOCADOR KIA GRIS KLG STEEL GRAY",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-kia-klg-steel-gray-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-kia-klg-steel-gray-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-kia-klg-steel-gray-15ml.png",
  },
  {
    id: "retokcar-kia-ud-clear-white-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR KIA CLEAR WHITE (BLANCO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO UD",
    busqueda: "ESMALTE RETOCADOR KIA BLANCO UD CLEAR WHITE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-kia-ud-clear-white-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-kia-ud-clear-white-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-kia-ud-clear-white-15ml.png",
  },
  {
    id: "retokcar-mg-rsj-flaming-red-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR MG FLAMING RED (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO RSJ",
    busqueda: "ESMALTE RETOCADOR MG ROJO RSJ FLAMING RED",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-mg-rsj-flaming-red-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-mg-rsj-flaming-red-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-mg-rsj-flaming-red-15ml.png",
  },
  {
    id: "retokcar-nissan-cbf-cafe-pecano-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN CAFÉ PECANO (CAFÉ BRONCE)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO CBF",
    busqueda: "ESMALTE RETOCADOR NISSAN CBF CAFÉ PECANO BRONCE CANYON BRONZE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-cbf-cafe-pecano-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-cbf-cafe-pecano-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-cbf-cafe-pecano-15ml.png",
  },
  {
    id: "retokcar-nissan-kh3-super-black-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN SUPER BLACK (NEGRO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO KH3",
    busqueda: "ESMALTE RETOCADOR NISSAN NEGRO KH3 SUPER BLACK",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-kh3-super-black-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-kh3-super-black-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-kh3-super-black-15ml.png",
  },
  {
    id: "retokcar-nissan-nbl-scarlet-ember-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN SCARLET EMBER (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO NBL",
    busqueda: "ESMALTE RETOCADOR NISSAN ROJO NBL SCARLET EMBER",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-nbl-scarlet-ember-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-nbl-scarlet-ember-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-nbl-scarlet-ember-15ml.png",
  },
  {
    id: "retokcar-nissan-qm1-blanco-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN BLANCO",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO QM1",
    busqueda: "ESMALTE RETOCADOR NISSAN QM1 BLANCO",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-qm1-blanco-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-qm1-blanco-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-qm1-blanco-15ml.png",
  },
  {
    id: "retokcar-nissan-rca-vivid-blue-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN VIVID BLUE (AZUL)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO RCA",
    busqueda: "ESMALTE RETOCADOR NISSAN AZUL RCA VIVID BLUE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-rca-vivid-blue-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-rca-vivid-blue-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-rca-vivid-blue-15ml.png",
  },
  {
    id: "retokcar-nissan-rcj-grand-blue-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN GRAND BLUE (AZUL)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO RCJ",
    busqueda: "ESMALTE RETOCADOR NISSAN AZUL RCJ GRAND BLUE DEEP OCEAN BLUE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-rcj-grand-blue-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-rcj-grand-blue-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-rcj-grand-blue-15ml.png",
  },
  {
    id: "retokcar-nissan-rcn-azul-acero-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR NISSAN AZUL ACERO",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO RCN",
    busqueda: "ESMALTE RETOCADOR NISSAN RCN AZUL ACERO ARCTIC ICE BLUE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-nissan-rcn-azul-acero-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-nissan-rcn-azul-acero-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-nissan-rcn-azul-acero-15ml.png",
  },
  {
    id: "retokcar-toyota-1d6-silver-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA SILVER (PLATA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 1D6",
    busqueda: "ESMALTE RETOCADOR TOYOTA PLATA 1D6 SILVER",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-1d6-silver-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-1d6-silver-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-toyota-1d6-silver-15ml.png",
  },
  {
    id: "retokcar-toyota-1l0-silver-me-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA SILVER ME (PLATA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 1L0",
    busqueda: "ESMALTE RETOCADOR TOYOTA PLATA 1L0 SILVER ME",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-1l0-silver-me-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-1l0-silver-me-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-toyota-1l0-silver-me-15ml.png",
  },
  {
    id: "retokcar-toyota-3r3-barcelona-red-prl-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA BARCELONA RED PRL (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 3R3",
    busqueda: "ESMALTE RETOCADOR TOYOTA ROJO 3R3 BARCELONA RED PRL",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-3r3-barcelona-red-prl-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-3r3-barcelona-red-prl-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-toyota-3r3-barcelona-red-prl-15ml.png",
  },
  {
    id: "retokcar-toyota-3t3-ruby-red-flare-met-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA RUBY RED FLARE MET (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 3T3",
    busqueda: "ESMALTE RETOCADOR TOYOTA ROJO 3T3 RUBY RED FLARE MET",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-3t3-ruby-red-flare-met-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-3t3-ruby-red-flare-met-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-toyota-3t3-ruby-red-flare-met-15ml.png",
  },
  {
    id: "retokcar-toyota-040-super-white-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA SUPER WHITE (BLANCO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 040",
    busqueda: "ESMALTE RETOCADOR TOYOTA BLANCO 040 SUPER WHITE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-040-super-white-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-040-super-white-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-toyota-040-super-white-15ml.png",
  },
  {
    id: "retokcar-toyota-070-white-crystal-shine-duo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA WHITE CRYSTAL SHINE (BLANCO PERLA, DÚO)",
    category: "RetoKcar",
    description: "DÚO · 2 FRASCOS DE 15 ML CON PINCEL (BASE Y PERLA) · CÓDIGO 070",
    busqueda: "ESMALTE RETOCADOR TOYOTA BLANCO PERLA 070 WHITE CRYSTAL SHINE (DÚO)",
    price: 112.00,
    unitPrice: 112.00,
    mayoreo: 204.00,
    mostrador: 549.00,
    digital: 549.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-070-white-crystal-shine-duo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-070-white-crystal-shine-duo-15ml-secundaria.webp",
    kitVolumenMl: 68.2,
    kitImage: "/assets/retokcar/productos/retokcar-toyota-070-white-crystal-shine-duo-15ml.png",
  },
  {
    id: "retokcar-toyota-089-platinum-white-pearl-duo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA PLATINUM WHITE PEARL (BLANCO PERLA, DÚO)",
    category: "RetoKcar",
    description: "DÚO · 2 FRASCOS DE 15 ML CON PINCEL (BASE Y PERLA) · CÓDIGO 089",
    busqueda: "ESMALTE RETOCADOR TOYOTA BLANCO PERLA 089 PLATINUM WHITE PEARL (DÚO)",
    price: 112.00,
    unitPrice: 112.00,
    mayoreo: 204.00,
    mostrador: 549.00,
    digital: 549.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-089-platinum-white-pearl-duo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-089-platinum-white-pearl-duo-15ml-secundaria.webp",
    kitVolumenMl: 68.2,
    kitImage: "/assets/retokcar/productos/retokcar-toyota-089-platinum-white-pearl-duo-15ml.png",
  },
  {
    id: "retokcar-toyota-202-black-onyx-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR TOYOTA BLACK (NEGRO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO 202",
    busqueda: "ESMALTE RETOCADOR TOYOTA NEGRO 202 BLACK ONYX",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-toyota-202-black-onyx-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-toyota-202-black-onyx-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-toyota-202-black-onyx-15ml.png",
  },
  {
    // Diego, 2026-12-29: el L0K1 es dúo (base blanca y perla).
    id: "retokcar-volkswagen-l0k1-oryx-white-duo-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN ORYX WHITE (BLANCO PERLA, DÚO)",
    category: "RetoKcar",
    description: "DÚO · 2 FRASCOS DE 15 ML CON PINCEL (BASE Y PERLA) · CÓDIGO L0K1",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN BLANCO PERLA L0K1 ORYX WHITE ORIX WHITE (DÚO)",
    price: 112.00,
    unitPrice: 112.00,
    mayoreo: 204.00,
    mostrador: 549.00,
    digital: 549.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-l0k1-oryx-white-duo-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-l0k1-oryx-white-duo-15ml-secundaria.webp",
    kitVolumenMl: 68.2,
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-l0k1-oryx-white-duo-15ml.png",
  },
  {
    id: "retokcar-volkswagen-la7a-ascotgrau-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN ASCOT GRAY (GRIS)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LA7A",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN GRIS LA7A ASCOT GRAY ASCOTGRAU",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-la7a-ascotgrau-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-la7a-ascotgrau-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-la7a-ascotgrau-15ml.png",
  },
  {
    id: "retokcar-volkswagen-lb7s-pyrit-silver-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN PYRIT SILVER (PLATA)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LB7S",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN PLATA LB7S PYRIT SILVER",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-lb7s-pyrit-silver-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-lb7s-pyrit-silver-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-lb7s-pyrit-silver-15ml.png",
  },
  {
    id: "retokcar-volkswagen-lc3j-kings-red-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN KINGS RED (ROJO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LC3J",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN ROJO LC3J KINGS RED",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-lc3j-kings-red-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-lc3j-kings-red-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-lc3j-kings-red-15ml.png",
  },
  {
    id: "retokcar-volkswagen-lc9a-pure-white-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN PURE WHITE (BLANCO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LC9A",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN BLANCO LC9A PURE WHITE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-lc9a-pure-white-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-lc9a-pure-white-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-lc9a-pure-white-15ml.png",
  },
  {
    id: "retokcar-volkswagen-lc9x-deep-black-pearl-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN BLACK PEARL LC9X (NEGRO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LC9X",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN NEGRO LC9X DEEP BLACK PEARL",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-lc9x-deep-black-pearl-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-lc9x-deep-black-pearl-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-lc9x-deep-black-pearl-15ml.png",
  },
  {
    id: "retokcar-volkswagen-ld5c-cornflower-blue-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN CORNFLOWER BLUE (AZUL)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LD5C",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN AZUL LD5C CORNFLOWER BLUE",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-ld5c-cornflower-blue-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-ld5c-cornflower-blue-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-ld5c-cornflower-blue-15ml.png",
  },
  {
    id: "retokcar-volkswagen-li6s-avocado-green-15ml",
    brand: "RetoKcar",
    product: "ESMALTE RETOCADOR VOLKSWAGEN AVOCADO GREEN (VERDE OLIVO)",
    category: "RetoKcar",
    description: "FRASCO 15 ML CON PINCEL · CÓDIGO LI6S",
    busqueda: "ESMALTE RETOCADOR VOLKSWAGEN VERDE OLIVO LI6S AVOCADO GREEN",
    price: 52.00,
    unitPrice: 52.00,
    mayoreo: 104.00,
    mostrador: 349.00,
    digital: 349.00,
    image: "/assets/retokcar/catalogo/retokcar-volkswagen-li6s-avocado-green-15ml-portada.webp",
    imagenSecundaria: "/assets/retokcar/catalogo/retokcar-volkswagen-li6s-avocado-green-15ml-secundaria.webp",
    kitImage: "/assets/retokcar/productos/retokcar-volkswagen-li6s-avocado-green-15ml.png",
  },
  // SORELLA · Cremas para peinar.
  {
    id: "sorella-curly-crema-peinar-rizos",
    brand: "Sorella",
    product: "CURLY CREMA PARA PEINAR RIZOS",
    category: "Sorella",
    description: "BOTELLA CON DOSIFICADOR 500 ML",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 180.00,
    mostrador: 249.00,
    digital: 249.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/sorella/sorella-curly-crema-peinar-rizos",
    kitImage: "/assets/sorella/productos/sorella-curly-crema-peinar-rizos.png",
  },
  {
    id: "sorella-nutry-crema-peinar-acido-hialuronico",
    brand: "Sorella",
    product: "NUTRY CREMA PARA PEINAR ÁCIDO HIALURÓNICO",
    category: "Sorella",
    description: "BOTELLA CON DOSIFICADOR 500 ML",
    price: 120.00,
    unitPrice: 120.00,
    mayoreo: 180.00,
    mostrador: 249.00,
    digital: 249.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/sorella/sorella-nutry-crema-peinar-acido-hialuronico",
    kitImage: "/assets/sorella/productos/sorella-nutry-crema-peinar-acido-hialuronico.png",
  },
  // FRATELO · Cuidado capilar. Digital = precio de publicación en ML.
  {
    id: "fratelo-raiz-forte-tonico-120ml",
    brand: "Fratelo",
    product: "RAÍZ FORTE LOCIÓN TÓNICA CAPILAR",
    category: "Fratelo",
    description: "SPRAY 120 ML",
    price: 110.00,
    unitPrice: 110.00,
    mayoreo: 165.00,
    mostrador: 299.00,
    digital: 299.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/v1793045916/fratelo/fratelo-raiz-forte-tonico-120ml-v2.png",
    kitImage: "/assets/fratelo/productos/fratelo-raiz-forte-tonico-120ml.png",
  },
  {
    id: "fratelo-raiz-vital-shampoo-1l",
    brand: "Fratelo",
    product: "RAÍZ VITAL SHAMPOO ANTICAÍDA",
    category: "Fratelo",
    description: "BOTELLA CON DOSIFICADOR 1 LT",
    price: 85.00,
    unitPrice: 85.00,
    mayoreo: 130.00,
    mostrador: 299.00,
    digital: 299.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/v1793045917/fratelo/fratelo-raiz-vital-shampoo-1l-v2.png",
    kitImage: "/assets/fratelo/productos/fratelo-raiz-vital-shampoo-1l.png",
  },

  // MAGNÍFICOS DE LA LIMPIEZA
  // Costo y precio público del catálogo maestro de Zach (2026-12-30);
  // Distribuidor = costo × 1.30, Mayoreo = punto medio con el Digital.
  {
    id: "magnificos-clarificante-alberca-5l",
    brand: "Magníficos de la Limpieza",
    product: "CLARIFICANTE PARA ALBERCA",
    category: "Magníficos de la Limpieza",
    description: "GARRAFA 5 LT",
    price: 119.29,
    unitPrice: 119.29,
    distribuidor: 155.00,
    mayoreo: 327.00,
    mostrador: 499.00,
    digital: 499.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-clarificante-alberca-5l-v2",
    kitImage: "/assets/magnificos/productos/magnificos-clarificante-alberca-5l.png",
  },
  {
    id: "magnificos-clarificante-alberca-20l",
    brand: "Magníficos de la Limpieza",
    product: "CLARIFICANTE PARA ALBERCA",
    category: "Magníficos de la Limpieza",
    description: "GARRAFA 20 LT",
    price: 505.00,
    unitPrice: 505.00,
    distribuidor: 657.00,
    mayoreo: 978.00,
    mostrador: 1299.00,
    digital: 1299.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-clarificante-alberca-20l",
    kitImage: "/assets/magnificos/productos/magnificos-clarificante-alberca-20l.png",
  },
  {
    id: "magnificos-alguicida-alberca-5l",
    brand: "Magníficos de la Limpieza",
    product: "ALGUICIDA PARA ALBERCA",
    category: "Magníficos de la Limpieza",
    description: "GARRAFA 5 LT",
    price: 154.00,
    unitPrice: 154.00,
    distribuidor: 200.00,
    mayoreo: 350.00,
    mostrador: 499.00,
    digital: 499.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-alguicida-alberca-5l",
    kitImage: "/assets/magnificos/productos/magnificos-alguicida-alberca-5l.png",
  },
  {
    id: "magnificos-floculante-alberca-5l",
    brand: "Magníficos de la Limpieza",
    product: "FLOCULANTE PARA ALBERCA",
    category: "Magníficos de la Limpieza",
    description: "GARRAFA 5 LT",
    price: 112.14,
    unitPrice: 112.14,
    distribuidor: 146.00,
    mayoreo: 323.00,
    mostrador: 499.00,
    digital: 499.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-floculante-alberca-5l",
    kitImage: "/assets/magnificos/productos/magnificos-floculante-alberca-5l.png",
  },
  {
    id: "magnificos-floculante-alberca-20l",
    brand: "Magníficos de la Limpieza",
    product: "FLOCULANTE PARA ALBERCA",
    category: "Magníficos de la Limpieza",
    description: "GARRAFA 20 LT",
    price: 476.43,
    unitPrice: 476.43,
    distribuidor: 619.00,
    mayoreo: 909.00,
    mostrador: 1199.00,
    digital: 1199.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-floculante-alberca-20l",
    kitImage: "/assets/magnificos/productos/magnificos-floculante-alberca-20l.png",
  },
  {
    id: "magnificos-pastillas-tricloro-1kg",
    brand: "Magníficos de la Limpieza",
    product: "PASTILLAS DE TRICLORO",
    category: "Magníficos de la Limpieza",
    description: "BOTE 1 KG · 65 PASTILLAS DE 1 PULGADA",
    price: 115.74,
    unitPrice: 115.74,
    distribuidor: 150.00,
    mayoreo: 225.00,
    mostrador: 299.00,
    digital: 299.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-pastillas-tricloro-1kg",
    kitImage: "/assets/magnificos/productos/magnificos-pastillas-tricloro-1kg.png",
  },
  {
    id: "magnificos-acox-acido-oxalico-1kg",
    brand: "Magníficos de la Limpieza",
    product: "ACOX ÁCIDO OXÁLICO PULIMENTO DE PISOS",
    category: "Magníficos de la Limpieza",
    description: "BOTE 1 KG",
    price: 100.00,
    unitPrice: 100.00,
    distribuidor: 130.00,
    mayoreo: 215.00,
    mostrador: 299.00,
    digital: 299.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-acox-acido-oxalico-1kg",
    kitImage: "/assets/magnificos/productos/magnificos-acox-acido-oxalico-1kg.png",
  },
  {
    id: "magnificos-vinagre-limpieza-3-78l",
    brand: "Magníficos de la Limpieza",
    product: "VINAGRE DE LIMPIEZA 8%",
    category: "Magníficos de la Limpieza",
    description: "GALÓN 3.78 LT",
    price: 38.00,
    unitPrice: 38.00,
    distribuidor: 49.00,
    mayoreo: 124.00,
    mostrador: 199.00,
    digital: 199.00,
    // Foto nueva (Diego, 2026-11-30). La foto sale más angosta que la
    // anterior; con kitVolumenMl el galón mide lo mismo que antes en el kit.
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-vinagre-limpieza-3-78l-v2",
    kitVolumenMl: 3100,
    kitImage: "/assets/magnificos/productos/magnificos-vinagre-limpieza-3-78l.png",
  },
  // Lista PRECIO PLATAFORMA DIC 2026 (proveedor).
  {
    id: "magnificos-vinagre-limpieza-8-1l",
    brand: "Magníficos de la Limpieza",
    product: "VINAGRE DE LIMPIEZA 8%",
    category: "Magníficos de la Limpieza",
    description: "1 LT",
    price: 16.00,
    unitPrice: 16.00,
    distribuidor: 21.00,
    mayoreo: 60.00,
    mostrador: 99.00,
    digital: 99.00,
    // Foto de Diego (2026-12-29).
    image: "/assets/magnificos/catalogo/magnificos-vinagre-limpieza-8-1l.webp",
    kitImage: "/assets/magnificos/productos/magnificos-vinagre-limpieza-8-1l.png",
  },
  {
    id: "magnificos-vinagre-limpieza-8-20l",
    brand: "Magníficos de la Limpieza",
    product: "VINAGRE DE LIMPIEZA 8%",
    category: "Magníficos de la Limpieza",
    description: "20 LT",
    price: 136.00,
    unitPrice: 136.00,
    distribuidor: 177.00,
    mayoreo: 488.00,
    mostrador: 799.00,
    digital: 799.00,
    // Foto de Diego (2026-12-29).
    image: "/assets/magnificos/catalogo/magnificos-vinagre-limpieza-8-20l.webp",
    kitImage: "/assets/magnificos/productos/magnificos-vinagre-limpieza-8-20l.png",
  },
  {
    id: "magnificos-vinagre-limpieza-30-gel-1l",
    brand: "Magníficos de la Limpieza",
    product: "VINAGRE DE LIMPIEZA 30% GEL",
    category: "Magníficos de la Limpieza",
    description: "1 LT",
    price: 31.00,
    unitPrice: 31.00,
    distribuidor: 40.00,
    mayoreo: 120.00,
    mostrador: 199.00,
    digital: 199.00,
    // Foto de Diego (2026-12-29).
    image: "/assets/magnificos/catalogo/magnificos-vinagre-limpieza-30-gel-1l.webp",
    kitImage: "/assets/magnificos/productos/magnificos-vinagre-limpieza-30-gel-1l.png",
  },
  {
    id: "magnificos-vinagre-limpieza-30-gel-4l",
    brand: "Magníficos de la Limpieza",
    product: "VINAGRE DE LIMPIEZA 30% GEL",
    category: "Magníficos de la Limpieza",
    description: "4 LT",
    price: 99.00,
    unitPrice: 99.00,
    distribuidor: 129.00,
    mayoreo: 314.00,
    mostrador: 499.00,
    digital: 499.00,
    // Foto de Diego (2026-12-29).
    image: "/assets/magnificos/catalogo/magnificos-vinagre-limpieza-30-gel-4l.webp",
    kitImage: "/assets/magnificos/productos/magnificos-vinagre-limpieza-30-gel-4l.png",
  },
  {
    id: "magnificos-vinagre-limpieza-30-gel-20l",
    brand: "Magníficos de la Limpieza",
    product: "VINAGRE DE LIMPIEZA 30% GEL",
    category: "Magníficos de la Limpieza",
    description: "20 LT",
    price: 430.00,
    unitPrice: 430.00,
    distribuidor: 559.00,
    mayoreo: 979.00,
    mostrador: 1399.00,
    digital: 1399.00,
    // Foto de Diego (2026-12-29).
    image: "/assets/magnificos/catalogo/magnificos-vinagre-limpieza-30-gel-20l.webp",
    kitImage: "/assets/magnificos/productos/magnificos-vinagre-limpieza-30-gel-20l.png",
  },
  {
    id: "magnificos-vinagre-limpieza-pasta-400g",
    brand: "Magníficos de la Limpieza",
    product: "VINAGRE DE LIMPIEZA EN PASTA",
    category: "Magníficos de la Limpieza",
    description: "400 GR",
    price: 55.00,
    unitPrice: 55.00,
    distribuidor: 72.00,
    mayoreo: 185.00,
    mostrador: 298.00,
    digital: 298.00,
    // Foto de Diego (2026-12-29, "Publica").
    image: "/assets/magnificos/catalogo/magnificos-vinagre-limpieza-pasta-400g.webp",
    kitImage: "/assets/magnificos/productos/magnificos-vinagre-limpieza-pasta-400g.png",
  },
  {
    id: "magnificos-quita-olores-menta-500ml",
    brand: "Magníficos de la Limpieza",
    product: "QUITA OLORES ENZIMÁTICO AROMA MENTA",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 500 ML",
    price: 35.00,
    unitPrice: 35.00,
    distribuidor: 46.00,
    mayoreo: 83.00,
    mostrador: 119.00,
    digital: 119.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-quita-olores-menta-500ml",
    kitImage: "/assets/magnificos/productos/magnificos-quita-olores-menta-500ml.png",
  },
  {
    id: "magnificos-quita-olores-cereza-500ml",
    brand: "Magníficos de la Limpieza",
    product: "QUITA OLORES ENZIMÁTICO AROMA CEREZA",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 500 ML",
    price: 35.00,
    unitPrice: 35.00,
    distribuidor: 46.00,
    mayoreo: 83.00,
    mostrador: 119.00,
    digital: 119.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-quita-olores-cereza-500ml",
    kitImage: "/assets/magnificos/productos/magnificos-quita-olores-cereza-500ml.png",
  },
  {
    id: "magnificos-quita-olores-golden-essence-500ml",
    brand: "Magníficos de la Limpieza",
    product: "QUITA OLORES ENZIMÁTICO GOLDEN ESSENCE",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 500 ML",
    price: 35.00,
    unitPrice: 35.00,
    distribuidor: 46.00,
    mayoreo: 83.00,
    mostrador: 119.00,
    digital: 119.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-quita-olores-golden-essence-500ml",
    kitImage: "/assets/magnificos/productos/magnificos-quita-olores-golden-essence-500ml.png",
  },

  // Desodorante sanitario "Úsese en caso de emergencia" 125 mL, 14 aromas
  // a $75 (Diego, 2026-12-17). Costo $25 del catálogo maestro de Zach
  // (2026-12-30), Distribuidor = costo × 1.30. Los 14 PNG del kit
  // comparten silueta (152x640) para salir de la misma altura.
  {
    id: "magnificos-desodorante-sanitario-limon-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA LIMÓN",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-limon-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-limon-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-naranja-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA NARANJA",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-naranja-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-naranja-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-cereza-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA CEREZA",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-cereza-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-cereza-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-menta-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA MENTA",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-menta-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-menta-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-aqua-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA AQUA",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-aqua-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-aqua-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-karol-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA KAROL",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-karol-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-karol-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-floral-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA FLORAL",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-floral-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-floral-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-orquideas-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA ORQUÍDEAS",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-orquideas-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-orquideas-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-frutos-rojos-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA FRUTOS ROJOS",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-frutos-rojos-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-frutos-rojos-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-lavanda-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA LAVANDA",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-lavanda-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-lavanda-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-manzana-canela-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA MANZANA CANELA",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-manzana-canela-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-manzana-canela-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-petalos-de-rosa-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA PÉTALOS DE ROSA",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-petalos-de-rosa-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-petalos-de-rosa-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-kiwi-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA KIWI",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-kiwi-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-kiwi-125ml.png",
  },
  {
    id: "magnificos-desodorante-sanitario-algodon-125ml",
    brand: "Magníficos de la Limpieza",
    product: "DESODORANTE SANITARIO AROMA ALGODÓN",
    category: "Magníficos de la Limpieza",
    description: "ATOMIZADOR 125 ML · ÚSESE EN CASO DE EMERGENCIA",
    price: 25.00,
    unitPrice: 25.00,
    distribuidor: 33.00,
    mayoreo: 54.00,
    mostrador: 75.00,
    digital: 75.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-desodorante-sanitario-algodon-125ml",
    kitImage: "/assets/magnificos/productos/magnificos-desodorante-sanitario-algodon-125ml.png",
  },

  // Cero Olor Enzimático en galón. Costo y Mayoreo pendientes de Diego:
  // mientras tanto van iguales al precio público. Sus fotos salen más
  // angostas que la del Vinagre de Limpieza en galón; con kitVolumenMl
  // el kit dibuja los tres galones de la misma altura.
  {
    id: "magnificos-cero-olor-naranja-3-78l",
    brand: "Magníficos de la Limpieza",
    product: "CERO OLOR ENZIMÁTICO NARANJA",
    category: "Magníficos de la Limpieza",
    description: "GALÓN 3.78 LT · NEUTRALIZADOR DE OLORES",
    price: 100.00,
    unitPrice: 100.00,
    distribuidor: 130.00,
    mayoreo: 265.00,
    mostrador: 399.00,
    digital: 399.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-cero-olor-naranja-3-78l",
    kitVolumenMl: 3520,
    kitImage: "/assets/magnificos/productos/magnificos-cero-olor-naranja-3-78l.png",
  },
  {
    id: "magnificos-cero-olor-lavanda-3-78l",
    brand: "Magníficos de la Limpieza",
    product: "CERO OLOR ENZIMÁTICO LAVANDA",
    category: "Magníficos de la Limpieza",
    description: "GALÓN 3.78 LT · NEUTRALIZADOR DE OLORES",
    price: 100.00,
    unitPrice: 100.00,
    distribuidor: 130.00,
    mayoreo: 265.00,
    mostrador: 399.00,
    digital: 399.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-cero-olor-lavanda-3-78l",
    kitVolumenMl: 3840,
    kitImage: "/assets/magnificos/productos/magnificos-cero-olor-lavanda-3-78l.png",
  },

  // Atrapa Líquidos. Costo $71 (Diego, 2026-12-29); Distribuidor = costo × 1.30,
  // Mayoreo = punto medio entre Distribuidor y Digital.
  {
    id: "magnificos-atrapa-liquidos-330g",
    brand: "Magníficos de la Limpieza",
    product: "ATRAPA LÍQUIDOS POLVO ABSORBENTE",
    category: "Magníficos de la Limpieza",
    description: "BOTE 330 GR",
    price: 71.00,
    unitPrice: 71.00,
    distribuidor: 92.00,
    mayoreo: 196.00,
    mostrador: 299.00,
    digital: 299.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-atrapa-liquidos-330g",
    kitImage: "/assets/magnificos/productos/magnificos-atrapa-liquidos-330g.png",
  },

  // Titan Bio Pet y Ácaro Fin estaban como Zach Chemical. Conservan los
  // precios de la hoja de costos; su Mayoreo venía en $0 y se deja en
  // costo × 1.5, que es lo que el cotizador ya mostraba.
  {
    id: "magnificos-titan-bio-pet-500ml",
    brand: "Magníficos de la Limpieza",
    product: "TITAN BIO PET",
    category: "Magníficos de la Limpieza",
    description: "500 ML",
    price: 75.00,
    unitPrice: 75.00,
    distribuidor: 98.00,
    mayoreo: 198.00,
    mostrador: 298.00,
    digital: 298.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-titan-bio-pet-500ml",
    kitImage: "/assets/magnificos/productos/magnificos-titan-bio-pet-500ml.png",
  },
  {
    id: "magnificos-acaro-fin-500ml",
    brand: "Magníficos de la Limpieza",
    product: "ACARO FIN",
    category: "Magníficos de la Limpieza",
    description: "500 ML",
    price: 75.00,
    unitPrice: 75.00,
    distribuidor: 98.00,
    mayoreo: 198.00,
    mostrador: 298.00,
    digital: 298.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/magnificos/magnificos-acaro-fin-500ml",
    kitImage: "/assets/magnificos/productos/magnificos-acaro-fin-500ml.png",
  },
  // Faltantes del catálogo maestro de Zach (2026-12-30): costo y precio de plataforma de la hoja.
  {
    id: "magnificos-acido-borico-mata-cucarachas-100g",
    brand: "Magníficos de la Limpieza",
    product: "ÁCIDO BÓRICO MATA CUCARACHAS",
    category: "Magníficos de la Limpieza",
    description: "100 GR",
    busqueda: "acido borico mata cucarachas insecticida",
    price: 15.00,
    unitPrice: 15.00,
    distribuidor: 20.00,
    mayoreo: 55.00,
    mostrador: 89.00,
    digital: 89.00,
    image: "",
  },
  {
    id: "magnificos-magnifico-magnifico-1l",
    brand: "Magníficos de la Limpieza",
    product: "MAGNÍFICO MAGNÍFICO",
    category: "Magníficos de la Limpieza",
    description: "1 LT",
    busqueda: "magnifico magnifico",
    price: 31.31,
    unitPrice: 31.31,
    distribuidor: 41.00,
    mayoreo: 94.00,
    mostrador: 147.00,
    digital: 147.00,
    image: "",
  },
  // Sin PLATAFORMA en la hoja: Digital igual al Vinagre 8% 25 LT de Zach ($1,029).
  {
    id: "magnificos-vinagre-limpieza-8-25l",
    brand: "Magníficos de la Limpieza",
    product: "VINAGRE DE LIMPIEZA 8%",
    category: "Magníficos de la Limpieza",
    description: "25 LT",
    busqueda: "vinagre limpieza 8% porron",
    price: 180.00,
    unitPrice: 180.00,
    distribuidor: 234.00,
    mayoreo: 632.00,
    mostrador: 1029.00,
    digital: 1029.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "magnificos-vinagre-limpieza-30-gel-25l",
    brand: "Magníficos de la Limpieza",
    product: "VINAGRE DE LIMPIEZA 30% GEL",
    category: "Magníficos de la Limpieza",
    description: "25 LT",
    busqueda: "vinagre limpieza 30% gel porron",
    price: 560.00,
    unitPrice: 560.00,
    // Sin precio de plataforma en el catálogo maestro: oculto hasta que Diego dé el precio.
    oculto: true,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "magnificos-vinagre-limpieza-pasta-250ml",
    brand: "Magníficos de la Limpieza",
    product: "VINAGRE DE LIMPIEZA EN PASTA",
    category: "Magníficos de la Limpieza",
    description: "250 ML",
    busqueda: "vinagre limpieza pasta",
    price: 65.00,
    unitPrice: 65.00,
    distribuidor: 85.00,
    mayoreo: 142.00,
    mostrador: 199.00,
    digital: 199.00,
    image: "",
  },
  {
    id: "magnificos-alguicida-alberca-3-78l",
    brand: "Magníficos de la Limpieza",
    product: "ALGUICIDA PARA ALBERCA",
    category: "Magníficos de la Limpieza",
    description: "GALÓN 3.78 LT",
    busqueda: "alguicida alberca piscina",
    price: 124.14,
    unitPrice: 124.14,
    distribuidor: 161.00,
    mayoreo: 230.00,
    mostrador: 299.00,
    digital: 299.00,
    image: "",
  },
  {
    id: "magnificos-alguicida-alberca-20l",
    brand: "Magníficos de la Limpieza",
    product: "ALGUICIDA PARA ALBERCA",
    category: "Magníficos de la Limpieza",
    description: "GARRAFA 20 LT",
    busqueda: "alguicida alberca piscina",
    price: 643.57,
    unitPrice: 643.57,
    distribuidor: 837.00,
    mayoreo: 1118.00,
    mostrador: 1399.00,
    digital: 1399.00,
    image: "",
  },
  {
    id: "magnificos-clarificante-alberca-3-78l",
    brand: "Magníficos de la Limpieza",
    product: "CLARIFICANTE PARA ALBERCA",
    category: "Magníficos de la Limpieza",
    description: "GALÓN 3.78 LT",
    busqueda: "clarificador clarificante alberca piscina",
    price: 97.81,
    unitPrice: 97.81,
    distribuidor: 127.00,
    mayoreo: 193.00,
    mostrador: 259.00,
    digital: 259.00,
    image: "",
  },
  {
    id: "magnificos-floculante-alberca-3-78l",
    brand: "Magníficos de la Limpieza",
    product: "FLOCULANTE PARA ALBERCA",
    category: "Magníficos de la Limpieza",
    description: "GALÓN 3.78 LT",
    busqueda: "floculante alberca piscina",
    price: 92.39,
    unitPrice: 92.39,
    distribuidor: 120.00,
    mayoreo: 185.00,
    mostrador: 249.00,
    digital: 249.00,
    image: "",
  },
  {
    id: "magnificos-cloro-granulado-1kg",
    brand: "Magníficos de la Limpieza",
    product: "CLORO GRANULADO",
    category: "Magníficos de la Limpieza",
    description: "1 KG",
    busqueda: "cloro granulado alberca piscina",
    price: 86.67,
    unitPrice: 86.67,
    distribuidor: 113.00,
    mayoreo: 191.00,
    mostrador: 269.00,
    digital: 269.00,
    image: "",
  },
  {
    id: "magnificos-cloro-granulado-4kg",
    brand: "Magníficos de la Limpieza",
    product: "CLORO GRANULADO",
    category: "Magníficos de la Limpieza",
    description: "4 KG",
    busqueda: "cloro granulado alberca piscina",
    price: 346.69,
    unitPrice: 346.69,
    distribuidor: 451.00,
    mayoreo: 700.00,
    mostrador: 949.00,
    digital: 949.00,
    image: "",
  },
  {
    id: "magnificos-cloro-pastillas-3-pulgadas-1kg",
    brand: "Magníficos de la Limpieza",
    product: "CLORO EN PASTILLAS DE 3 PULGADAS",
    category: "Magníficos de la Limpieza",
    description: "1 KG",
    busqueda: "cloro pastillas 3 pulgadas alberca piscina",
    price: 97.00,
    unitPrice: 97.00,
    distribuidor: 126.00,
    mayoreo: 198.00,
    mostrador: 269.00,
    digital: 269.00,
    image: "",
  },
  {
    id: "magnificos-repelente-zancudos-125ml",
    brand: "Magníficos de la Limpieza",
    product: "REPELENTE DE ZANCUDOS",
    category: "Magníficos de la Limpieza",
    description: "125 ML",
    busqueda: "repelente zancudos mosquitos",
    price: 30.00,
    unitPrice: 30.00,
    distribuidor: 39.00,
    mayoreo: 64.00,
    mostrador: 89.00,
    digital: 89.00,
    image: "",
  },

  // DTUP · ACOX con etiqueta DTUP (aparte del ACOX de Magníficos).
  // Costo del catálogo maestro de Zach (2026-12-30); Distribuidor = costo × 1.30, Mayoreo = punto medio.
  {
    id: "dtup-acox-acido-oxalico-1kg",
    brand: "DTUP",
    product: "ACOX ÁCIDO OXÁLICO PULIMENTO DE PISOS",
    category: "DTUP",
    description: "BOTE 1 KG",
    price: 99.89,
    unitPrice: 99.89,
    distribuidor: 130.00,
    mayoreo: 165.00,
    mostrador: 199.00,
    digital: 199.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/dtup/dtup-acox-acido-oxalico-1kg",
    kitImage: "/assets/dtup/productos/dtup-acox-acido-oxalico-1kg.png",
  },
  // DTUP: productos nuevos del catálogo maestro de Zach (2026-12-30). Digital = PLATAFORMA o, sin ella,
  // "Sugerido e-commerce"; Distribuidor = costo × 1.30, Mayoreo = punto medio.
  {
    id: "dtup-acido-borico-mata-cucarachas-100g",
    brand: "DTUP",
    product: "ÁCIDO BÓRICO MATA CUCARACHAS",
    category: "DTUP",
    description: "100 GR",
    busqueda: "acido borico mata cucarachas",
    price: 15.04,
    unitPrice: 15.04,
    distribuidor: 20.00,
    mayoreo: 55.00,
    mostrador: 89.00,
    digital: 89.00,
    image: "",
  },
  {
    id: "dtup-alguicida-alberca-3-78l",
    brand: "DTUP",
    product: "ALGUICIDA PARA ALBERCA",
    category: "DTUP",
    description: "GALÓN 3.78 LT",
    busqueda: "alguicida alberca piscina",
    price: 124.14,
    unitPrice: 124.14,
    distribuidor: 161.00,
    mayoreo: 230.00,
    mostrador: 299.00,
    digital: 299.00,
    image: "",
  },
  {
    id: "dtup-alguicida-alberca-20l",
    brand: "DTUP",
    product: "ALGUICIDA PARA ALBERCA",
    category: "DTUP",
    description: "GARRAFA 20 LT",
    busqueda: "alguicida alberca piscina",
    price: 643.57,
    unitPrice: 643.57,
    distribuidor: 837.00,
    mayoreo: 1118.00,
    mostrador: 1399.00,
    digital: 1399.00,
    image: "",
  },
  {
    id: "dtup-clarificante-alberca-3-78l",
    brand: "DTUP",
    product: "CLARIFICANTE PARA ALBERCA",
    category: "DTUP",
    description: "GALÓN 3.78 LT",
    busqueda: "clarificador clarificante alberca piscina",
    price: 97.81,
    unitPrice: 97.81,
    distribuidor: 127.00,
    mayoreo: 193.00,
    mostrador: 259.00,
    digital: 259.00,
    image: "",
  },
  {
    id: "dtup-clarificante-alberca-20l",
    brand: "DTUP",
    product: "CLARIFICANTE PARA ALBERCA",
    category: "DTUP",
    description: "GARRAFA 20 LT",
    busqueda: "clarificador clarificante alberca piscina",
    price: 505.00,
    unitPrice: 505.00,
    distribuidor: 657.00,
    mayoreo: 928.00,
    mostrador: 1199.00,
    digital: 1199.00,
    image: "",
  },
  {
    id: "dtup-floculante-alberca-3-78l",
    brand: "DTUP",
    product: "FLOCULANTE PARA ALBERCA",
    category: "DTUP",
    description: "GALÓN 3.78 LT",
    busqueda: "floculante alberca piscina",
    price: 92.39,
    unitPrice: 92.39,
    distribuidor: 120.00,
    mayoreo: 185.00,
    mostrador: 249.00,
    digital: 249.00,
    image: "",
  },
  {
    id: "dtup-floculante-alberca-20l",
    brand: "DTUP",
    product: "FLOCULANTE PARA ALBERCA",
    category: "DTUP",
    description: "GARRAFA 20 LT",
    busqueda: "floculante alberca piscina",
    price: 476.43,
    unitPrice: 476.43,
    distribuidor: 619.00,
    mayoreo: 884.00,
    mostrador: 1149.00,
    digital: 1149.00,
    image: "",
  },
  {
    id: "dtup-repelente-zancudos-125ml",
    brand: "DTUP",
    product: "REPELENTE DE ZANCUDOS",
    category: "DTUP",
    description: "125 ML",
    busqueda: "repelente zancudos mosquitos",
    price: 30.07,
    unitPrice: 30.07,
    distribuidor: 39.00,
    mayoreo: 64.00,
    mostrador: 89.00,
    digital: 89.00,
    image: "",
  },
  {
    id: "dtup-tangram-1pz",
    brand: "DTUP",
    product: "TANGRAM",
    category: "DTUP",
    description: "1 PIEZA",
    busqueda: "tangram rompecabezas",
    price: 8.81,
    unitPrice: 8.81,
    distribuidor: 11.00,
    mayoreo: 20.00,
    mostrador: 29.00,
    digital: 29.00,
    image: "",
  },
  {
    id: "dtup-tangram-10pz",
    brand: "DTUP",
    product: "TANGRAM",
    category: "DTUP",
    description: "PAQUETE 10 PIEZAS",
    busqueda: "tangram rompecabezas",
    price: 87.14,
    unitPrice: 87.14,
    distribuidor: 113.00,
    mayoreo: 171.00,
    mostrador: 229.00,
    digital: 229.00,
    image: "",
  },
  {
    id: "dtup-palas-bamboo-4pz",
    brand: "DTUP",
    product: "PALAS DE BAMBÚ",
    category: "DTUP",
    description: "JUEGO 4 PIEZAS",
    busqueda: "palas bambu bamboo cocina",
    price: 39.17,
    unitPrice: 39.17,
    distribuidor: 51.00,
    mayoreo: 90.00,
    mostrador: 129.00,
    digital: 129.00,
    image: "",
  },
  {
    id: "dtup-palas-bamboo-6pz",
    brand: "DTUP",
    product: "PALAS DE BAMBÚ",
    category: "DTUP",
    description: "JUEGO 6 PIEZAS",
    busqueda: "palas bambu bamboo cocina",
    price: 58.06,
    unitPrice: 58.06,
    distribuidor: 75.00,
    mayoreo: 127.00,
    mostrador: 179.00,
    digital: 179.00,
    image: "",
  },
  {
    id: "dtup-cinta-doble-cara",
    brand: "DTUP",
    product: "CINTA DOBLE CARA",
    category: "DTUP",
    description: "1 PIEZA",
    busqueda: "cinta doble cara adhesiva",
    price: 10.40,
    unitPrice: 10.40,
    distribuidor: 14.00,
    mayoreo: 25.00,
    mostrador: 35.00,
    digital: 35.00,
    image: "",
  },
  {
    id: "dtup-tenazas-metalicas",
    brand: "DTUP",
    product: "TENAZAS METÁLICAS",
    category: "DTUP",
    description: "1 PIEZA",
    busqueda: "tenazas pinzas metalicas cocina",
    price: 11.77,
    unitPrice: 11.77,
    distribuidor: 15.00,
    mayoreo: 32.00,
    mostrador: 49.00,
    digital: 49.00,
    image: "",
  },
  {
    id: "dtup-pistola-silicon",
    brand: "DTUP",
    product: "PISTOLA DE SILICÓN",
    category: "DTUP",
    description: "1 PIEZA",
    busqueda: "pistola silicon caliente",
    price: 52.90,
    unitPrice: 52.90,
    distribuidor: 69.00,
    mayoreo: 79.00,
    mostrador: 89.00,
    digital: 89.00,
    image: "",
  },
  {
    id: "dtup-mandil",
    brand: "DTUP",
    product: "MANDIL",
    category: "DTUP",
    description: "1 PIEZA",
    busqueda: "mandil delantal",
    price: 57.33,
    unitPrice: 57.33,
    distribuidor: 75.00,
    mayoreo: 102.00,
    mostrador: 129.00,
    digital: 129.00,
    image: "",
  },

  // ACCESORIOS (fotos y precios de Diego, 2026-12-02).
  // Sin costo todavía: Costo y Mayoreo van iguales al precio Digital.
  {
    id: "accesorios-estopa-50g",
    // Diego, 2026-12-13: la estopa también va solo en el carrito.
    soloEnCarrito: true,
    etiquetaCarrito: "Estopa (bulto aprox. 50 g)",
    brand: "Accesorios",
    product: "ESTOPA",
    category: "Accesorios",
    description: "BULTO APROX. 50 G",
    price: 5.00,
    unitPrice: 5.00,
    mayoreo: 5.00,
    mostrador: 5.00,
    digital: 5.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/accesorios/accesorios-estopa-50g",
    kitImage: "/assets/accesorios/productos/estopa-50g.png",
    kitAlturaCm: 9,
  },
  {
    id: "accesorios-esponja-huesito",
    // Diego, 2026-12-29: los accesorios solo salen en el carrito.
    soloEnCarrito: true,
    etiquetaCarrito: "Esponja huesito para lavar",
    brand: "Accesorios",
    product: "ESPONJA HUESITO PARA LAVAR",
    category: "Accesorios",
    description: "PIEZA",
    busqueda: "esponja huesito hueso lavar auto",
    // Diego, 2026-12-13: "Sube el precio de la esponja huesito a $26 costo".
    price: 26.00,
    unitPrice: 26.00,
    mayoreo: 26.00,
    mostrador: 26.00,
    digital: 26.00,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/accesorios/accesorios-esponja-huesito",
    kitImage: "/assets/accesorios/productos/esponja-huesito.png",
    kitAlturaCm: 18,
  },
  // Foto y precio de Diego, 2026-12-08: "sale en $2.5" (por guante).
  // Diego, 2026-12-13: los guantes van en el carrito, no en la lista
  // principal (soloEnCarrito: se agregan desde "Guantes de nitrilo").
  {
    id: "accesorios-guante-nitrilo-negro",
    soloEnCarrito: true,
    etiquetaCarrito: "Guantes de nitrilo negro",
    brand: "Accesorios",
    product: "GUANTE DE NITRILO NEGRO",
    category: "Accesorios",
    description: "PIEZA",
    busqueda: "guante guantes nitrilo negro negros desechable",
    price: 2.50,
    unitPrice: 2.50,
    mayoreo: 2.50,
    mostrador: 2.50,
    digital: 2.50,
    image: "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/accesorios/accesorios-guantes-nitrilo-negro",
    kitImage: "/assets/accesorios/productos/guantes-nitrilo-negro.png",
    kitAlturaCm: 20,
  },

  // ZACH BEAUTY (Personal Care). Fotos de Diego, 2026-12-06.
  // Costo y precio público del catálogo maestro de Zach (2026-12-30), antes todo a $299;
  // Distribuidor = costo × 1.30, Mayoreo = punto medio con el Digital.
  {
    id: "zach-beauty-shampoo-espinocilla-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO ESPINOCILLA",
    category: "Zach Beauty",
    description: "FUERZA, CRECIMIENTO Y CONTROL · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 110.11,
    unitPrice: 110.11,
    distribuidor: 143.00,
    mayoreo: 364.00,
    mostrador: 585.00,
    digital: 585.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-espinocilla-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-espinocilla-4l.png",
  },
  {
    id: "zach-beauty-shampoo-vinagre-de-manzana-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO VINAGRE DE MANZANA",
    category: "Zach Beauty",
    description: "EQUILIBRIO, LIMPIEZA Y BRILLO NATURAL · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 125.00,
    unitPrice: 125.00,
    distribuidor: 163.00,
    mayoreo: 462.00,
    mostrador: 760.00,
    digital: 760.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-vinagre-de-manzana-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-vinagre-de-manzana-4l.png",
  },
  {
    id: "zach-beauty-shampoo-baba-de-caracol-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO BABA DE CARACOL",
    category: "Zach Beauty",
    description: "REGENERACIÓN, REPARACIÓN Y ELASTICIDAD · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 156.69,
    unitPrice: 156.69,
    distribuidor: 204.00,
    mayoreo: 387.00,
    mostrador: 569.00,
    digital: 569.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-baba-de-caracol-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-baba-de-caracol-4l.png",
  },
  {
    id: "zach-beauty-shampoo-neutro-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO NEUTRO",
    category: "Zach Beauty",
    description: "LIMPIEZA SUAVE Y EQUILIBRADA · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 93.54,
    unitPrice: 93.54,
    distribuidor: 122.00,
    mayoreo: 345.00,
    mostrador: 567.00,
    digital: 567.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-neutro-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-neutro-4l.png",
  },
  {
    id: "zach-beauty-enjuague-neutro-4l",
    brand: "Zach Beauty",
    product: "ENJUAGUE NEUTRO",
    category: "Zach Beauty",
    description: "ACONDICIONA, SUAVIZA Y DESENREDA · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello enjuague acondicionador",
    price: 95.00,
    unitPrice: 95.00,
    distribuidor: 124.00,
    mayoreo: 306.00,
    mostrador: 487.00,
    digital: 487.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-enjuague-neutro-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-enjuague-neutro-4l.png",
  },
  {
    id: "zach-beauty-enjuague-miel-4l",
    brand: "Zach Beauty",
    product: "ENJUAGUE MIEL",
    category: "Zach Beauty",
    description: "NUTRICIÓN, SUAVIDAD Y BRILLO NATURAL · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello enjuague acondicionador",
    price: 105.54,
    unitPrice: 105.54,
    distribuidor: 137.00,
    mayoreo: 479.00,
    mostrador: 821.00,
    digital: 821.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-enjuague-miel-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-enjuague-miel-4l.png",
  },
  {
    id: "zach-beauty-shampoo-rizos-obedientes-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO RIZOS OBEDIENTES",
    category: "Zach Beauty",
    description: "DEFINICIÓN, CONTROL Y ELASTICIDAD · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 146.11,
    unitPrice: 146.11,
    distribuidor: 190.00,
    mayoreo: 424.00,
    mostrador: 657.00,
    digital: 657.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-rizos-obedientes-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-rizos-obedientes-4l.png",
  },
  {
    id: "zach-beauty-shampoo-sabila-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO SÁBILA",
    category: "Zach Beauty",
    description: "HIDRATACIÓN Y CUIDADO NATURAL · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 110.40,
    unitPrice: 110.40,
    distribuidor: 144.00,
    mayoreo: 356.00,
    mostrador: 567.00,
    digital: 567.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-sabila-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-sabila-4l.png",
  },
  {
    id: "zach-beauty-shampoo-alquitran-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO ALQUITRÁN",
    category: "Zach Beauty",
    description: "CUIDADO CAPILAR INTENSIVO · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 164.69,
    unitPrice: 164.69,
    distribuidor: 214.00,
    mayoreo: 457.00,
    mostrador: 699.00,
    digital: 699.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-alquitran-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-alquitran-4l.png",
  },
  {
    id: "zach-beauty-shampoo-bergamota-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO BERGAMOTA",
    category: "Zach Beauty",
    description: "FRESCURA, EQUILIBRIO Y VITALIDAD · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 112.40,
    unitPrice: 112.40,
    distribuidor: 146.00,
    mayoreo: 366.00,
    mostrador: 585.00,
    digital: 585.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-bergamota-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-bergamota-4l.png",
  },
  {
    id: "zach-beauty-shampoo-ceramidas-2en1-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO CERAMIDAS 2 EN 1",
    category: "Zach Beauty",
    description: "LIMPIEZA Y ACONDICIONAMIENTO EN UN SOLO PASO · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 153.54,
    unitPrice: 153.54,
    distribuidor: 200.00,
    mayoreo: 475.00,
    mostrador: 749.00,
    digital: 749.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-ceramidas-2en1-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-ceramidas-2en1-4l.png",
  },
  {
    id: "zach-beauty-shampoo-acido-hialuronico-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO ÁCIDO HIALURÓNICO",
    category: "Zach Beauty",
    description: "HIDRATACIÓN PROFUNDA Y REPARACIÓN CAPILAR · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 183.26,
    unitPrice: 183.26,
    distribuidor: 238.00,
    mayoreo: 578.00,
    mostrador: 917.00,
    digital: 917.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-acido-hialuronico-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-acido-hialuronico-4l.png",
  },
  {
    id: "zach-beauty-shampoo-cacahuananche-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO CACAHUANANCHE",
    category: "Zach Beauty",
    description: "FORTALECIMIENTO Y CUIDADO NATURAL · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 109.83,
    unitPrice: 109.83,
    distribuidor: 143.00,
    mayoreo: 428.00,
    mostrador: 712.00,
    digital: 712.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-cacahuananche-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-cacahuananche-4l.png",
  },
  {
    id: "zach-beauty-shampoo-jojoba-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO JOJOBA",
    category: "Zach Beauty",
    description: "NUTRICIÓN, REPARACIÓN Y SUAVIDAD · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 109.54,
    unitPrice: 109.54,
    distribuidor: 142.00,
    mayoreo: 355.00,
    mostrador: 567.00,
    digital: 567.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-jojoba-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-jojoba-4l.png",
  },
  {
    id: "zach-beauty-shampoo-romero-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO EXTRACTO DE ROMERO",
    category: "Zach Beauty",
    description: "FUERZA, ESTIMULACIÓN Y VITALIDAD · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 120.97,
    unitPrice: 120.97,
    distribuidor: 157.00,
    mayoreo: 367.00,
    mostrador: 576.00,
    digital: 576.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-romero-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-romero-4l.png",
  },
  {
    id: "zach-beauty-shampoo-cola-de-caballo-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO COLA DE CABALLO",
    category: "Zach Beauty",
    description: "FUERZA, CRECIMIENTO Y VITALIDAD · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 111.83,
    unitPrice: 111.83,
    distribuidor: 145.00,
    mayoreo: 383.00,
    mostrador: 621.00,
    digital: 621.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-cola-de-caballo-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-cola-de-caballo-4l.png",
  },
  {
    id: "zach-beauty-shampoo-caballos-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO CABALLOS",
    category: "Zach Beauty",
    description: "LIMPIEZA PROFUNDA, BRILLO Y CUIDADO DEL PELAJE · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 158.40,
    unitPrice: 158.40,
    distribuidor: 206.00,
    mayoreo: 418.00,
    mostrador: 630.00,
    digital: 630.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-caballos-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-caballos-4l.png",
  },
  {
    id: "zach-beauty-shampoo-carbon-activado-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO CARBÓN ACTIVADO",
    category: "Zach Beauty",
    description: "PURIFICA, DESINTOXICA Y EQUILIBRA EL CUERO CABELLUDO · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 130.40,
    unitPrice: 130.40,
    distribuidor: 170.00,
    mayoreo: 370.00,
    mostrador: 569.00,
    digital: 569.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-shampoo-carbon-activado-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-shampoo-carbon-activado-4l.png",
  },
  {
    id: "zach-beauty-enjuague-frutal-4l",
    brand: "Zach Beauty",
    product: "ENJUAGUE FRUTAL",
    category: "Zach Beauty",
    description: "SUAVIDAD, BRILLO Y AROMA DURADERO · GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello enjuague acondicionador",
    price: 107.26,
    unitPrice: 107.26,
    distribuidor: 139.00,
    mayoreo: 369.00,
    mostrador: 598.00,
    digital: 598.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/zach-beauty/zach-beauty-enjuague-frutal-4l",
    kitImage: "/assets/zach-beauty/productos/zach-beauty-enjuague-frutal-4l.png",
  },
  // Zach Beauty 1 LT y 20 LT, Chile Aperlado y antipiojos: costo y precio del catálogo maestro (2026-12-30).
  // Los de 20 LT usan la imagen genérica de porrón de Margrey.
  {
    id: "zach-beauty-shampoo-espinocilla-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO ESPINOCILLA",
    category: "Zach Beauty",
    description: "FUERZA, CRECIMIENTO Y CONTROL · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 39.24,
    unitPrice: 39.24,
    distribuidor: 51.00,
    mayoreo: 112.00,
    mostrador: 173.00,
    digital: 173.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-espinocilla-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO ESPINOCILLA",
    category: "Zach Beauty",
    description: "FUERZA, CRECIMIENTO Y CONTROL · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 507.57,
    unitPrice: 507.57,
    distribuidor: 660.00,
    mayoreo: 1214.00,
    mostrador: 1768.00,
    digital: 1768.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-vinagre-de-manzana-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO VINAGRE DE MANZANA",
    category: "Zach Beauty",
    description: "EQUILIBRIO, LIMPIEZA Y BRILLO NATURAL · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 42.96,
    unitPrice: 42.96,
    distribuidor: 56.00,
    mayoreo: 123.00,
    mostrador: 190.00,
    digital: 190.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-vinagre-de-manzana-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO VINAGRE DE MANZANA",
    category: "Zach Beauty",
    description: "EQUILIBRIO, LIMPIEZA Y BRILLO NATURAL · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 581.86,
    unitPrice: 581.86,
    distribuidor: 756.00,
    mayoreo: 1351.00,
    mostrador: 1946.00,
    digital: 1946.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-baba-de-caracol-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO BABA DE CARACOL",
    category: "Zach Beauty",
    description: "REGENERACIÓN, REPARACIÓN Y ELASTICIDAD · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 50.89,
    unitPrice: 50.89,
    distribuidor: 66.00,
    mayoreo: 120.00,
    mostrador: 174.00,
    digital: 174.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-baba-de-caracol-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO BABA DE CARACOL",
    category: "Zach Beauty",
    description: "REGENERACIÓN, REPARACIÓN Y ELASTICIDAD · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 740.43,
    unitPrice: 740.43,
    distribuidor: 963.00,
    mayoreo: 1521.00,
    mostrador: 2078.00,
    digital: 2078.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-neutro-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO NEUTRO",
    category: "Zach Beauty",
    description: "LIMPIEZA SUAVE Y EQUILIBRADA · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 35.10,
    unitPrice: 35.10,
    distribuidor: 46.00,
    mayoreo: 105.00,
    mostrador: 164.00,
    digital: 164.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-neutro-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO NEUTRO",
    category: "Zach Beauty",
    description: "LIMPIEZA SUAVE Y EQUILIBRADA · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 424.71,
    unitPrice: 424.71,
    distribuidor: 552.00,
    mayoreo: 1118.00,
    mostrador: 1683.00,
    digital: 1683.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-enjuague-neutro-1l",
    brand: "Zach Beauty",
    product: "ENJUAGUE NEUTRO",
    category: "Zach Beauty",
    description: "ACONDICIONA, SUAVIZA Y DESENREDA · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello enjuague acondicionador",
    price: 35.39,
    unitPrice: 35.39,
    distribuidor: 46.00,
    mayoreo: 103.00,
    mostrador: 159.00,
    digital: 159.00,
    image: "",
  },
  {
    id: "zach-beauty-enjuague-neutro-20l",
    brand: "Zach Beauty",
    product: "ENJUAGUE NEUTRO",
    category: "Zach Beauty",
    description: "ACONDICIONA, SUAVIZA Y DESENREDA · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello enjuague acondicionador",
    price: 430.43,
    unitPrice: 430.43,
    distribuidor: 560.00,
    mayoreo: 1178.00,
    mostrador: 1796.00,
    digital: 1796.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-enjuague-miel-1l",
    brand: "Zach Beauty",
    product: "ENJUAGUE MIEL",
    category: "Zach Beauty",
    description: "NUTRICIÓN, SUAVIDAD Y BRILLO NATURAL · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello enjuague acondicionador",
    price: 38.10,
    unitPrice: 38.10,
    distribuidor: 50.00,
    mayoreo: 123.00,
    mostrador: 196.00,
    digital: 196.00,
    image: "",
  },
  {
    id: "zach-beauty-enjuague-miel-20l",
    brand: "Zach Beauty",
    product: "ENJUAGUE MIEL",
    category: "Zach Beauty",
    description: "NUTRICIÓN, SUAVIDAD Y BRILLO NATURAL · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello enjuague acondicionador",
    price: 484.71,
    unitPrice: 484.71,
    distribuidor: 630.00,
    mayoreo: 1488.00,
    mostrador: 2345.00,
    digital: 2345.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-rizos-obedientes-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO RIZOS OBEDIENTES",
    category: "Zach Beauty",
    description: "DEFINICIÓN, CONTROL Y ELASTICIDAD · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 48.24,
    unitPrice: 48.24,
    distribuidor: 63.00,
    mayoreo: 120.00,
    mostrador: 176.00,
    digital: 176.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-rizos-obedientes-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO RIZOS OBEDIENTES",
    category: "Zach Beauty",
    description: "DEFINICIÓN, CONTROL Y ELASTICIDAD · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 687.57,
    unitPrice: 687.57,
    distribuidor: 894.00,
    mayoreo: 1356.00,
    mostrador: 1818.00,
    digital: 1818.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-sabila-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO SÁBILA",
    category: "Zach Beauty",
    description: "HIDRATACIÓN Y CUIDADO NATURAL · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 39.31,
    unitPrice: 39.31,
    distribuidor: 51.00,
    mayoreo: 95.00,
    mostrador: 139.00,
    digital: 139.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-sabila-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO SÁBILA",
    category: "Zach Beauty",
    description: "HIDRATACIÓN Y CUIDADO NATURAL · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 509.00,
    unitPrice: 509.00,
    distribuidor: 662.00,
    mayoreo: 1227.00,
    mostrador: 1792.00,
    digital: 1792.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-alquitran-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO ALQUITRÁN",
    category: "Zach Beauty",
    description: "CUIDADO CAPILAR INTENSIVO · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 52.89,
    unitPrice: 52.89,
    distribuidor: 69.00,
    mayoreo: 116.00,
    mostrador: 162.00,
    digital: 162.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-alquitran-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO ALQUITRÁN",
    category: "Zach Beauty",
    description: "CUIDADO CAPILAR INTENSIVO · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 780.43,
    unitPrice: 780.43,
    distribuidor: 1015.00,
    mayoreo: 1495.00,
    mostrador: 1974.00,
    digital: 1974.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-bergamota-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO BERGAMOTA",
    category: "Zach Beauty",
    description: "FRESCURA, EQUILIBRIO Y VITALIDAD · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 39.81,
    unitPrice: 39.81,
    distribuidor: 52.00,
    mayoreo: 111.00,
    mostrador: 169.00,
    digital: 169.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-bergamota-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO BERGAMOTA",
    category: "Zach Beauty",
    description: "FRESCURA, EQUILIBRIO Y VITALIDAD · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 519.00,
    unitPrice: 519.00,
    distribuidor: 675.00,
    mayoreo: 1250.00,
    mostrador: 1824.00,
    digital: 1824.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-ceramidas-2en1-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO CERAMIDAS 2 EN 1",
    category: "Zach Beauty",
    description: "LIMPIEZA Y ACONDICIONAMIENTO EN UN SOLO PASO · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 50.00,
    unitPrice: 50.00,
    distribuidor: 65.00,
    mayoreo: 147.00,
    mostrador: 229.00,
    digital: 229.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-ceramidas-2en1-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO CERAMIDAS 2 EN 1",
    category: "Zach Beauty",
    description: "LIMPIEZA Y ACONDICIONAMIENTO EN UN SOLO PASO · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 724.71,
    unitPrice: 724.71,
    distribuidor: 942.00,
    mayoreo: 1839.00,
    mostrador: 2735.00,
    digital: 2735.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-acido-hialuronico-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO ÁCIDO HIALURÓNICO",
    category: "Zach Beauty",
    description: "HIDRATACIÓN PROFUNDA Y REPARACIÓN CAPILAR · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 57.53,
    unitPrice: 57.53,
    distribuidor: 75.00,
    mayoreo: 177.00,
    mostrador: 279.00,
    digital: 279.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-acido-hialuronico-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO ÁCIDO HIALURÓNICO",
    category: "Zach Beauty",
    description: "HIDRATACIÓN PROFUNDA Y REPARACIÓN CAPILAR · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 873.29,
    unitPrice: 873.29,
    distribuidor: 1135.00,
    mayoreo: 2234.00,
    mostrador: 3332.00,
    digital: 3332.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-cacahuananche-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO CACAHUANANCHE",
    category: "Zach Beauty",
    description: "FORTALECIMIENTO Y CUIDADO NATURAL · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 39.17,
    unitPrice: 39.17,
    distribuidor: 51.00,
    mayoreo: 114.00,
    mostrador: 177.00,
    digital: 177.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-cacahuananche-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO CACAHUANANCHE",
    category: "Zach Beauty",
    description: "FORTALECIMIENTO Y CUIDADO NATURAL · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 506.14,
    unitPrice: 506.14,
    distribuidor: 658.00,
    mayoreo: 1241.00,
    mostrador: 1823.00,
    digital: 1823.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-jojoba-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO JOJOBA",
    category: "Zach Beauty",
    description: "NUTRICIÓN, REPARACIÓN Y SUAVIDAD · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 39.10,
    unitPrice: 39.10,
    distribuidor: 51.00,
    mayoreo: 110.00,
    mostrador: 169.00,
    digital: 169.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-jojoba-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO JOJOBA",
    category: "Zach Beauty",
    description: "NUTRICIÓN, REPARACIÓN Y SUAVIDAD · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 504.71,
    unitPrice: 504.71,
    distribuidor: 656.00,
    mayoreo: 1214.00,
    mostrador: 1771.00,
    digital: 1771.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-romero-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO EXTRACTO DE ROMERO",
    category: "Zach Beauty",
    description: "FUERZA, ESTIMULACIÓN Y VITALIDAD · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 41.96,
    unitPrice: 41.96,
    distribuidor: 55.00,
    mayoreo: 114.00,
    mostrador: 173.00,
    digital: 173.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-romero-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO EXTRACTO DE ROMERO",
    category: "Zach Beauty",
    description: "FUERZA, ESTIMULACIÓN Y VITALIDAD · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 561.86,
    unitPrice: 561.86,
    distribuidor: 730.00,
    mayoreo: 1263.00,
    mostrador: 1796.00,
    digital: 1796.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-cola-de-caballo-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO COLA DE CABALLO",
    category: "Zach Beauty",
    description: "FUERZA, CRECIMIENTO Y VITALIDAD · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 39.67,
    unitPrice: 39.67,
    distribuidor: 52.00,
    mayoreo: 111.00,
    mostrador: 169.00,
    digital: 169.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-cola-de-caballo-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO COLA DE CABALLO",
    category: "Zach Beauty",
    description: "FUERZA, CRECIMIENTO Y VITALIDAD · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 516.14,
    unitPrice: 516.14,
    distribuidor: 671.00,
    mayoreo: 1227.00,
    mostrador: 1782.00,
    digital: 1782.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-caballos-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO CABALLOS",
    category: "Zach Beauty",
    description: "LIMPIEZA PROFUNDA, BRILLO Y CUIDADO DEL PELAJE · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 51.31,
    unitPrice: 51.31,
    distribuidor: 67.00,
    mayoreo: 146.00,
    mostrador: 225.00,
    digital: 225.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-caballos-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO CABALLOS",
    category: "Zach Beauty",
    description: "LIMPIEZA PROFUNDA, BRILLO Y CUIDADO DEL PELAJE · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 749.00,
    unitPrice: 749.00,
    distribuidor: 974.00,
    mayoreo: 1434.00,
    mostrador: 1893.00,
    digital: 1893.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-carbon-activado-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO CARBÓN ACTIVADO",
    category: "Zach Beauty",
    description: "PURIFICA, DESINTOXICA Y EQUILIBRA EL CUERO CABELLUDO · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 44.31,
    unitPrice: 44.31,
    distribuidor: 58.00,
    mayoreo: 116.00,
    mostrador: 174.00,
    digital: 174.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-carbon-activado-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO CARBÓN ACTIVADO",
    category: "Zach Beauty",
    description: "PURIFICA, DESINTOXICA Y EQUILIBRA EL CUERO CABELLUDO · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu",
    price: 609.00,
    unitPrice: 609.00,
    distribuidor: 792.00,
    mayoreo: 1435.00,
    mostrador: 2078.00,
    digital: 2078.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-enjuague-frutal-1l",
    brand: "Zach Beauty",
    product: "ENJUAGUE FRUTAL",
    category: "Zach Beauty",
    description: "SUAVIDAD, BRILLO Y AROMA DURADERO · BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello enjuague acondicionador",
    price: 38.53,
    unitPrice: 38.53,
    distribuidor: 50.00,
    mayoreo: 110.00,
    mostrador: 169.00,
    digital: 169.00,
    image: "",
  },
  {
    id: "zach-beauty-enjuague-frutal-20l",
    brand: "Zach Beauty",
    product: "ENJUAGUE FRUTAL",
    category: "Zach Beauty",
    description: "SUAVIDAD, BRILLO Y AROMA DURADERO · PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello enjuague acondicionador",
    price: 493.29,
    unitPrice: 493.29,
    distribuidor: 641.00,
    mayoreo: 1369.00,
    mostrador: 2096.00,
    digital: 2096.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-shampoo-chile-aperlado-1l",
    brand: "Zach Beauty",
    product: "SHAMPOO CHILE APERLADO",
    category: "Zach Beauty",
    description: "BOTELLA 1 LT",
    busqueda: "zach beauty personal care cabello shampoo champu chile",
    price: 42.17,
    unitPrice: 42.17,
    distribuidor: 55.00,
    mayoreo: 115.00,
    mostrador: 174.00,
    digital: 174.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-chile-aperlado-4l",
    brand: "Zach Beauty",
    product: "SHAMPOO CHILE APERLADO",
    category: "Zach Beauty",
    description: "GALÓN 4 LT",
    busqueda: "zach beauty personal care cabello shampoo champu chile",
    price: 121.83,
    unitPrice: 121.83,
    distribuidor: 158.00,
    mayoreo: 385.00,
    mostrador: 612.00,
    digital: 612.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-chile-aperlado-20l",
    brand: "Zach Beauty",
    product: "SHAMPOO CHILE APERLADO",
    category: "Zach Beauty",
    description: "PORRÓN 20 LT",
    busqueda: "zach beauty personal care cabello shampoo champu chile",
    price: 566.14,
    unitPrice: 566.14,
    distribuidor: 736.00,
    mayoreo: 1306.00,
    mostrador: 1876.00,
    digital: 1876.00,
    image: "https://res.cloudinary.com/diefezach/image/upload/v1759293845/Margrey_2025_hlhntt.jpg",
  },
  {
    id: "zach-beauty-gel-antipiojos-250g",
    brand: "Zach Beauty",
    product: "GEL ANTIPIOJOS",
    category: "Zach Beauty",
    description: "250 GR",
    busqueda: "zach beauty personal care antipiojos piojos",
    price: 27.41,
    unitPrice: 27.41,
    distribuidor: 36.00,
    mayoreo: 83.00,
    mostrador: 129.00,
    digital: 129.00,
    image: "",
  },
  {
    id: "zach-beauty-shampoo-antipiojos-250ml",
    brand: "Zach Beauty",
    product: "SHAMPOO ANTIPIOJOS",
    category: "Zach Beauty",
    description: "250 ML",
    busqueda: "zach beauty personal care antipiojos piojos",
    price: 21.13,
    unitPrice: 21.13,
    distribuidor: 27.00,
    mayoreo: 73.00,
    mostrador: 119.00,
    digital: 119.00,
    image: "",
  },
  {
    id: "zach-beauty-locion-antipiojos-250ml",
    brand: "Zach Beauty",
    product: "LOCIÓN ANTIPIOJOS",
    category: "Zach Beauty",
    description: "250 ML",
    busqueda: "zach beauty personal care antipiojos piojos",
    price: 27.87,
    unitPrice: 27.87,
    distribuidor: 36.00,
    mayoreo: 83.00,
    mostrador: 129.00,
    digital: 129.00,
    image: "",
  },
  {
    id: "zach-beauty-kit-antipiojos-peine-800g",
    brand: "Zach Beauty",
    product: "KIT ANTIPIOJOS CON PEINE",
    category: "Zach Beauty",
    description: "800 GR",
    busqueda: "zach beauty personal care antipiojos piojos",
    price: 85.70,
    unitPrice: 85.70,
    distribuidor: 111.00,
    mayoreo: 205.00,
    mostrador: 299.00,
    digital: 299.00,
    image: "",
  },
  // PUREZA DIVINA. Fotos y precios de Diego, 2026-12-08 (precio actual en
  // Mercado Libre = Digital). Sin costo todavía: Costo y Mayoreo iguales al Digital.
  {
    id: "pureza-divina-jugo-maguey-puro-premium-1l",
    brand: "Pureza Divina",
    product: "JUGO DE MAGUEY PURO PREMIUM",
    category: "Pureza Divina",
    description: "100% PURO · ETIQUETA CLARA · BOTELLA PET 1 LT",
    busqueda: "pureza divina natural jugo maguey premium amarillo",
    price: 149.00,
    unitPrice: 149.00,
    mayoreo: 149.00,
    mostrador: 149.00,
    digital: 149.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/pureza-divina/pureza-divina-jugo-maguey-puro-premium-1l",
    kitImage: "/assets/pureza-divina/productos/pureza-divina-jugo-maguey-puro-premium-1l.png",
  },
  {
    id: "pureza-divina-jugo-maguey-puro-amarillo-1l",
    brand: "Pureza Divina",
    product: "JUGO DE MAGUEY PURO",
    category: "Pureza Divina",
    description: "100% PURO · BOTELLA PET 1 LT",
    busqueda: "pureza divina natural jugo maguey amarillo",
    price: 149.00,
    unitPrice: 149.00,
    mayoreo: 149.00,
    mostrador: 149.00,
    digital: 149.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/pureza-divina/pureza-divina-jugo-maguey-puro-amarillo-1l",
    kitImage: "/assets/pureza-divina/productos/pureza-divina-jugo-maguey-puro-amarillo-1l.png",
  },
  {
    id: "pureza-divina-jugo-maguey-10-plantas-1l",
    brand: "Pureza Divina",
    product: "JUGO DE MAGUEY 10 PLANTAS",
    category: "Pureza Divina",
    description: "CON UNA SABIA SELECCIÓN DE PLANTAS · BOTELLA PET 1 LT",
    busqueda: "pureza divina natural jugo maguey negro premium plantas",
    price: 149.00,
    unitPrice: 149.00,
    mayoreo: 149.00,
    mostrador: 149.00,
    digital: 149.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/pureza-divina/pureza-divina-jugo-maguey-10-plantas-1l",
    kitImage: "/assets/pureza-divina/productos/pureza-divina-jugo-maguey-10-plantas-1l.png",
  },
  {
    id: "pureza-divina-vinagre-sidra-manzana-2l",
    brand: "Pureza Divina",
    product: "VINAGRE DE SIDRA DE MANZANA",
    category: "Pureza Divina",
    description: "ORGÁNICO · CON CULTIVO MADRE · GARRAFA 2 LT",
    busqueda: "pureza divina natural vinagre manzana sidra madre",
    price: 219.00,
    unitPrice: 219.00,
    mayoreo: 219.00,
    mostrador: 219.00,
    digital: 219.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/pureza-divina/pureza-divina-vinagre-sidra-manzana-2l",
    kitImage: "/assets/pureza-divina/productos/pureza-divina-vinagre-sidra-manzana-2l.png",
  },
  {
    id: "pureza-divina-aceite-coco-extra-virgen-480ml",
    brand: "Pureza Divina",
    product: "ACEITE DE COCO EXTRA VIRGEN",
    category: "Pureza Divina",
    description: "COMESTIBLE · USO CULINARIO · FRASCO 480 ML",
    busqueda: "pureza divina natural aceite coco",
    price: 198.00,
    unitPrice: 198.00,
    mayoreo: 198.00,
    mostrador: 198.00,
    digital: 198.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/pureza-divina/pureza-divina-aceite-coco-extra-virgen-480ml",
    kitImage: "/assets/pureza-divina/productos/pureza-divina-aceite-coco-extra-virgen-480ml.png",
  },
  {
    id: "pureza-divina-carbon-activado-40g",
    brand: "Pureza Divina",
    product: "CARBÓN ACTIVADO",
    category: "Pureza Divina",
    description: "ABSORCIÓN TOTAL · BOTE 40 G",
    busqueda: "pureza divina natural carbon activado",
    price: 75.00,
    unitPrice: 75.00,
    mayoreo: 75.00,
    mostrador: 75.00,
    digital: 75.00,
    image:
      "https://res.cloudinary.com/dl2s0vpwb/image/upload/f_auto,q_auto,w_400/pureza-divina/pureza-divina-carbon-activado-40g",
    kitImage: "/assets/pureza-divina/productos/pureza-divina-carbon-activado-40g.png",
    // 40 g de polvo llenan un bote mucho más grande que 40 mL.
    kitAlturaCm: 9,
  },

];

const ML_PRODUCTOS = {
  "0429-01-211": ["rayones", [7, 7, 21], 0.58],
  "0401-01-211": ["abrillantadores", [7, 7, 21], 0.58],
  "0102-01-240": ["abrillantadores", [6.5, 6.5, 22], 0.55],
  "0506-01-242": ["lubricantes", [6.5, 6.5, 19], 0.38],
  "0501-01-213": ["tratamientos", [9, 9, 26], 1.15],
  "0501-21-206": ["tratamientos", [9, 9, 26], 1.15],
  "0120-01-231": ["abrillantadores", [8, 8, 25], 0.68],
  "0101-01-213": ["abrillantadores", [9, 9, 26], 1.15],
  "0101-01-211": ["abrillantadores", [7, 7, 21], 0.58],
  "0102-01-213": ["abrillantadores", [9, 9, 26], 1.15],
  "0102-01-211": ["abrillantadores", [7, 7, 21], 0.58],
  "1415-21-300": ["tratamientos", [12, 5, 20], 0.38],
  "0118-21-206": ["abrillantadores", [9, 9, 26], 1.15],
  "1414-21-299": ["shampoos", [11, 11, 30], 2.04],
  "1405-95-206": ["shampoos", [9, 9, 26], 1.15],
  "1405-95-402": ["shampoos", [16, 16, 30], 4.1],
  "0416-01-231": ["ceras", [8, 8, 25], 0.68],
  "0402-21-205": ["ceras", [7, 7, 21], 0.58],
  "0414-21-289": ["ceras", [9, 9, 10], 0.43],
  "2003-01-294": ["aromatizantes", [5, 5, 12], 0.38],
  "2008-01-291": ["aromatizantes", [5, 5, 12], 0.38],
  "2008-01-294": ["aromatizantes", [5, 5, 12], 0.38],
  "2016-01-291": ["aromatizantes", [5, 5, 12], 0.38],
  "2017-01-291": ["aromatizantes", [5, 5, 12], 0.38],
  "2002-01-291": ["aromatizantes", [5, 5, 12], 0.38],
  "1006-01-232": ["tratamientos", [8, 8, 10], 0.38],
  "0502-01-213": ["desengrasantes", [9, 9, 26], 1.15],
  "0422-01-253": ["rayones", [5, 5, 14], 0.21],
  "0422-01-235": ["rayones", [6, 6, 17], 0.33],
  "0504-01-213": ["desengrasantes", [9, 9, 26], 1.15],
  "0402-01-211": ["rayones", [7, 7, 21], 0.58],
  "0706-01-213": ["aromatizantes", [9, 9, 26], 1.15],
  "0104-21-205": ["abrillantadores", [7, 7, 21], 0.58],
  "0509-21-206": ["desengrasantes", [9, 9, 26], 1.15],
  "0107-01-235": ["limpiadores", [6, 6, 17], 0.33],
  "0532-01-231": ["desengrasantes", [8, 8, 25], 0.68],
  "0901-01-206": ["jabones", [12, 12, 14], 1.15],
  "0116-22-278": ["aditivos", [4, 4, 10], 0.13],
  "0423-01-247": ["abrillantadores", [7, 7, 6], 0.18],
  "0423-01-238": ["abrillantadores", [8.5, 8.5, 7], 0.28],
  "0404-95-290": ["rayones", [9, 9, 9], 0.38],
  "0405-21-290": ["rayones", [9, 9, 9], 0.38],
  "0406-21-290": ["rayones", [9, 9, 9], 0.38],
  "0412-01-201": ["desengrasantes", [9, 9, 26], 1.15],
  "0403-01-211": ["rayones", [7, 7, 21], 0.58],
  "0404-01-211": ["rayones", [7, 7, 21], 0.58],
  "0406-01-211": ["rayones", [7, 7, 21], 0.58],
  "0506-01-254": ["tratamientos", [5, 5, 14], 0.21],
  "0901-01-250": ["tratamientos", [5, 5, 14], 0.21],
  "0901-01-211": ["tratamientos", [7, 7, 21], 0.58],
  "1008-01-254": ["tratamientos", [5, 5, 14], 0.21],
  "1401-01-206": ["shampoos", [9, 9, 26], 1.15],
  "1401-21-206": ["shampoos", [9, 9, 26], 1.15],
  "1402-01-231": ["shampoos", [8, 8, 25], 0.68],
  "0105-01-206": ["abrillantadores", [13, 13, 14], 1.15],
  "0105-95-232": ["abrillantadores", [8, 8, 10], 0.38],
  "0418-01-235": ["rayones", [6, 6, 17], 0.33],
  "1007-01-206": ["limpiaparabrisas", [9, 9, 26], 1.15],
};

// Margrey: otras presentaciones del mismo producto (porrones, cubetas,
// tambores) toman la categoría ML de la que sí está en ML_PRODUCTOS.
const CATEGORIA_ML_POR_PRODUCTO = productCatalog.reduce((acc, p) => {
  const datos = ML_PRODUCTOS[p.sku];
  if (datos && !acc[p.product]) acc[p.product] = datos[0];
  return acc;
}, {});

// oculto: true saca el producto de todo el cotizador sin borrar sus datos,
// para poder regresarlo cambiando solo esa línea.
const products = productCatalog
  .filter((catalogProduct) => !catalogProduct.oculto)
  .map((catalogProduct) => {
  const product = {
    ...catalogProduct,
    ...imagenesZach(catalogProduct),
  };
  const datosML = ML_PRODUCTOS[product.sku];
  if (!datosML) {
    // Sin medidas declaradas: el peso se estima de la descripción.
    const categoria =
      (!product.brand && CATEGORIA_ML_POR_PRODUCTO[product.product]) ||
      categoriaMLSugerida(product);
    if (!categoria) return product;
    return categoriaMLSoloPieza(product)
      ? { ...product, categoria, categoriaSoloPiezaML: true }
      : { ...product, categoria };
  }
  return {
    ...product,
    categoria: datosML[0],
    dim: datosML[1],
    pesoUnitarioKg: datosML[2],
  };
});

const peso = (n) =>
  Number(n || 0).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
  });

const DEFAULT_BRAND = "Margrey";

// Por debajo de lg (1024 px) la tabla no cabe y se usan las vistas de celular.
const MEDIA_PANTALLA_CHICA = "(max-width: 1023.98px)";

// Publicaciones está en desarrollo: oculta el selector y el botón de guardar combo.
// Cambiar a true para volver a mostrarla.
const PUBLICACIONES_HABILITADAS = false;

// Mostrador oculto en el selector de precio (Diego, 2026-11-17: "solo usaremos
// distri, mayoreo y digital"). Se oculta, no se borra: true lo regresa.
const MOSTRADOR_VISIBLE = false;
const PUBLICACIONES_STORAGE_KEY =
  "pedidoMargrey_publicaciones_multiplataforma";

const PUBLICACIONES_LEGACY_STORAGE_KEY =
  "pedidoMargrey_publicacionesML";

const PLATAFORMAS_SUGERIDAS = [
  "Mercado Libre",
  "Amazon",
  "TikTok Shop",
  "Facebook Marketplace",
  "Shopify",
  "Walmart",
  "Otra",
];

function crearIdPlataforma() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `plataforma-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 9)}`;
}

function crearPlataforma(nombre = "Mercado Libre") {
  return {
    id: crearIdPlataforma(),
    nombre,
    link: "",
    estado: "Pendiente",
    notas: "",
    fecha: "",
    publicado: false,
  };
}

function normalizarPlataformasRegistro(data = {}) {
  /*
   * Si ya existe el arreglo plataformas,
   * se respeta incluso cuando está vacío.
   */
  if (Array.isArray(data.plataformas)) {
    return data.plataformas.map((plataforma) => ({
      id:
        plataforma.id ||
        crearIdPlataforma(),

      /*
       * Usamos ?? en lugar de ||.
       *
       * Esto permite conservar nombre: ""
       * cuando el usuario selecciona "Otra".
       */
      nombre:
        plataforma.nombre ??
        plataforma.plataforma ??
        "Mercado Libre",

      link:
        plataforma.link ??
        plataforma.linkML ??
        "",

      estado:
        plataforma.estado ??
        "Pendiente",

      notas:
        plataforma.notas ??
        "",

      fecha:
        plataforma.fecha ??
        "",

      publicado:
        typeof plataforma.publicado === "boolean"
          ? plataforma.publicado
          : plataforma.estado === "Publicado",
    }));
  }

  /*
   * Migración de registros anteriores
   * de Mercado Libre.
   */
  const tieneDatosLegacy =
    data.linkML ||
    data.estado ||
    data.notas ||
    data.fecha ||
    data.publicado;

  if (tieneDatosLegacy) {
    return [
      {
        id: crearIdPlataforma(),
        nombre: "Mercado Libre",
        link: data.linkML || "",
        estado:
          data.estado ||
          (data.publicado
            ? "Publicado"
            : "Pendiente"),
        notas: data.notas || "",
        fecha: data.fecha || "",
        publicado:
          Boolean(data.publicado) ||
          data.estado === "Publicado",
      },
    ];
  }

  return [];
}

function normalizarPublicacionesGuardadas(data = {}) {
  return Object.fromEntries(
    Object.entries(data).map(([key, registro]) => [
      key,
      {
        ...registro,
        plataformas:
          normalizarPlataformasRegistro(registro),
      },
    ])
  );
}

/*
 * Caché para no comprobar repetidamente
 * los mismos archivos PNG.
 */
const KIT_IMAGE_EXISTENCE_CACHE = new Map();

/*
 * Comprueba si una imagen realmente existe
 * dentro de la carpeta public.
 */
function existeImagenKit(src = "") {
  if (!src) {
    return Promise.resolve(false);
  }

  if (KIT_IMAGE_EXISTENCE_CACHE.has(src)) {
    return Promise.resolve(
      KIT_IMAGE_EXISTENCE_CACHE.get(src)
    );
  }

  return new Promise((resolve) => {
    const image = new Image();

    image.onload = () => {
      KIT_IMAGE_EXISTENCE_CACHE.set(
        src,
        true
      );

      resolve(true);
    };

    image.onerror = () => {
      KIT_IMAGE_EXISTENCE_CACHE.set(
        src,
        false
      );

      resolve(false);
    };

    image.src = src;
  });
}

/*
 * Normaliza el nombre para evitar que
 * entren dos presentaciones del mismo producto.
 *
 * Ejemplo:
 * AUTO BRILLO A 500 ML
 * AUTO BRILLO A 1 LT
 *
 * Ambos pertenecen al mismo grupo:
 * auto brillo a
 */
function getGrupoComboAleatorio(item = {}) {
  return String(
    item.product ||
      item.category ||
      item.name ||
      item.sku ||
      item.code ||
      ""
  )
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      ""
    )
    .replace(/\s+/g, " ");
}

/*
 * Mezcla aleatoriamente un arreglo
 * sin modificar el arreglo original.
 */
function mezclarAleatoriamente(lista = []) {
  const resultado = [...lista];

  for (
    let i = resultado.length - 1;
    i > 0;
    i -= 1
  ) {
    const j = Math.floor(
      Math.random() * (i + 1)
    );

    [
      resultado[i],
      resultado[j],
    ] = [
      resultado[j],
      resultado[i],
    ];
  }

  return resultado;
}

function descargarDataUrl(
  dataUrl,
  filename
) {
  const link =
    document.createElement("a");

  link.href = dataUrl;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function getBrand(p = {}) {
  return p.brand || DEFAULT_BRAND;
}

function getTipoPrecioLabel(tipoPrecio) {
  if (tipoPrecio === "distribuidor") return "Distribuidor";
  if (tipoPrecio === "mayoreo") return "Mayoreo";
  if (tipoPrecio === "mostrador") return "Mostrador";
  if (tipoPrecio === "digital") return "Digital";
  return "Digital";
}

/*
 * Marcas con precio fijo por pieza: Mayoreo, Mostrador y Digital
 * se toman tal cual del catálogo y se venden solo por pieza.
 */
const MARCAS_PRECIO_FIJO = [
  "retokcar",
  "sorella",
  "fratelo",
  "magníficos de la limpieza",
  "dtup",
  "oz automotriz",
  "accesorios",
  "zach beauty",
  "pureza divina",
];

function esMarcaPrecioFijo(brand = "") {
  return MARCAS_PRECIO_FIJO.includes(
    String(brand || "")
      .trim()
      .toLowerCase()
  );
}

/*
 * Nueva estrategia (Diego, 2026-12-29) para Margrey y Zach Automotriz:
 * - público = costo × 3;
 * - "Distri tienda física" = el precio de Margrey de antes (costo × 2)
 *   menos un % editable, 35% por defecto (= costo × 1.30);
 * - ML: sugiere el precio que deja costo × 1.5 (la meta de antes),
 *   según clásica o premium y con o sin envío, sin descontar el carrito.
 */
const FACTOR_PUBLICO_X3 = 3;
const FACTOR_BASE_DISTRI_TIENDA = 2;
const FACTOR_NETO_ML_X3 = 1.5;
const DISTRI_TIENDA_PCT_DEFAULT = 35;
const DISTRI_TIENDA_PCT_KEY = "cotizador_distri_tienda_pct";

function usaEstrategiaX3(item = {}) {
  const b = String(getBrand(item) || "").trim().toLowerCase();
  return b === "margrey" || b === "zach automotriz";
}

function precioPublico(
  valor,
  item = {},
  tipoPrecio = "digital"
) {
  const brandNormalizada = String(
    getBrand(item) || ""
  )
    .trim()
    .toLowerCase();

  const usaPreciosZach =
    brandNormalizada === "zach chemical" ||
    brandNormalizada === "zach automotriz" ||
    brandNormalizada === "aqua zach" ||
    brandNormalizada === "zach food" ||
    brandNormalizada === "magno clean";

    if (
      brandNormalizada === "verde santo" ||
      brandNormalizada === "cuatro abuelas" ||
      brandNormalizada === "monares" ||
      esMarcaPrecioFijo(brandNormalizada)
    ) {
  const precioInterno = Number(
    item.unitPrice ??
      item.price ??
      valor ??
      0
  );

  const precioMayoreo = Number(
    item.mayoreo ??
      precioInterno
  );

  const precioMostrador = Number(
    item.mostrador ??
      item.digital ??
      precioMayoreo
  );

  const precioDigital = Number(
    item.digital ??
      item.mostrador ??
      precioMostrador
  );

  if (tipoPrecio === "distribuidor") {
    // Sin precio distribuidor propio, usa el de Mayoreo.
    return Number(
      Number(item.distribuidor || precioMayoreo).toFixed(2)
    );
  }

  if (tipoPrecio === "mayoreo") {
    return Number(
      precioMayoreo.toFixed(2)
    );
  }

  if (tipoPrecio === "mostrador") {
    return Number(
      precioMostrador.toFixed(2)
    );
  }

  return Number(
    precioDigital.toFixed(2)
  );
}

  if (usaPreciosZach) {
    /*
     * Costo distribuidor:
     * solamente se utiliza para calcular.
     * No se muestra como opción pública.
     */
    const precioDistribuidor = Number(
      item.unitPrice ??
        item.price ??
        valor ??
        0
    );

    /*
     * Digital:
     * se toma directamente de la lista nueva.
     */
    /*
     * Zach Automotriz (Diego, 2026-12-29): público = costo × 3,
     * igual que Margrey. Los que llevan `respetarPrecioLista`
     * (Óxido de Cerio: "Solo respeta el precio de oxido de cerio,
     * lo otro al x3") conservan su Digital de lista.
     */
    const precioDigital =
      brandNormalizada === "zach automotriz" && !item.respetarPrecioLista
        ? Math.round(Number(valor ?? precioDistribuidor) * FACTOR_PUBLICO_X3)
        : Number(item.digital ?? 0);

    /*
     * Mayoreo:
     * Zach Chemical usa la columna Mayoreo de su lista
     * de costos. Si viene vacía, costo distribuidor + 50%.
     *
     * Aqua Zach y Zach Food también lo toman desde la lista
     * de precios de Diego (2026-11-17). Magno Clean no toma
     * item.mayoreo porque sus registros pueden conservar precios viejos.
     */
    const mayoreoLista = Number(item.mayoreo || 0);

    const precioMayoreo =
      (brandNormalizada === "zach chemical" ||
        brandNormalizada === "zach automotriz" ||
        brandNormalizada === "aqua zach" ||
        brandNormalizada === "zach food") &&
      mayoreoLista > 0
        ? mayoreoLista
        : precioDistribuidor * 1.5;

    /*
     * Mostrador:
     * 20% de descuento sobre el precio digital.
     *
     * No toma item.mostrador porque los registros
     * anteriores pueden conservar precios viejos.
     */
    const precioMostrador =
      precioDigital * 0.8;

    if (tipoPrecio === "distribuidor") {
      // Precio distribuidor de la lista; sin él, el de Mayoreo.
      return Number(
        Number(item.distribuidor || precioMayoreo).toFixed(2)
      );
    }

    if (tipoPrecio === "mayoreo") {
      return Number(
        precioMayoreo.toFixed(2)
      );
    }

    if (tipoPrecio === "mostrador") {
      return Number(
        precioMostrador.toFixed(2)
      );
    }

    if (tipoPrecio === "digital") {
      return Number(
        precioDigital.toFixed(2)
      );
    }

    return Number(
      precioDigital.toFixed(2)
    );
  }

  /*
   * Margrey (Diego, 2026-12-29): el costo es interno y el público
   * (Digital y Mostrador) es costo × 3, redondeado al peso.
   * Mayoreo y Distribuidor siguen en costo × 1.5, como antes.
   * Las demás marcas que caen aquí siguen en costo × 2.
   */
  const costo = Number(valor || 0);
  const esMargrey = brandNormalizada === "margrey";

  const precioBase = esMargrey
    ? Math.round(costo * FACTOR_PUBLICO_X3)
    : costo * 2;

  if (tipoPrecio === "mayoreo" || tipoPrecio === "distribuidor") {
    // Distribuidor: sin regla propia todavía, igual que Mayoreo.
    return Number(
      (costo * 1.5).toFixed(2)
    );
  }

  if (tipoPrecio === "mostrador") {
    return Number(
      precioBase.toFixed(2)
    );
  }

  if (tipoPrecio === "digital") {
    return Number(
      precioBase.toFixed(2)
    );
  }

  return Number(
    precioBase.toFixed(2)
  );
}

/*
 * Marcas cuyo precio Digital es el que se publica en ML.
 * Para ellas no se calcula un precio a partir de un neto.
 */
const MARCAS_PUBLICAN_DIGITAL_EN_ML = [
  // Zach Automotriz salió de esta lista (2026-12-29): va con Margrey.
  "zach chemical",
  "aqua zach",
  "zach food",
  "retokcar",
  "sorella",
  "fratelo",
  "magníficos de la limpieza",
  "dtup",
  "oz automotriz",
  "accesorios",
  "zach beauty",
  "pureza divina",
];

function publicaDigitalEnML(item = {}) {
  return MARCAS_PUBLICAN_DIGITAL_EN_ML.includes(
    String(getBrand(item) || "")
      .trim()
      .toLowerCase()
  );
}

function Qty({ value, onChange, min = 1 }) {
  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        className="px-2 py-1 rounded-lg bg-gray-100 hover:bg-gray-200"
        onClick={() => onChange(Math.max(min, Number(value || min) - 1))}
      >
        −
      </button>

      <input
        type="number"
        min={min}
        value={value}
        onChange={(e) => {
          const next = parseInt(e.target.value, 10);

          if (Number.isNaN(next)) {
            onChange(min);
            return;
          }

          onChange(Math.max(min, next));
        }}
        className="w-16 text-center border rounded-lg py-1"
      />

      <button
        type="button"
        className="px-2 py-1 rounded-lg bg-gray-100 hover:bg-gray-200"
        onClick={() => onChange(Number(value || 0) + 1)}
      >
        +
      </button>
    </div>
  );
}

// Los retocadores llevan su código de color en la descripción
// ("CÓDIGO 46G"); no es una medida, así que se quita antes de leer
// pesos y volúmenes.
function quitarCodigoColor(texto = "") {
  return String(texto).replace(/C[ÓO]DIGO\s+\S+/g, "");
}

function getTextoPresentacion(p = {}) {
  return quitarCodigoColor(
    `${p.description || ""} ${p.unitDescription || ""}`.toUpperCase()
  );
}

function getUnidadMedida(p = {}) {
  const t = getTextoPresentacion(p);

  if (/\b(KG|KGS|KILO|KILOS)\b/.test(t)) return "kilos";
  if (/\b(GR|GRS|GRAMO|GRAMOS)\b/.test(t)) return "gramos";
  if (/\b(ML|MILILITRO|MILILITROS)\b/.test(t)) return "mililitros";
  if (/\b(LT|LTS|L)\b/.test(t)) return "litros";

  return "otros";
}

function getUnidadLabel(unidad) {
  if (unidad === "litros") return "Litros";
  if (unidad === "mililitros") return "Mililitros";
  if (unidad === "gramos") return "Gramos";
  if (unidad === "kilos") return "Kilos";
  return "Otros";
}

function getProductKey(p = {}) {
  const raw = [
    getBrand(p),
    p.sku || "",
    p.code || "",
    p.product || "",
    p.description || "",
  ]
    .filter(Boolean)
    .join("-");

  return raw
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^\w.-]/g, "");
}

function getAromaCoolGrey(item = {}) {
  const product = String(item.product || "").toUpperCase();
  const description = String(item.description || "").toUpperCase();

  if (!product.includes("COOL GREY")) return "";

  const aromas = [
    "UVA SILVESTRE",
    "HAPPY BANANA",
    "CARRO NUEVO",
    "CHERRY",
    "STRAWBERRY-FRESA",
    "BERRIES",
    "MIXTO",
  ];

  return aromas.find((aroma) => description.includes(aroma)) || "";
}

function getLitros(p) {
  const t = getTextoPresentacion(p);
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:LT|LTS|L)\b/);
  return m ? parseFloat(m[1].replace(",", ".")) : null;
}

/*
 * Piezas que trae una caja o paquete, leídas de la descripción.
 * "PAQUETE 12 PIEZAS 500 ML" -> 12
 * "CAJA 3 TIRAS CON 12 PIEZAS" -> 36
 * "PORRON 5 LT" -> 1
 */
function getPiezasPorPaquete(item = {}) {
  const t = String(item.description || "").toUpperCase();

  const tiras = t.match(/(\d+)\s*TIRAS?\s+CON\s+(\d+)\s*PIEZAS?/);
  if (tiras) return Number(tiras[1]) * Number(tiras[2]);

  const caja = t.match(
    /(?:CAJA|PAQUETE)\s+(\d+)\s*(?:PIEZAS?|AEROSOL(?:ES)?)\b/
  );
  if (caja) return Number(caja[1]);

  return 1;
}

function isUnitOnly(p) {
  const brandNormalizada = String(
    getBrand(p) || ""
  )
    .trim()
    .toLowerCase();

  const esLineaPrecioDirecto =
    brandNormalizada === "zach chemical" ||
    brandNormalizada === "zach automotriz" ||
    brandNormalizada === "aqua zach" ||
    brandNormalizada === "zach food" ||
    brandNormalizada === "magno clean" ||
    esMarcaPrecioFijo(brandNormalizada);

  if (esLineaPrecioDirecto) {
    return true;
  }

  const t = getTextoPresentacion(p);

  const esGranel =
    /(PORR[ÓO]N|PORRON|CUBETA|TAMBOR)/.test(
      t
    );

  if (!esGranel) return false;

  const m = t.match(
    /(\d+(?:[.,]\d+)?)\s*(?:LT|LTS|L)\b/
  );

  if (m) {
    const n = parseFloat(
      m[1].replace(",", ".")
    );

    return n > 4;
  }

  if (
    /(19|20|25|50|60|100|200|208)\s*(?:LT|LTS|L)\b/.test(
      t
    )
  ) {
    return true;
  }

  return true;
}

function cargarPublicacionesML() {
  try {
    const rawActual = localStorage.getItem(
      PUBLICACIONES_STORAGE_KEY
    );

    if (rawActual) {
      return normalizarPublicacionesGuardadas(
        JSON.parse(rawActual)
      );
    }

    const rawLegacy = localStorage.getItem(
      PUBLICACIONES_LEGACY_STORAGE_KEY
    );

    if (!rawLegacy) {
      return {};
    }

    const migrado =
      normalizarPublicacionesGuardadas(
        JSON.parse(rawLegacy)
      );

    localStorage.setItem(
      PUBLICACIONES_STORAGE_KEY,
      JSON.stringify(migrado)
    );

    return migrado;
  } catch (error) {
    console.error(
      "Error leyendo publicaciones:",
      error
    );

    return {};
  }
}

function guardarPublicacionesML(data) {
  try {
    localStorage.setItem(
      PUBLICACIONES_STORAGE_KEY,
      JSON.stringify(data)
    );
  } catch (error) {
    console.error(
      "Error guardando publicaciones:",
      error
    );
  }
}

async function generarPDFPedido({
  cart,
  subtotalBase,
  subtotal,
  descuento,
  descuentoPercent,
  etiquetaDescuento,
  microfibras,
  esponjas,
  microfibrasGrandes,
  cubetas,
  atomizadores,
  PRECIO_MICRO,
  PRECIO_ESPONJA,
  PRECIO_MICRO_GRANDE,
  PRECIO_CUBETA,
  PRECIO_ATOMIZADOR,
  total,
  cotiza,
  brand,
  tipoPrecio,
}) {
  if (!cart.length) {
    alert("Agrega productos antes de generar la cotización.");
    return;
  }

  if (!cotiza || !cotiza.trim()) {
    if (!confirm("No escribiste quién cotiza. ¿Quieres continuar sin ese dato?"))
      return;
  }

  let html2pdf;

  try {
    const mod = await import("html2pdf.js");
    html2pdf = mod.default || mod;
  } catch (e) {
    console.error("Fallo import('html2pdf.js')", e);
    alert("No se pudo cargar el generador de PDF. ¿Instalaste 'html2pdf.js'?");
    return;
  }

  const folio =
    "COT-" +
    new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[-:T]/g, "")
      .slice(2);

  const fecha = new Date().toLocaleString("es-MX");
  const extraMicro = (microfibras || 0) * (PRECIO_MICRO || 0);
  const extraEsponja = (esponjas || 0) * (PRECIO_ESPONJA || 0);
  const extraMicroGrande =
    (microfibrasGrandes || 0) * (PRECIO_MICRO_GRANDE || 0);
  const extraCubeta = (cubetas || 0) * (PRECIO_CUBETA || 0);
  const extraAtomizador = (atomizadores || 0) * (PRECIO_ATOMIZADOR || 0);

  const filas = cart
    .map((l, i) => {
      const aroma = getAromaCoolGrey(l);

      return `
        <tr>
          <td>${i + 1}</td>
          <td>
            <div class="pname">${l.product}${aroma ? ` · Aroma: ${aroma}` : ""}</div>
            <div class="pdesc">
              Marca: ${l.brand || DEFAULT_BRAND} · 
              Precio: ${getTipoPrecioLabel(l.tipoPrecio || tipoPrecio)} ·
              ${l.mode === "unit" ? "Pieza/Litro" : "Caja/Paquete"} · 
              ${l.description || "—"}
              ${l.sku ? ` · SKU: ${l.sku}` : ""}
              ${l.code ? ` · UPC: ${l.code}` : ""}
            </div>
          </td>
          <td class="num">${peso(l.unitPrice)}</td>
          <td class="num">×${l.qty}</td>
          <td class="num">${peso(l.unitPrice * l.qty)}</td>
        </tr>
      `;
    })
    .join("");

  const html = `
    <div class="pdf-root">
      <style>
        .page{padding:24px;background:#fff;font-family:Arial,sans-serif;}
        .hdr{display:flex;align-items:center;gap:16px;margin-bottom:8px}
        .logos{display:flex;gap:10px;align-items:center}
        .logo{width:56px;height:56px;border-radius:10px;object-fit:cover}
        .logom{width:45px;height:45px;border-radius:10px;object-fit:cover}
        h1{margin:0;font-size:20px}
        .muted{color:#555}
        table{width:100%;border-collapse:collapse;margin-top:12px}
        th,td{padding:10px;vertical-align:top}
        thead th{border-bottom:2px solid #e5e7eb;background:#f8fafc;font-weight:600}
        tbody tr + tr td{border-top:1px solid #e5e7eb}
        .num{text-align:right;white-space:nowrap}
        .pname{font-weight:600}
        .pdesc{font-size:12px;color:#555;margin-top:2px}
        .grid{display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:12px}
        .total{font-size:20px;font-weight:800}
        .foot{margin-top:24px;font-size:12px;color:#444}
      </style>

      <div class="page">
        <div class="hdr">
          <div class="logos">
            <img class="logo" src="https://res.cloudinary.com/dl2s0vpwb/image/upload/v1781551142/Margrey_2025_atwtf1.jpg" />
          </div>

          <div>
            <h1>Cotización · ${brand === "todas" ? "Multimarca" : brand}</h1>
            <div class="muted">${folio} · ${fecha}</div>
            <div class="muted">Tipo de precio: ${getTipoPrecioLabel(tipoPrecio)}</div>
            <div class="muted">Soporte: comercializadoradtup@hotmail.com</div>
            <div class="muted">Atención a clientes: +52 33 3159 6387 · 33 3906 8269</div>
            <div class="muted"><strong>Cotiza:</strong> ${cotiza ? cotiza.trim() : "—"}</div>
          </div>

          <div class="logos">
            <img class="logom" src="https://res.cloudinary.com/dl2s0vpwb/image/upload/v1781551142/Margrey_2025_atwtf1.jpg" />
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Producto</th>
              <th>Precio</th>
              <th>Cant.</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>${filas}</tbody>
        </table>

        <div class="grid">
          <div>Subtotal productos</div><div class="num">${peso(subtotalBase)}</div>

          ${
            descuento
              ? `
            <div>${etiquetaDescuento || `Descuento aplicado (${descuentoPercent}%)`}</div>
            <div class="num">- ${peso(descuento)}</div>
            <div>Subtotal con descuento</div>
            <div class="num">${peso(subtotal)}</div>
          `
              : ""
          }

          ${
            microfibras > 0
              ? `<div>Microfibras ×${microfibras}</div><div class="num">+ ${peso(
                  extraMicro
                )}</div>`
              : ""
          }
          ${
            esponjas > 0
              ? `<div>Esponjas ×${esponjas}</div><div class="num">+ ${peso(
                  extraEsponja
                )}</div>`
              : ""
          }
          ${
            microfibrasGrandes > 0
              ? `<div>Microfibras grandes 55×90 ×${microfibrasGrandes}</div><div class="num">+ ${peso(
                  extraMicroGrande
                )}</div>`
              : ""
          }
          ${
            cubetas > 0
              ? `<div>Cubetas 19 L con tapa ×${cubetas}</div><div class="num">+ ${peso(
                  extraCubeta
                )}</div>`
              : ""
          }
          ${
            atomizadores > 0
              ? `<div>Atomizadores ×${atomizadores}</div><div class="num">+ ${peso(
                  extraAtomizador
                )}</div>`
              : ""
          }

          <div class="total">TOTAL</div>
          <div class="total num">${peso(total)}</div>
        </div>

        <div class="foot">
          Precios en MXN, sujetos a cambios sin previo aviso. Esta cotización no incluye envío ni impuestos adicionales, salvo que se indique.
        </div>
      </div>
    </div>
  `.trim();

  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.top = "0";
  wrapper.style.left = "0";
  wrapper.style.opacity = "0";
  wrapper.style.pointerEvents = "none";
  wrapper.innerHTML = html;
  document.body.appendChild(wrapper);

  const source = wrapper.querySelector(".pdf-root");

  const opt = {
    margin: [10, 10, 10, 10],
    filename: `${folio}.pdf`,
    image: { type: "jpeg", quality: 0.95 },
    html2canvas: {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: "#ffffff",
    },
    jsPDF: { unit: "mm", format: "letter", orientation: "portrait" },
  };

  try {
    const worker = html2pdf().from(source).set(opt).toCanvas().toPdf();
    await worker.save();
  } catch (err) {
    console.error("Error generando PDF:", err);
    alert("No se pudo generar el PDF. Revisa la consola para más detalles.");
  } finally {
    document.body.removeChild(wrapper);
  }
}

export default function PedidoTabla() {
  const [modo, setModo] = useState("cotizador");
  const [productoGaleria, setProductoGaleria] = useState(null);
  const cerrarGaleria = useCallback(() => setProductoGaleria(null), []);
  const [fichaSolicitada, setFichaSolicitada] = useState(null);
  const verFicha = useCallback((p) => {
    setFichaSolicitada({
      id: idDetalleProducto(getBrand(p), p.product),
      vez: Date.now(),
    });
    setModo("detalles");
  }, []);
  const [tipoPrecio, setTipoPrecio] = useState("digital");
  const [cotiza, setCotiza] = useState("");
  const [q, setQ] = useState("");
  const [brand, setBrand] = useState("todas");
  const [category, setCategory] = useState("todas");
  const [unidadFiltro, setUnidadFiltro] = useState("todas");
  const [cart, setCart] = useState([]);
  const [confirmVaciar, setConfirmVaciar] = useState(false);
  const [microfibras, setMicrofibras] = useState(0);
  const [esponjas, setEsponjas] = useState(0);
  const [microfibrasGrandes, setMicrofibrasGrandes] = useState(0);
  const [cubetas, setCubetas] = useState(0);
  const [atomizadores, setAtomizadores] = useState(0);
  const [descuentoPercent, setDescuentoPercent] = useState(0);
  // Botón "Distri tienda física": % editable que se recuerda en el navegador.
  const [distriTiendaActivo, setDistriTiendaActivo] = useState(false);
  const [distriTiendaPercent, setDistriTiendaPercent] = useState(() => {
    try {
      const v = localStorage.getItem(DISTRI_TIENDA_PCT_KEY);
      return v !== null && Number.isFinite(Number(v))
        ? Number(v)
        : DISTRI_TIENDA_PCT_DEFAULT;
    } catch {
      return DISTRI_TIENDA_PCT_DEFAULT;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(DISTRI_TIENDA_PCT_KEY, String(distriTiendaPercent));
    } catch {
      // Sin localStorage: el % no se recuerda.
    }
  }, [distriTiendaPercent]);
  const [imagenKit, setImagenKit] = useState("");
  const [generandoImagenKit, setGenerandoImagenKit] = useState(false);
  // Marca de agua DTUP en la imagen del kit: opcional, porque la
  // página también se usa para otras administraciones. Se recuerda
  // en este navegador; por defecto va con marca de agua.
  const [kitConMarcaAgua, setKitConMarcaAgua] = useState(() => {
    try {
      return localStorage.getItem(KIT_MARCA_AGUA_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const [generandoComboAleatorio, setGenerandoComboAleatorio,] = useState(false);
  const [faltantesImagenKit, setFaltantesImagenKit] = useState([]);
  const [confirmComboAleatorio, setConfirmComboAleatorio] = useState(false);
  const [aviso, setAviso] = useState(null);
  const avisoTimerRef = useRef(null);
  const [navColapsada, setNavColapsada] = useState(() => {
  const saved = localStorage.getItem("navColapsada");
    return saved !== null ? JSON.parse(saved) : true;
  });

  useEffect(() => {

  localStorage.setItem(

    "navColapsada",

    JSON.stringify(navColapsada)

  );

}, [navColapsada]);

  const [
    plataformasMensaje,
    setPlataformasMensaje,
  ] = useState(() => [
    crearPlataforma("Mercado Libre"),
  ]);

  const [publicacionesML, setPublicacionesML] = useState(() =>
    cargarPublicacionesML()
  );

  const cartRef = useRef(null);
  // En el celular el carrito es un panel que se abre encima de la lista.
  const [carritoMovilAbierto, setCarritoMovilAbierto] = useState(false);
  const esPantallaChica = useEsPantallaChica();

  /*
   * Abrir el panel agrega una entrada al historial para que el botón
   * Atrás del teléfono lo cierre. Cerrarlo por cualquier camino quita
   * esa entrada, así Atrás nunca se "gasta" sin hacer nada.
   */
  function abrirCarritoMovil() {
    if (carritoMovilAbierto) return;

    window.history.pushState({ carritoMovil: true }, "");
    setCarritoMovilAbierto(true);
  }

  function cerrarCarritoMovil() {
    const hayEntrada = window.history.state?.carritoMovil;

    setCarritoMovilAbierto(false);
    if (hayEntrada) window.history.back();
  }

  /*
   * Aviso en pantalla en lugar de alert().
   * Se cierra solo, con la X o llamando cerrarAviso().
   */
  function cerrarAviso() {
    clearTimeout(avisoTimerRef.current);
    setAviso(null);
  }

  function mostrarAviso(mensaje, tipo = "info", duracionMs = 7000) {
    clearTimeout(avisoTimerRef.current);
    setAviso({ mensaje, tipo });

    if (duracionMs > 0) {
      avisoTimerRef.current = setTimeout(
        () => setAviso(null),
        duracionMs
      );
    }
  }

  useEffect(() => {
    const timer = avisoTimerRef;
    return () => clearTimeout(timer.current);
  }, []);

  const PRECIO_MICRO = 13;
  const PRECIO_ESPONJA = 1.5;
  const PRECIO_MICRO_GRANDE = 120;
  const PRECIO_CUBETA = 50;
  const PRECIO_ATOMIZADOR = 10;

  const cartQty = useMemo(() => cart.reduce((a, l) => a + l.qty, 0), [cart]);

  const opcionesDescuento = useMemo(
    () => Array.from({ length: 51 }, (_, i) => i),
    []
  );

  const brands = useMemo(() => {
    const b = new Set();

    // Sin los productos que solo van en el carrito: su marca no tendría nada que listar.
    products.forEach((p) => {
      if ((p.price || p.unitPrice) && !p.soloEnCarrito) b.add(getBrand(p));
    });

    return ["todas", ...Array.from(b).sort()];
  }, []);

  const categories = useMemo(() => {
    const c = new Set();

    products.forEach((p) => {
      if (!(p.price || p.unitPrice) || p.soloEnCarrito) return;

      const itemBrand = getBrand(p);
      const okBrand = brand === "todas" || itemBrand === brand;

      if (okBrand && (p.category || p.product)) {
        c.add(p.category || p.product);
      }
    });

    return ["todas", ...Array.from(c).sort()];
  }, [brand]);

  const unidadesDisponibles = useMemo(() => {
    const u = new Set();

    products.forEach((p) => {
      if (!(p.price || p.unitPrice) || p.soloEnCarrito) return;

      const itemBrand = getBrand(p);
      const okBrand = brand === "todas" || itemBrand === brand;
      const okCat = category === "todas" || (p.category || p.product) === category;

      if (okBrand && okCat) {
        u.add(getUnidadMedida(p));
      }
    });

    return ["todas", ...Array.from(u).sort()];
  }, [brand, category]);

  const productosConPrecio = useMemo(
    () => products.filter((p) => p.price || p.unitPrice),
    []
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();

    return products
      .filter((p) => p.price || p.unitPrice)
      .filter((p) => {
        const itemBrand = getBrand(p);
        const unidad = getUnidadMedida(p);

        const okBrand = brand === "todas" || itemBrand === brand;
        const okCat = category === "todas" || (p.category || p.product) === category;
        const okUnidad = unidadFiltro === "todas" || unidad === unidadFiltro;

        if (!okBrand || !okCat || !okUnidad) return false;

        if (!term) return true;

        const blob = [
          itemBrand,
          p.product,
          p.busqueda,
          p.category,
          p.name,
          p.description,
          p.unitDescription,
          p.sku,
          p.code,
          getUnidadLabel(unidad),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return blob.includes(term);
      });
  }, [q, brand, category, unidadFiltro]);

  /*
   * Productos que no salen en la lista principal del cotizador:
   * se agregan con su contador en el carrito (los accesorios).
   */
  const productosSoloCarrito = useMemo(
    () => products.filter((p) => p.soloEnCarrito && (p.price || p.unitPrice)),
    []
  );

  const filteredCotizador = useMemo(
    () => filtered.filter((p) => !p.soloEnCarrito),
    [filtered]
  );

  const productosPublicacion = useMemo(() => {
    return filtered.map((p) => ({
      ...p,
      publicacionKey: getProductKey(p),
    }));
  }, [filtered]);

   const totalPublicados = useMemo(() => {
    return Object.values(publicacionesML).reduce(
      (totalAcumulado, registro) => {
        const plataformas =
          normalizarPlataformasRegistro(registro);

        const publicacionesActivas =
          plataformas.filter(
            (plataforma) =>
              plataforma.publicado ||
              plataforma.estado === "Publicado"
          ).length;

        return (
          totalAcumulado +
          publicacionesActivas
        );
      },
      0
    );
  }, [publicacionesML]);

  const subtotalBase = useMemo(
    () =>
      cart.reduce(
        (acumulado, linea) =>
          acumulado +
          linea.unitPrice * linea.qty,
        0
      ),
    [cart]
  );

  const descuento = useMemo(() => {
    /*
     * Distri tienda física: cada línea queda a su base
     * (Margrey/Zach Automotriz: costo × 2) menos el %.
     */
    if (distriTiendaActivo) {
      const factor = 1 - Math.min(100, Math.max(0, Number(distriTiendaPercent || 0))) / 100;

      return cart.reduce((acc, l) => {
        const nombre = (l.product || "").toLowerCase();
        if (nombre.includes("microfibra") || nombre.includes("esponja")) return acc;

        const base = Number(l.precioBaseDistriTienda ?? l.unitPrice);
        const precioDistri = Number((base * factor).toFixed(2));
        return acc + Math.max(0, l.unitPrice - precioDistri) * l.qty;
      }, 0);
    }

    const percent = Number(descuentoPercent || 0);

    if (!percent) return 0;

    return cart.reduce((acc, l) => {
      const nombre = (l.product || "").toLowerCase();
      const excluye = nombre.includes("microfibra") || nombre.includes("esponja");

      if (excluye) return acc;

      return acc + l.unitPrice * l.qty * (percent / 100);
    }, 0);
  }, [cart, descuentoPercent, distriTiendaActivo, distriTiendaPercent]);

  const subtotal = subtotalBase - descuento;

  const total =
    subtotal +
    microfibras * PRECIO_MICRO +
    esponjas * PRECIO_ESPONJA +
    microfibrasGrandes * PRECIO_MICRO_GRANDE +
    cubetas * PRECIO_CUBETA +
    atomizadores * PRECIO_ATOMIZADOR;

  function goToCart() {
    setModo("cotizador");
    if (window.matchMedia(MEDIA_PANTALLA_CHICA).matches) {
      abrirCarritoMovil();
    }
  }

  /*
   * Una línea por producto del catálogo, presentación y tipo de precio.
   * getProductKey distingue productos que comparten SKU o código
   * (las dos cajas de Cool Grey, los aromas de Bio Wash).
   */
  function makeLineKey(item, mode) {
    return `${getProductKey(item)}-${mode}-${tipoPrecio}`;
  }

  /*
   * Arma una línea del carrito. La usan el botón Agregar
   * y el combo aleatorio, para que ambas guarden los mismos datos.
   */
  function crearLineaCarrito(itemBase, mode, qty) {
    const item =
      mode === "pack" && itemBase.caja
        ? presentacionCaja(itemBase)
        : itemBase;

    const costoBase =
      mode === "unit"
        ? item.unitPrice
        : item.price;

    const unitPrice = precioPublico(
      costoBase,
      item,
      tipoPrecio
    );

    if (!unitPrice) return null;

    return {
      key: makeLineKey(itemBase, mode),
      id: item.id || "",

      /*
       * Esta clave enlaza el producto del carrito
       * con su registro en Publicaciones.
       */
      publicacionKey:
        item.publicacionKey ||
        getProductKey(item),

      brand: getBrand(item),
      product: item.product,
      sku: item.sku || "",
      code: item.code ?? null,
      // Una caja no hereda la categoría que solo vale para la pieza sola.
      categoria: mode !== "unit" && item.categoriaSoloPiezaML ? undefined : item.categoria,
      categoriaSoloPiezaML: !!item.categoriaSoloPiezaML,
      // Costo de lo que sale en esta línea (pieza o caja), para la ganancia en ML.
      costoUnitario: Number(costoBase || 0),
      dim: item.dim,
      pesoUnitarioKg: item.pesoUnitarioKg,

      /*
       * Medidas y peso de ML son por pieza.
       * Una caja de 12 se envía como 12 piezas.
       */
      piezasPorEnvio:
        mode === "pack"
          ? getPiezasPorPaquete(item)
          : 1,

      /*
       * Zach se publica en ML a su precio Digital.
       */
      precioMLDirecto: publicaDigitalEnML(item)
        ? precioPublico(costoBase, item, "digital")
        : null,

      /*
       * Neto que debe dejar ML por esta línea, sin importar con
       * qué tipo de precio se agregó. Margrey y Zach Automotriz:
       * costo × 1.5 (la meta de siempre). Las demás: Digital − 25%.
       */
      netoMLUnitario: Number(
        (usaEstrategiaX3(item)
          ? Number(costoBase || 0) * FACTOR_NETO_ML_X3
          : precioPublico(costoBase, item, "digital") * 0.75
        ).toFixed(2)
      ),

      /*
       * Base del botón "Distri tienda física": Margrey y Zach
       * Automotriz, el precio de antes (costo × 2); las demás,
       * su Digital. Se le resta el % del botón.
       */
      precioBaseDistriTienda: Number(
        (usaEstrategiaX3(item)
          ? Number(costoBase || 0) * FACTOR_BASE_DISTRI_TIENDA
          : precioPublico(costoBase, item, "digital")
        ).toFixed(2)
      ),

      image: item.image || "",
      kitImage:
        getKitProductImage(item),
      kitVolumenMl: item.kitVolumenMl,

      description:
        mode === "unit"
          ? item.unitDescription ||
            item.description ||
            ""
          : item.description || "",

      mode,
      qty: Math.max(
        1,
        Number(qty || 1)
      ),
      unitPrice,
      tipoPrecio,
    };
  }

  function add(item, mode, qty) {
    const nuevaLinea = crearLineaCarrito(
      item,
      mode,
      qty
    );

    if (!nuevaLinea) return;

    setCart((prev) => {
      const existente = prev.find(
        (linea) => linea.key === nuevaLinea.key
      );

      if (existente) {
        return prev.map((linea) =>
          linea.key === nuevaLinea.key
            ? {
                ...linea,
                qty:
                  Number(linea.qty || 0) +
                  Number(qty || 1),

                /*
                 * También actualizamos la referencia
                 * en productos que ya estaban agregados.
                 */
                publicacionKey:
                  nuevaLinea.publicacionKey,
              }
            : linea
        );
      }

      return [...prev, nuevaLinea];
    });
  }

  /*
   * Contador del carrito para productos soloEnCarrito: pone la
   * cantidad exacta de su línea (0 la quita).
   */
  function setCantidadSoloCarrito(item, qty) {
    const n = Math.max(0, parseInt(qty, 10) || 0);

    setCart((prev) => {
      const existente = prev.find((l) => l.id === item.id);

      if (!existente) {
        if (n <= 0) return prev;
        const mode = getModoInicial(calcularPreciosProducto(item, tipoPrecio));
        const linea = crearLineaCarrito(item, mode, n);
        return linea ? [...prev, linea] : prev;
      }

      if (n <= 0) return prev.filter((l) => l.id !== item.id);

      return prev.map((l) => (l.id === item.id ? { ...l, qty: n } : l));
    });
  }

  function removeLine(key) {
    setCart((prev) => prev.filter((x) => x.key !== key));
  }

  // Al bajar de 1 la línea se quita sola, sin apretar "Quitar".
  function decLine(key) {
    setCart((prev) =>
      prev
        .map((x) =>
          x.key === key ? { ...x, qty: Number(x.qty || 1) - 1 } : x
        )
        .filter((x) => x.qty > 0)
    );
  }

  function incLine(key) {
    setCart((prev) =>
      prev.map((x) => (x.key === key ? { ...x, qty: x.qty + 1 } : x))
    );
  }

  function updateLineQty(key, qty) {
    const nextQty = Number(qty);

    setCart((prev) =>
      prev.map((x) =>
        x.key === key ? { ...x, qty: Math.max(1, nextQty || 1) } : x
      )
    );
  }

  function clearCart() {
    if (
      !cart.length &&
      microfibras === 0 &&
      esponjas === 0 &&
      microfibrasGrandes === 0 &&
      cubetas === 0 &&
      atomizadores === 0
    )
      return;

    setConfirmVaciar(true);
  }

  function confirmarVaciarCarrito() {
    setCart([]);
    setMicrofibras(0);
    setEsponjas(0);
    setMicrofibrasGrandes(0);
    setCubetas(0);
    setAtomizadores(0);
    setImagenKit("");
    setFaltantesImagenKit([]);
    setConfirmVaciar(false);
  }

  async function generarComboAleatorioMargrey({
    reemplazar = false,
  } = {}) {
  if (generandoComboAleatorio) {
    return;
  }

  /*
   * Si el carrito ya tiene algo, primero se pide
   * confirmación con una ventana dentro de la página.
   */
  if (
    !reemplazar &&
    (cart.length > 0 ||
      microfibras > 0 ||
      esponjas > 0 ||
      microfibrasGrandes > 0 ||
      cubetas > 0 ||
      atomizadores > 0)
  ) {
    setConfirmComboAleatorio(true);
    return;
  }

  setConfirmComboAleatorio(false);
  cerrarAviso();
  setGenerandoComboAleatorio(true);

  try {
    /*
     * 1. Tomamos únicamente productos Margrey.
     *
     * No usamos un límite de litros.
     * Si existe el PNG, puede entrar incluso
     * Car Wash galón.
     */
    const candidatosIniciales =
      products.filter((item) => {
        const esMargrey =
          getBrand(item) === "Margrey";

        const tienePrecio =
          Number(item.unitPrice || 0) >
            0 ||
          Number(item.price || 0) > 0;

        const tieneIdentificador =
          Boolean(
            item.kitImage ||
              item.id ||
              item.sku ||
              item.code
          );

        return (
          esMargrey &&
          tienePrecio &&
          tieneIdentificador
        );
      });

    /*
     * 2. Comprobamos cuáles PNG
     * existen realmente.
     */
    const comprobaciones =
      await Promise.all(
        candidatosIniciales.map(
          async (item) => {
            const kitImage =
              getKitProductImage(item);

            const existe =
              await existeImagenKit(
                kitImage
              );

            return {
              ...item,
              kitImage,
              tieneImagenKit:
                existe,
            };
          }
        )
      );

    const candidatosConImagen =
      comprobaciones.filter(
        (item) =>
          item.tieneImagenKit
      );

    if (
      candidatosConImagen.length < 3
    ) {
      mostrarAviso(
        "No se encontraron suficientes productos Margrey con PNG válido " +
          `(disponibles: ${candidatosConImagen.length}). ` +
          "Revisa los archivos dentro de public/assets/margrey/productos/.",
        "error"
      );

      return;
    }

    /*
     * 3. Agrupamos por nombre de producto.
     *
     * Así no puede seleccionar:
     * AUTO BRILLO A 500 ML
     * AUTO BRILLO A 1 LT
     *
     * dentro del mismo combo.
     */
    const grupos = new Map();

    candidatosConImagen.forEach(
      (item) => {
        const grupo =
          getGrupoComboAleatorio(
            item
          );

        if (!grupo) {
          return;
        }

        if (!grupos.has(grupo)) {
          grupos.set(grupo, []);
        }

        grupos.get(grupo).push(
          item
        );
      }
    );

    const gruposDisponibles =
      mezclarAleatoriamente(
        Array.from(
          grupos.entries()
        )
      );

    /*
     * El combo tendrá entre 3 y 6
     * productos distintos.
     */
    const minimoProductos = 3;

    const maximoProductos =
      Math.min(
        6,
        gruposDisponibles.length
      );

    const cantidadAleatoria =
      minimoProductos +
      Math.floor(
        Math.random() *
          (
            maximoProductos -
            minimoProductos +
            1
          )
      );

    /*
     * 4. De cada grupo elegimos
     * una sola presentación al azar.
     */
    const seleccionados =
      gruposDisponibles
        .slice(
          0,
          cantidadAleatoria
        )
        .map(
          ([, presentaciones]) => {
            const opciones =
              mezclarAleatoriamente(
                presentaciones
              );

            return opciones[0];
          }
        );

    /*
     * 5. Convertimos los productos
     * seleccionados al formato del carrito.
     */
    const nuevasLineas =
      seleccionados
        .map((item) => {
          /*
           * En Margrey usamos preferentemente
           * pieza individual.
           *
           * Cuando no existe unitPrice,
           * usamos la presentación completa.
           */
          const mode =
            Number(
              item.unitPrice || 0
            ) > 0
              ? "unit"
              : "pack";

          return crearLineaCarrito(
            item,
            mode,
            1
          );
        })
        .filter(Boolean);

    if (
      nuevasLineas.length < 3
    ) {
      mostrarAviso(
        "No fue posible crear el combo porque algunos productos no tienen un precio válido.",
        "error"
      );

      return;
    }

    setCart(nuevasLineas);

    /*
     * Adicionales del combo: siempre una cubeta,
     * un atomizador, una microfibra (normal o
     * grande, al azar) y de 1 a 4 esponjas.
     */
    const conMicrofibraGrande =
      Math.random() < 0.5;

    const cantidadEsponjas =
      1 + Math.floor(Math.random() * 4);

    setCubetas(1);
    setMicrofibras(conMicrofibraGrande ? 0 : 1);
    setMicrofibrasGrandes(
      conMicrofibraGrande ? 1 : 0
    );
    setEsponjas(cantidadEsponjas);
    setAtomizadores(1);

    /*
     * Limpiamos la imagen anterior para
     * evitar mostrar una composición vieja.
     */
    setImagenKit("");
    setFaltantesImagenKit([]);

    mostrarAviso(
      `Combo Margrey listo: ${nuevasLineas.length} productos, ` +
        `cubeta 19 L, atomizador, ${
          conMicrofibraGrande
            ? "microfibra grande"
            : "microfibra"
        } y ${cantidadEsponjas} esponja${
          cantidadEsponjas > 1 ? "s" : ""
        }. Ya puedes generar la imagen del kit.`,
      "exito"
    );
  } catch (error) {
    console.error(
      "Error generando combo aleatorio:",
      error
    );

    mostrarAviso(
      error.message ||
        "No se pudo generar el combo aleatorio.",
      "error"
    );
  } finally {
    setGenerandoComboAleatorio(
      false
    );
  }
}

  function updatePublicacionML(key, patch) {
    setPublicacionesML((prev) => {
      const next = {
        ...prev,
        [key]: {
          ...(prev[key] || {}),
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      };

      guardarPublicacionesML(next);
      return next;
    });
  }

  function editarComboML(key) {
    const combo = publicacionesML[key];

    if (!combo || !combo.isCombo) {
      alert("Solo se pueden editar los combos personalizados.");
      return;
    }

    const nuevoNombre = window.prompt(
      "Nombre del combo:",
      combo.product || "Combo personalizado"
    );

    if (nuevoNombre === null) return;

    const nuevaDescripcion = window.prompt(
      "Contenido del combo:",
      combo.description || ""
    );

    if (nuevaDescripcion === null) return;

    const nuevoTotalTexto = window.prompt(
      "Total interno del combo:",
      String(combo.total || 0)
    );

    if (nuevoTotalTexto === null) return;

    const nuevoTotal = Number(
      String(nuevoTotalTexto)
        .replace(/[$,\s]/g, "")
        .trim()
    );

    if (Number.isNaN(nuevoTotal) || nuevoTotal < 0) {
      alert("Escribe un total válido.");
      return;
    }

    updatePublicacionML(key, {
      product: nuevoNombre.trim() || "Combo personalizado",
      description: nuevaDescripcion.trim(),
      total: nuevoTotal,
    });

    alert("Combo actualizado correctamente.");
  }

  function eliminarComboML(key) {
    const combo = publicacionesML[key];

    if (!combo || !combo.isCombo) {
      alert("Solo se pueden eliminar los combos personalizados.");
      return;
    }

    const confirmar = window.confirm(
      `¿Eliminar el combo "${combo.product || "Combo personalizado"}"?\n\nEsta acción no se puede deshacer.`
    );

    if (!confirmar) return;

    setPublicacionesML((prev) => {
      const next = { ...prev };

      delete next[key];

      guardarPublicacionesML(next);

      return next;
    });
  }

  function crearMensajePublicacionML() {
  const productos = cart
    .map((linea) => {
      return `• ${linea.qty} × ${linea.product}${
        linea.description
          ? ` - ${linea.description}`
          : ""
      }`;
    })
    .join("\n");

  const extras = [
    microfibras > 0
      ? `• ${microfibras} × Microfibra${
          microfibras > 1 ? "s" : ""
        }`
      : null,

    esponjas > 0
      ? `• ${esponjas} × Esponja${
          esponjas > 1 ? "s" : ""
        }`
      : null,

    microfibrasGrandes > 0
      ? `• ${microfibrasGrandes} × ${
          microfibrasGrandes > 1
            ? "Microfibras grandes"
            : "Microfibra grande"
        } 55×90`
      : null,

    cubetas > 0
      ? `• ${cubetas} × Cubeta${
          cubetas > 1 ? "s" : ""
        } 19 L con tapa`
      : null,

    atomizadores > 0
      ? `• ${atomizadores} × Atomizador${
          atomizadores > 1 ? "es" : ""
        }`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  const textoPlataformas =
    plataformasMensaje
      .map((plataforma, index) => {
        return `
${index + 1}. ${plataforma.nombre || "Otra plataforma"}
🔗 Link:
${plataforma.link || "Pendiente de agregar"}

📌 Estado:
${plataforma.estado || "Pendiente"}

📝 Notas:
${plataforma.notas || "—"}
`.trim();
      })
      .join("\n\n");

  return `
✅ Publicación creada

📦 Producto / Combo:
${productos || "—"}

${
  extras
    ? `🧩 Extras incluidos:\n${extras}\n\n`
    : ""
}🛒 Plataformas:

${textoPlataformas || "Sin plataformas agregadas"}

💰 Total interno:
${peso(total)}
`.trim();
}

  async function copiarMensajePublicacionML() {
    if (
      !cart.length &&
      microfibras === 0 &&
      esponjas === 0 &&
      microfibrasGrandes === 0 &&
      cubetas === 0 &&
      atomizadores === 0
    ) {
      alert("Agrega productos o extras antes de copiar el mensaje.");
      return;
    }

    const mensaje = crearMensajePublicacionML();

    try {
      await navigator.clipboard.writeText(mensaje);
      alert("Mensaje copiado. Ahora pégalo en tu grupo de WhatsApp.");
    } catch (error) {
      console.error(error);
      alert("No se pudo copiar automáticamente. Revisa la consola.");
    }
  }

  function cambiarKitConMarcaAgua(valor) {
    setKitConMarcaAgua(valor);

    try {
      localStorage.setItem(KIT_MARCA_AGUA_KEY, valor ? "1" : "0");
    } catch {
      // Sin acceso a localStorage: la opción no se recuerda.
    }

    // Si ya hay una imagen, se vuelve a generar con la nueva opción.
    if (imagenKit && !generandoImagenKit) {
      generarImagenKit({ conMarcaAgua: valor, sinAvisos: true });
    }
  }

  async function generarImagenKit(opciones = {}) {
  const conMarcaAgua =
    typeof opciones.conMarcaAgua === "boolean"
      ? opciones.conMarcaAgua
      : kitConMarcaAgua;
  const sinAvisos = opciones.sinAvisos === true;

  if (
    !cart.length &&
    microfibras === 0 &&
    esponjas === 0 &&
    microfibrasGrandes === 0 &&
    cubetas === 0 &&
    atomizadores === 0
  ) {
    alert(
      "Agrega productos o adicionales antes de generar la imagen."
    );

    return;
  }

  const cantidadProductos =
    cart.reduce(
      (acc, item) =>
        acc +
        Number(item.qty || 0),
      0
    );

  const cantidadAccesorios =
    Number(microfibras || 0) +
    Number(esponjas || 0) +
    Number(microfibrasGrandes || 0) +
    Number(atomizadores || 0);

  if (
    !sinAvisos &&
    cantidadProductos >
    MAX_KIT_PRODUCTS
  ) {
    const continuar =
      window.confirm(
        `El kit contiene ${cantidadProductos} productos.\n\n` +
          `La imagen mostrará hasta ${MAX_KIT_PRODUCTS} productos, repartidos entre todos los del carrito.\n\n` +
          "¿Deseas continuar?"
      );

    if (!continuar) return;
  }

  if (
    !sinAvisos &&
    cantidadAccesorios >
    MAX_KIT_ACCESSORIES
  ) {
    const continuar =
      window.confirm(
        `El kit contiene ${cantidadAccesorios} adicionales.\n\n` +
          `La imagen mostrará hasta ${MAX_KIT_ACCESSORIES} adicionales, repartidos entre todos los tipos.\n\n` +
          "¿Deseas continuar?"
      );

    if (!continuar) return;
  }

  setGenerandoImagenKit(true);
  setFaltantesImagenKit([]);

  try {
    const resultado =
      await generarImagenKitCanvas({
        cart,
        microfibras,
        esponjas,
        microfibrasGrandes,
        cubetas,
        atomizadores,
        conMarcaAgua,
      });

    setImagenKit(
      resultado.dataUrl
    );

    setFaltantesImagenKit(
      resultado.faltantes
    );

    if (
      resultado.faltantes.length > 0
    ) {
      const nombres =
        resultado.faltantes
          .map(
            (item) =>
              item.sku ||
              item.name ||
              "Sin nombre"
          )
          .join(", ");

      const porTiempo =
        resultado.faltantes.some(
          (item) => item.motivo === "tiempo"
        );

      alert(
        `Imagen generada, pero faltaron algunas piezas:\n\n${nombres}\n\n` +
          (porTiempo
            ? "Algunas imágenes tardaron demasiado en cargar. Revisa tu conexión y vuelve a generar."
            : "Revisa los PNG dentro de public/assets/.")
      );
    }
  } catch (error) {
    console.error(
      "Error generando imagen del kit:",
      error
    );

    alert(
      error.message ||
        "No se pudo generar la imagen del kit."
    );
  } finally {
    setGenerandoImagenKit(false);
  }
}

function descargarImagenKit() {
  if (!imagenKit) {
    alert(
      "Primero genera la imagen del kit."
    );

    return;
  }

  descargarDataUrl(
    imagenKit,
    `kit-margrey-${Date.now()}-1200x1200.png`
  );
}

  function guardarComboEnPublicaciones() {
  if (
    !cart.length &&
    microfibras === 0 &&
    esponjas === 0 &&
    microfibrasGrandes === 0 &&
    cubetas === 0 &&
    atomizadores === 0
  ) {
    alert(
      "Agrega productos o extras antes de guardar el combo."
    );

    return;
  }

  const key = `combo-${Date.now()}`;

  const descripcionCombo = [
    ...cart.map(
      (linea) =>
        `${linea.qty} × ${linea.product}${
          linea.description
            ? ` - ${linea.description}`
            : ""
        }`
    ),

    microfibras > 0
      ? `${microfibras} × Microfibra${
          microfibras > 1 ? "s" : ""
        }`
      : null,

    esponjas > 0
      ? `${esponjas} × Esponja${
          esponjas > 1 ? "s" : ""
        }`
      : null,

    microfibrasGrandes > 0
      ? `${microfibrasGrandes} × ${
          microfibrasGrandes > 1
            ? "Microfibras grandes"
            : "Microfibra grande"
        } 55×90`
      : null,

    cubetas > 0
      ? `${cubetas} × Cubeta${
          cubetas > 1 ? "s" : ""
        } 19 L con tapa`
      : null,

    atomizadores > 0
      ? `${atomizadores} × Atomizador${
          atomizadores > 1 ? "es" : ""
        }`
      : null,
  ]
    .filter(Boolean)
    .join(" + ");

  updatePublicacionML(key, {
    product: "Combo personalizado",
    brand: "Multiplataforma",
    sku: key,
    code: "",
    description: descripcionCombo,
    total,
    isCombo: true,
    plataformas: [],
  });

  alert(
    "Combo guardado. Ahora puedes agregar una o varias plataformas desde Publicaciones."
  );
}

    return (
    <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col scroll-smooth">
      {aviso && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4 ${
            esPantallaChica && carritoMovilAbierto
              ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]"
              : "top-4"
          }`}
        >
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border p-4 text-sm shadow-lg ${
              aviso.tipo === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : aviso.tipo === "exito"
                ? "border-green-200 bg-green-50 text-green-800"
                : "border-gray-200 bg-white text-gray-800"
            }`}
          >
            <p className="flex-1 leading-snug">{aviso.mensaje}</p>

            <button
              type="button"
              onClick={cerrarAviso}
              aria-label="Cerrar aviso"
              className="-m-1 rounded-lg p-1 text-lg leading-none opacity-70 hover:opacity-100"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {confirmComboAleatorio && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-combo-titulo"
          aria-describedby="confirm-combo-descripcion"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h2
              id="confirm-combo-titulo"
              className="text-lg font-semibold text-gray-900"
            >
              ¿Reemplazar el carrito con un combo aleatorio?
            </h2>

            <p
              id="confirm-combo-descripcion"
              className="mt-2 text-sm text-gray-600"
            >
              Se quitarán los productos y adicionales que tienes ahora.
            </p>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmComboAleatorio(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={() =>
                  generarComboAleatorioMargrey({
                    reemplazar: true,
                  })
                }
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Sí, reemplazar
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmVaciar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-vaciar-titulo"
          aria-describedby="confirm-vaciar-descripcion"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h2
              id="confirm-vaciar-titulo"
              className="text-lg font-semibold text-gray-900"
            >
              ¿Vaciar toda la cotización?
            </h2>

            <p
              id="confirm-vaciar-descripcion"
              className="mt-2 text-sm text-gray-600"
            >
              Se eliminarán todos los productos, accesorios y la imagen del kit.
            </p>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmVaciar(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={confirmarVaciarCarrito}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
              >
                Sí, vaciar
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 bg-[#FF1419] text-white border-b border-red-700 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3">
          {/* =========================
              FILA PRINCIPAL
          ========================== */}
          <div
            className={`grid items-center gap-3 ${
              navColapsada
                ? "grid-cols-[auto_minmax(0,1fr)_auto_auto_auto]"
                : "grid-cols-1 lg:grid-cols-[auto_1fr_auto]"
            }`}
          >
            {/* LOGO Y NOMBRE */}
            <div className="flex items-center gap-3 min-w-0">
              <img
                className={`rounded-lg object-cover shrink-0 ${
                  navColapsada
                    ? "w-9 h-9"
                    : "w-11 h-11"
                }`}
                src="https://res.cloudinary.com/dl2s0vpwb/image/upload/v1781551142/Margrey_2025_atwtf1.jpg"
                alt="DTUP"
              />

              <div
                className={`min-w-0 ${
                  navColapsada
                    ? "hidden sm:block"
                    : "block"
                }`}
              >
                <h2 className="font-bold leading-tight truncate">
                  Cotizador DTUP ZACH
                </h2>

                {!navColapsada && (
                  <div className="text-[11px] text-red-100 leading-tight">
                    Comercializadora DTUP
                  </div>
                )}
              </div>
            </div>

            {/* BUSCADOR */}
            <div
              className={
                navColapsada
                  ? "min-w-0"
                  : "w-full lg:px-4"
              }
            >
              <div className="relative">
                <span className="absolute inset-y-0 left-3 flex items-center text-gray-400 pointer-events-none">
                  <i className="fas fa-search text-sm" />
                </span>

                <input
                  type="search"
                  className="w-full border border-white/30 bg-white text-gray-900 rounded-xl pl-10 pr-10 py-2.5 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-white/70"
                  placeholder={
                    navColapsada
                      ? "Buscar..."
                      : "Buscar producto, SKU, código o descripción..."
                  }
                  value={q}
                  onChange={(event) =>
                    setQ(event.target.value)
                  }
                />

                {q && (
                  <button
                    type="button"
                    onClick={() => setQ("")}
                    className="absolute inset-y-0 right-2 px-2 flex items-center text-gray-400 hover:text-red-600"
                    aria-label="Limpiar búsqueda"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            {/* VISTAS - SOLO MODO COMPLETO */}
            {!navColapsada && (
              <div className="flex items-center justify-between lg:justify-end gap-3">
                <div className="flex rounded-xl overflow-hidden border border-white/50 bg-red-600/30">
                  {[
                    { valor: "cotizador", texto: "Cotizador" },
                    { valor: "detalles", texto: "Detalles" },
                    ...(PUBLICACIONES_HABILITADAS
                      ? [{ valor: "publicaciones", texto: "Publicaciones" }]
                      : []),
                  ].map((opcion) => (
                    <button
                      key={opcion.valor}
                      type="button"
                      onClick={() => setModo(opcion.valor)}
                      aria-pressed={modo === opcion.valor}
                      className={`px-4 py-2 text-sm font-medium transition ${
                        modo === opcion.valor
                          ? "bg-white text-[#FF1419]"
                          : "text-white hover:bg-white/10"
                      }`}
                    >
                      {opcion.texto}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setNavColapsada(true)
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/40 bg-white/10 hover:bg-white/20 px-3 py-2 text-sm transition"
                  title="Colapsar navegación"
                >
                  <i className="fas fa-chevron-up" />

                  <span className="hidden xl:inline">
                    Contraer
                  </span>
                </button>
              </div>
            )}

            {/* COTIZADOR / DETALLES - MODO COMPACTO */}
            {navColapsada && (
              <button
                type="button"
                onClick={() =>
                  setModo(modo === "detalles" ? "cotizador" : "detalles")
                }
                aria-label={
                  modo === "detalles"
                    ? "Volver al cotizador"
                    : "Ver detalles de productos"
                }
                title={
                  modo === "detalles"
                    ? "Volver al cotizador"
                    : "Detalles de productos"
                }
                className="h-10 px-2.5 rounded-xl border border-white/40 bg-white/10 hover:bg-white/20 flex items-center justify-center gap-2 text-sm font-medium transition"
              >
                <i
                  className={`fas ${
                    modo === "detalles" ? "fa-calculator" : "fa-book-open"
                  }`}
                />
                <span className="hidden sm:inline">
                  {modo === "detalles" ? "Cotizador" : "Detalles"}
                </span>
              </button>
            )}

            {/* CARRITO - MODO COMPACTO */}
            {navColapsada && (
              <button
                type="button"
                onClick={goToCart}
                aria-label="Ir al carrito"
                className="relative w-10 h-10 rounded-xl hover:bg-white/15 flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-white/60"
              >
                <i className="fas fa-shopping-cart text-xl" />

                {cartQty > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-5 h-5 flex items-center justify-center bg-yellow-300 text-black text-[10px] font-bold rounded-full px-1">
                    {cartQty > 99
                      ? "99+"
                      : cartQty}
                  </span>
                )}
              </button>
            )}

            {/* EXPANDIR - MODO COMPACTO */}
            {navColapsada && (
              <button
                type="button"
                onClick={() =>
                  setNavColapsada(false)
                }
                className="w-10 h-10 rounded-xl border border-white/40 bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
                title="Mostrar filtros"
                aria-label="Expandir navegación"
              >
                <i className="fas fa-sliders-h" />
              </button>
            )}
          </div>

          {/* =========================
              CONTROLES COMPLETOS
          ========================== */}
          {!navColapsada && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] gap-3 items-end">
              <label className="block min-w-0">
                <span className="block text-[11px] font-medium text-red-100 mb-1">
                  Tipo de precio
                </span>

                <select
                  className="w-full border border-white/30 bg-white text-gray-900 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white/70"
                  value={tipoPrecio}
                  onChange={(event) =>
                    setTipoPrecio(
                      event.target.value
                    )
                  }
                >
                  <option value="distribuidor">
                    Distribuidor
                  </option>

                  <option value="mayoreo">
                    Mayoreo
                  </option>

                  {MOSTRADOR_VISIBLE && (
                    <option value="mostrador">
                      Mostrador
                    </option>
                  )}

                  <option value="digital">
                    Digital
                  </option>
                </select>
              </label>

              <label className="block min-w-0">
                <span className="block text-[11px] font-medium text-red-100 mb-1">
                  Marca
                </span>

                <select
                  className="w-full border border-white/30 bg-white text-gray-900 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white/70"
                  value={brand}
                  onChange={(event) => {
                    setBrand(
                      event.target.value
                    );

                    setCategory("todas");
                    setUnidadFiltro("todas");
                  }}
                >
                  {brands.map((itemBrand) => (
                    <option
                      key={itemBrand}
                      value={itemBrand}
                    >
                      {itemBrand === "todas"
                        ? "Todas las marcas"
                        : itemBrand}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block min-w-0">
                <span className="block text-[11px] font-medium text-red-100 mb-1">
                  Categoría
                </span>

                <select
                  className="w-full border border-white/30 bg-white text-gray-900 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white/70"
                  value={category}
                  onChange={(event) => {
                    setCategory(
                      event.target.value
                    );

                    setUnidadFiltro("todas");
                  }}
                >
                  {categories.map(
                    (itemCategory) => (
                      <option
                        key={itemCategory}
                        value={itemCategory}
                      >
                        {itemCategory ===
                        "todas"
                          ? "Todas las categorías"
                          : itemCategory}
                      </option>
                    )
                  )}
                </select>
              </label>

              <label className="block min-w-0">
                <span className="block text-[11px] font-medium text-red-100 mb-1">
                  Unidad
                </span>

                <select
                  className="w-full border border-white/30 bg-white text-gray-900 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white/70"
                  value={unidadFiltro}
                  onChange={(event) =>
                    setUnidadFiltro(
                      event.target.value
                    )
                  }
                >
                  {unidadesDisponibles.map(
                    (unidad) => (
                      <option
                        key={unidad}
                        value={unidad}
                      >
                        {unidad === "todas"
                          ? "Todas las unidades"
                          : getUnidadLabel(
                              unidad
                            )}
                      </option>
                    )
                  )}
                </select>
              </label>

              {/* CARRITO COMPLETO */}
              <button
                type="button"
                onClick={goToCart}
                aria-label="Ir al carrito"
                className="relative h-10 min-w-11 rounded-xl border border-white/40 bg-white/10 hover:bg-white/20 flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-white/60"
              >
                <i className="fas fa-shopping-cart text-xl" />

                {cartQty > 0 && (
                  <span className="absolute -top-2 -right-2 min-w-5 h-5 flex items-center justify-center bg-yellow-300 text-black text-[10px] font-bold rounded-full px-1">
                    {cartQty > 99
                      ? "99+"
                      : cartQty}
                  </span>
                )}
              </button>
            </div>
          )}

          {/* =========================
              FILTROS ACTIVOS
          ========================== */}
          {!navColapsada &&
            (q ||
              brand !== "todas" ||
              category !== "todas" ||
              unidadFiltro !== "todas") && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-red-100">
                  Filtros activos:
                </span>

                {q && (
                  <span className="rounded-full bg-white/20 px-3 py-1">
                    Búsqueda: {q}
                  </span>
                )}

                {brand !== "todas" && (
                  <span className="rounded-full bg-white/20 px-3 py-1">
                    Marca: {brand}
                  </span>
                )}

                {category !== "todas" && (
                  <span className="rounded-full bg-white/20 px-3 py-1">
                    Categoría: {category}
                  </span>
                )}

                {unidadFiltro !== "todas" && (
                  <span className="rounded-full bg-white/20 px-3 py-1">
                    Unidad:{" "}
                    {getUnidadLabel(
                      unidadFiltro
                    )}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    setBrand("todas");
                    setCategory("todas");
                    setUnidadFiltro("todas");
                  }}
                  className="rounded-full bg-white text-[#FF1419] px-3 py-1 font-medium hover:bg-red-50"
                >
                  Limpiar filtros
                </button>
              </div>
            )}
        </div>
      </header>

      <ModalGaleria producto={productoGaleria} onCerrar={cerrarGaleria} />

            {modo === "detalles" ? (
        <VistaDetalles
          fichaSolicitada={fichaSolicitada}
          filtered={filtered}
          todosLosProductos={productosConPrecio}
        />
      ) : modo === "cotizador" || !PUBLICACIONES_HABILITADAS ? (
        <VerFichaContext.Provider value={verFicha}>
        <GaleriaContext.Provider value={setProductoGaleria}>
        <VistaCotizador
          lineKeyFor={makeLineKey}
          carritoMovilAbierto={carritoMovilAbierto}
          setCarritoMovilAbierto={setCarritoMovilAbierto}
          abrirCarritoMovil={abrirCarritoMovil}
          cerrarCarritoMovil={cerrarCarritoMovil}
          hayDialogo={confirmVaciar || confirmComboAleatorio}
          cerrarDialogos={() => {
            setConfirmVaciar(false);
            setConfirmComboAleatorio(false);
          }}
          filtered={filteredCotizador}
          productosSoloCarrito={productosSoloCarrito}
          setCantidadSoloCarrito={setCantidadSoloCarrito}
          tipoPrecio={tipoPrecio}
          add={add}
          cart={cart}
          cartRef={cartRef}
          clearCart={clearCart}
          decLine={decLine}
          incLine={incLine}
          updateLineQty={updateLineQty}
          removeLine={removeLine}
          subtotalBase={subtotalBase}
          descuento={descuento}
          descuentoPercent={descuentoPercent}
          setDescuentoPercent={setDescuentoPercent}
          distriTiendaActivo={distriTiendaActivo}
          setDistriTiendaActivo={setDistriTiendaActivo}
          distriTiendaPercent={distriTiendaPercent}
          setDistriTiendaPercent={setDistriTiendaPercent}
          opcionesDescuento={opcionesDescuento}
          subtotal={subtotal}
          microfibras={microfibras}
          setMicrofibras={setMicrofibras}
          esponjas={esponjas}
          setEsponjas={setEsponjas}
          microfibrasGrandes={microfibrasGrandes}
          setMicrofibrasGrandes={setMicrofibrasGrandes}
          cubetas={cubetas}
          atomizadores={atomizadores}
          setCubetas={setCubetas}
          setAtomizadores={setAtomizadores}
          PRECIO_MICRO={PRECIO_MICRO}
          PRECIO_ESPONJA={PRECIO_ESPONJA}
          PRECIO_MICRO_GRANDE={PRECIO_MICRO_GRANDE}
          PRECIO_CUBETA={PRECIO_CUBETA}
          PRECIO_ATOMIZADOR={PRECIO_ATOMIZADOR}
          total={total}
          cotiza={cotiza}
          setCotiza={setCotiza}
          brand={brand}
          generarComboAleatorioMargrey={
            generarComboAleatorioMargrey
          }
          generandoComboAleatorio={
            generandoComboAleatorio
          }
          guardarComboEnPublicaciones={
            guardarComboEnPublicaciones
          }
          imagenKit={imagenKit}
          generandoImagenKit={
            generandoImagenKit
          }
          faltantesImagenKit={
            faltantesImagenKit
          }
          generarImagenKit={
            generarImagenKit
          }
          kitConMarcaAgua={kitConMarcaAgua}
          cambiarKitConMarcaAgua={cambiarKitConMarcaAgua}
          descargarImagenKit={
            descargarImagenKit
          }
        />
        </GaleriaContext.Provider>
        </VerFichaContext.Provider>
      ) : (
        <VistaPublicacionesML
          productos={productosPublicacion}
          publicacionesML={
            publicacionesML
          }
          updatePublicacionML={
            updatePublicacionML
          }
          totalPublicados={
            totalPublicados
          }
          tipoPrecio={tipoPrecio}
          add={add}
          editarComboML={editarComboML}
          eliminarComboML={
            eliminarComboML
          }
          cart={cart}
          clearCart={clearCart}
          microfibras={microfibras}
          setMicrofibras={
            setMicrofibras
          }
          esponjas={esponjas}
          setEsponjas={setEsponjas}
          microfibrasGrandes={
            microfibrasGrandes
          }
          setMicrofibrasGrandes={
            setMicrofibrasGrandes
          }
          cubetas={cubetas}
          atomizadores={atomizadores}
          setCubetas={setCubetas}
          setAtomizadores={setAtomizadores}
          PRECIO_MICRO={PRECIO_MICRO}
          PRECIO_ESPONJA={
            PRECIO_ESPONJA
          }
          PRECIO_MICRO_GRANDE={
            PRECIO_MICRO_GRANDE
          }
          PRECIO_CUBETA={
            PRECIO_CUBETA
          }
          PRECIO_ATOMIZADOR={
            PRECIO_ATOMIZADOR
          }
          total={total}
          plataformasMensaje={
            plataformasMensaje
          }
          setPlataformasMensaje={
            setPlataformasMensaje
          }
          copiarMensajePublicacionML={
            copiarMensajePublicacionML
          }
          
        />
      )}

      <footer className="bg-[#FF1419] text-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span>
            © {new Date().getFullYear()} DTUP ·
            Comercializadora DTUP
          </span>

          <a
            className="underline decoration-white/60 hover:decoration-white"
            href="mailto:comercializadoradtup@hotmail.com"
          >
            Soporte:
            comercializadoradtup@hotmail.com
          </a>
        </div>
      </footer>
        </div>
  );
}

function extraerPesoKgTexto(texto = "") {
  const normalizado = quitarCodigoColor(String(texto).toUpperCase());
  const kg = normalizado.match(/(\d+(?:[.,]\d+)?)\s*(?:KG|KGS)\b/);
  if (kg) return Number(kg[1].replace(",", "."));

  const gramos = normalizado.match(/(\d+(?:[.,]\d+)?)\s*(?:GR|GRS|G)\b/);
  if (gramos) return Number(gramos[1].replace(",", ".")) / 1000;

  const litros = normalizado.match(/(\d+(?:[.,]\d+)?)\s*(?:LT|LTS|L)\b/);
  if (litros) return Number(litros[1].replace(",", "."));

  const ml = normalizado.match(/(\d+(?:[.,]\d+)?)\s*ML\b/);
  if (ml) return Number(ml[1].replace(",", ".")) / 1000;

  return 0.3;
}

function estimarPesoPaqueteKg(cart = [], microfibras = 0, esponjas = 0, microfibrasGrandes = 0, cubetas = 0, atomizadores = 0) {
  const pesoProductos = cart.reduce((acumulado, item) => {
    const pesoContenido = extraerPesoKgTexto(item.description || "");
    const pesoEnvase = pesoContenido <= 0.6 ? 0.08 : pesoContenido <= 2 ? 0.15 : 0.3;
    return acumulado + (pesoContenido + pesoEnvase) * getPiezasLinea(item);
  }, 0);

  const pesoAccesorios =
    Number(microfibras || 0) * 0.05 + Number(esponjas || 0) * 0.01 +
    Number(microfibrasGrandes || 0) * 0.12 + Number(cubetas || 0) * 1.1 +
    Number(atomizadores || 0) * 0.04;

  // 150 g aproximados de caja y protección.
  return Math.max(0.1, Number((pesoProductos + pesoAccesorios + 0.15).toFixed(2)));
}

// Piezas físicas que salen en el envío: una caja de 12 cuenta 12.
function getPiezasLinea(item = {}) {
  return (
    Math.max(1, Number(item.qty || 1)) *
    Math.max(1, Number(item.piezasPorEnvio || 1))
  );
}

function calcularPaqueteMLCarrito(cart = [], microfibras = 0, esponjas = 0, microfibrasGrandes = 0, cubetas = 0, atomizadores = 0) {
  const lineasConDatosML = cart.filter(
    (item) => item.dim && item.pesoUnitarioKg
  );

  if (
    lineasConDatosML.length === 1 &&
    cart.length === 1 &&
    Number(microfibras || 0) === 0 &&
    Number(esponjas || 0) === 0 &&
    Number(microfibrasGrandes || 0) === 0 &&
    Number(cubetas || 0) === 0 &&
    Number(atomizadores || 0) === 0
  ) {
    const item = lineasConDatosML[0];
    return pesoFacturable(
      item.dim,
      item.pesoUnitarioKg,
      getPiezasLinea(item)
    );
  }

  const bultos = [];
  let pesoContenidoKg = 0;

  cart.forEach((item) => {
    const cantidad = getPiezasLinea(item);
    const dim = item.dim || (() => {
      const kg = extraerPesoKgTexto(item.description || "");
      const lado = Math.max(6, Math.cbrt(Math.max(0.1, kg) * 1000));
      return [lado, lado, lado];
    })();
    const pesoUnitario = item.pesoUnitarioKg || (() => {
      const contenido = extraerPesoKgTexto(item.description || "");
      return contenido + (contenido <= 0.6 ? 0.08 : contenido <= 2 ? 0.15 : 0.3);
    })();

    bultos.push({ dim, cantidad });
    pesoContenidoKg += pesoUnitario * cantidad;
  });

  if (Number(microfibras || 0) > 0) {
    bultos.push({ dim: [20, 20, 2], cantidad: Number(microfibras) });
    pesoContenidoKg += Number(microfibras) * 0.05;
  }
  if (Number(esponjas || 0) > 0) {
    bultos.push({ dim: [12, 8, 4], cantidad: Number(esponjas) });
    pesoContenidoKg += Number(esponjas) * 0.01;
  }
  if (Number(microfibrasGrandes || 0) > 0) {
    bultos.push({ dim: [30, 20, 4], cantidad: Number(microfibrasGrandes) });
    pesoContenidoKg += Number(microfibrasGrandes) * 0.12;
  }
  if (Number(atomizadores || 0) > 0) {
    bultos.push({ dim: [26, 10, 5], cantidad: Number(atomizadores) });
    pesoContenidoKg += Number(atomizadores) * 0.04;
  }

  const volumenDemasBultos = bultos.reduce(
    (total, bulto) =>
      total + bulto.dim[0] * bulto.dim[1] * bulto.dim[2] * bulto.cantidad,
    0
  );

  // Los productos viajan dentro de la cubeta: la caja mide al menos lo que
  // la cubeta, pero su volumen no se suma al de los demás bultos.
  let volumenCubetas = 0;
  if (Number(cubetas || 0) > 0) {
    bultos.push({ dim: [32, 32, 40], cantidad: Number(cubetas) });
    pesoContenidoKg += Number(cubetas) * 1.1;
    volumenCubetas = 32 * 32 * 40 * Number(cubetas);
  }

  const volumenProductos = Math.max(volumenDemasBultos, volumenCubetas);
  const maximos = bultos.reduce(
    (max, bulto) => {
      const ordenadas = [...bulto.dim].sort((a, b) => a - b);
      return max.map((valor, i) => Math.max(valor, ordenadas[i]));
    },
    [1, 1, 1]
  );

  const objetivo = Math.cbrt(Math.max(1, volumenProductos));
  const interiorL = Math.max(maximos[2], objetivo);
  const interiorW = Math.max(maximos[1], Math.sqrt(volumenProductos / interiorL));
  const interiorH = Math.max(maximos[0], volumenProductos / (interiorL * interiorW));
  const caja = [interiorL + 2, interiorW + 2, interiorH + 2]
    .sort((a, b) => b - a)
    .map((n) => Number(n.toFixed(1)));
  const volumetrico = Number((caja[0] * caja[1] * caja[2] / 5000).toFixed(2));
  const pesoTextoKg = !lineasConDatosML.length
    ? estimarPesoPaqueteKg(cart, microfibras, esponjas, microfibrasGrandes, cubetas, atomizadores) + 0.5
    : 0;
  const fisico = Number(
    Math.max(pesoContenidoKg + 0.15 + 0.5, pesoTextoKg).toFixed(2)
  );

  return {
    fisico,
    caja,
    volumetrico,
    kg: Math.max(fisico, volumetrico),
    manda: volumetrico > fisico ? "volumen" : "peso",
  };
}

// Categoría sugerida para la publicación: la más cara de las del carrito.
// Sin categoría regresa null (antes caía en abrillantadores 9%).
// Si el carrito arma un kit (varias líneas, varias piezas o extras) con
// un producto cuya categoría solo vale para la pieza sola, no sugiere:
// la categoría del kit depende de lo que se entrega y se elige a mano.
function getCategoriaMLCarrito(cart = [], tipo = "clasica", hayExtras = false) {
  const esKit =
    hayExtras || cart.length > 1 || cart.some((item) => Number(item.qty || 0) > 1);
  if (esKit && cart.some((item) => item.categoriaSoloPiezaML)) return null;
  const pct = (categoria) => {
    try {
      return comision(categoria, tipo);
    } catch {
      const c = CATEGORIAS_ML[categoria];
      return (tipo === "premium" ? c?.premiumMenor149 : c?.clasicaMenor149) ?? -1;
    }
  };
  const categorias = cart.map((item) => item.categoria).filter(Boolean);
  if (!categorias.length) return null;
  return categorias.reduce((mayor, actual) =>
    pct(actual) > pct(mayor) ? actual : mayor
  );
}

function intentarML(fn) {
  try {
    return { ok: fn() };
  } catch (e) {
    return { error: e.message };
  }
}

const REPUTACION_ML_STORAGE_KEY = "cotizador_ml_reputacion";

// Almacenamiento Full por unidad por día desde el 14-sep-2026 (fuente de
// terceros, por confirmar en la cuenta). El stock antiguo paga aparte.
const COSTO_FULL_DIA_ML = {
  chico: 0.01,
  mediano: 0.06,
  grande: 0.17,
  extragrande: 0.5,
};

function VistaCotizador({
  filtered,
  productosSoloCarrito = [],
  setCantidadSoloCarrito,
  tipoPrecio,
  add,
  cart,
  cartRef,
  clearCart,
  decLine,
  incLine,
  updateLineQty,
  removeLine,
  subtotalBase,
  descuento,
  descuentoPercent,
  setDescuentoPercent,
  distriTiendaActivo,
  setDistriTiendaActivo,
  distriTiendaPercent,
  setDistriTiendaPercent,
  opcionesDescuento,
  subtotal,
  microfibras,
  setMicrofibras,
  esponjas,
  setEsponjas,
  microfibrasGrandes,
  setMicrofibrasGrandes,
  cubetas,
  atomizadores,
  setCubetas,
  setAtomizadores,
  PRECIO_MICRO,
  PRECIO_ESPONJA,
  PRECIO_MICRO_GRANDE,
  PRECIO_CUBETA,
  PRECIO_ATOMIZADOR,
  total,
  cotiza,
  setCotiza,
  brand,
  guardarComboEnPublicaciones,
  imagenKit,
  generandoImagenKit,
  faltantesImagenKit,
  generarImagenKit,
  kitConMarcaAgua = true,
  cambiarKitConMarcaAgua,
  descargarImagenKit,
  generarComboAleatorioMargrey,
  generandoComboAleatorio,
  lineKeyFor,
  carritoMovilAbierto,
  setCarritoMovilAbierto,
  abrirCarritoMovil,
  cerrarCarritoMovil,
  hayDialogo,
  cerrarDialogos,
}) {
  const esPantallaChica = useEsPantallaChica();
  const panelCarrito = esPantallaChica;
  const seleccion = useSeleccionProductos(add, tipoPrecio);
  const botonVolverRef = useRef(null);
  const panelListo = usePanelCarritoMovil({
    abierto: panelCarrito && carritoMovilAbierto,
    setAbierto: setCarritoMovilAbierto,
    cerrar: cerrarCarritoMovil,
    hayDialogo,
    cerrarDialogos,
    enfocarRef: botonVolverRef,
  });

  // Si la pantalla crece a tamaño de computadora, el panel se cierra.
  useEffect(() => {
    if (!esPantallaChica && carritoMovilAbierto) cerrarCarritoMovil();
  }, [esPantallaChica, carritoMovilAbierto, cerrarCarritoMovil]);
  const [mostrarResumenCarrito, setMostrarResumenCarrito] = useState(true);
  const [mostrarImagenKit, setMostrarImagenKit] = useState(true);
  const [tipoPublicacionML, setTipoPublicacionML] = useState("clasica");
  const paqueteMLEstimado = calcularPaqueteMLCarrito(
    cart,
    microfibras,
    esponjas,
    microfibrasGrandes,
    cubetas,
    atomizadores
  );
  const pesoEstimadoKg = paqueteMLEstimado.kg;
  const [pesoPaqueteKg, setPesoPaqueteKg] = useState(pesoEstimadoKg);
  useEffect(() => {
    setPesoPaqueteKg(pesoEstimadoKg);
  }, [pesoEstimadoKg]);
  // Calculadora ML (tarifas vigentes al 1-dic-2026).
  const [categoriaMLElegida, setCategoriaMLElegida] = useState("");
  const [comisionRealML, setComisionRealML] = useState("");
  const [ofrecerEnvioGratisML, setOfrecerEnvioGratisML] = useState(false);
  const [reputacionML, setReputacionML] = useState(() => {
    try {
      return localStorage.getItem(REPUTACION_ML_STORAGE_KEY) || "verde";
    } catch {
      return "verde";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(REPUTACION_ML_STORAGE_KEY, reputacionML);
    } catch {
      // Sin acceso a localStorage: la reputación no se recuerda.
    }
  }, [reputacionML]);
  const [ivaML, setIvaML] = useState("auto");
  const [precioManualML, setPrecioManualML] = useState("");
  // Botón "ML": abre la calculadora sin descontar el carrito.
  const [mostrarCalculadoraML, setMostrarCalculadoraML] = useState(false);
  // "Quiero recibir": cambia el neto objetivo calculado.
  const [netoManualML, setNetoManualML] = useState("");
  const [margenMinimoML, setMargenMinimoML] = useState("");
  const [costoManualML, setCostoManualML] = useState("");
  const [costosVentaML, setCostosVentaML] = useState({
    publicidad: "",
    empaque: "",
    devoluciones: "",
    fullTamano: "chico",
    fullDias: "",
  });

  const hayExtrasML =
    Number(microfibras || 0) + Number(esponjas || 0) + Number(microfibrasGrandes || 0) +
      Number(cubetas || 0) + Number(atomizadores || 0) > 0;
  const categoriaSugeridaML = getCategoriaMLCarrito(cart, tipoPublicacionML, hayExtrasML);
  const kitSinCategoriaSugeridaML =
    !categoriaSugeridaML && cart.some((item) => item.categoriaSoloPiezaML);
  const categoriaML = categoriaMLElegida || categoriaSugeridaML;
  const comisionRealNumML =
    comisionRealML !== "" && Number.isFinite(Number(comisionRealML))
      ? Number(comisionRealML)
      : undefined;
  const opcionesML = {
    categoria: categoriaML,
    tipo: tipoPublicacionML,
    pesoKg: pesoPaqueteKg,
    envioGratis: ofrecerEnvioGratisML,
    reputacion: reputacionML,
    ivaCero: ivaML === "auto" ? undefined : ivaML === "0",
    comisionPct: comisionRealNumML,
  };
  /*
   * Adicionales del kit (contadores del carrito), una sola vez y
   * sin descuento: los mismos cinco que suma el total del carrito.
   * Antes solo entraban microfibra y esponja, y el neto objetivo
   * quedaba corto por la microfibra grande, la cubeta y el atomizador.
   */
  const extrasML = Number(
    (
      microfibras * PRECIO_MICRO +
      esponjas * PRECIO_ESPONJA +
      microfibrasGrandes * PRECIO_MICRO_GRANDE +
      cubetas * PRECIO_CUBETA +
      atomizadores * PRECIO_ATOMIZADOR
    ).toFixed(2)
  );

  /*
   * Zach se publica a su precio Digital. Si el carrito solo trae
   * esas marcas, el precio ML es la suma de sus Digital.
   */
  const lineasPrecioDirectoML = cart.filter((item) => item.precioMLDirecto);
  const soloPrecioDirectoML =
    lineasPrecioDirectoML.length > 0 &&
    lineasPrecioDirectoML.length === cart.length;
  const precioDigitalListaML = Number(
    (
      lineasPrecioDirectoML.reduce(
        (acc, item) =>
          acc + item.precioMLDirecto * Number(item.qty || 0),
        0
      ) + extrasML
    ).toFixed(2)
  );

  /*
   * Neto que debe dejar ML, más los extras:
   * - Margrey y demás: Digital − 25% por línea, aunque la línea
   *   se haya agregado con otro tipo de precio.
   * - Zach en un combo mixto: lo que ML deja al venderla sola
   *   a su precio Digital, con su propia categoría.
   */
  const netoObjetivoCalcML = intentarML(() =>
    Number(
      (
        cart.reduce((acc, item) => {
          if (item.precioMLDirecto) {
            try {
              return (
                acc +
                desglose(item.precioMLDirecto * Number(item.qty || 0), {
                  ...opcionesML,
                  categoria: item.categoria,
                  ivaCero: undefined,
                  comisionPct: undefined,
                  pesoKg: calcularPaqueteMLCarrito([item]).kg,
                }).recibes
              );
            } catch (e) {
              throw new Error(`${item.product}: ${e.message}`);
            }
          }

          return (
            acc +
            Number(item.netoMLUnitario ?? item.unitPrice * 0.75) *
              Number(item.qty || 0)
          );
        }, 0) + extrasML
      ).toFixed(2)
    )
  );
  const modoNetoManualML =
    netoManualML !== "" && Number(netoManualML) > 0;
  const netoObjetivoML = modoNetoManualML
    ? Number(netoManualML)
    : netoObjetivoCalcML.ok ?? 0;
  const productosSinCategoriaML = cart
    .filter((item) => !item.categoria)
    .map((item) => item.product);
  const productosSinMedidasML = cart
    .filter((item) => !item.dim)
    .map((item) => item.product);

  const costoCarritoML = Number(
    cart
      .reduce(
        (acc, item) =>
          acc + Number(item.costoUnitario || 0) * Number(item.qty || 0),
        0
      )
      .toFixed(2)
  );
  const costoProductoML =
    costoManualML !== "" ? Number(costoManualML) || 0 : costoCarritoML;
  const tarifaFullDiaML =
    COSTO_FULL_DIA_ML[costosVentaML.fullTamano] ?? 0;
  const costosAparteML = Number(
    (
      Number(costosVentaML.publicidad || 0) +
      Number(costosVentaML.empaque || 0) +
      Number(costosVentaML.devoluciones || 0) +
      tarifaFullDiaML * Number(costosVentaML.fullDias || 0)
    ).toFixed(2)
  );
  const modoPrecioManualML =
    precioManualML !== "" && Number(precioManualML) > 0;
  // Margen mínimo: primer precio, al centavo, cuya ganancia (Recibes −
  // costo de productos − empaque y demás costos aparte) llega al % del
  // precio, comparado sin redondear.
  const modoMargenML =
    margenMinimoML !== "" && Number.isFinite(Number(margenMinimoML)) && Number(margenMinimoML) >= 0;
  const calculoML = intentarML(() => {
    if (!categoriaML && comisionRealNumML == null) {
      throw new Error("Falta categoría ML");
    }
    if (modoPrecioManualML) {
      return desglose(Number(precioManualML), opcionesML);
    }
    if (modoMargenML) {
      const d = precioParaRecibir(null, opcionesML, {
        margenPct: Number(margenMinimoML),
        costo: costoProductoML + costosAparteML,
      });
      if (!d) throw new Error("No hay precio que deje ese margen");
      return d;
    }
    if (soloPrecioDirectoML && !modoNetoManualML) {
      return desglose(precioDigitalListaML, opcionesML);
    }
    if (!modoNetoManualML && netoObjetivoCalcML.error) throw new Error(netoObjetivoCalcML.error);
    const d = precioParaRecibir(netoObjetivoML, opcionesML);
    if (!d) throw new Error("No hay precio que deje ese neto");
    return d;
  });
  const recomendacionML = calculoML.ok || null;

  /*
   * Referencia: qué deja ML si se publica al precio público del
   * carrito (subtotal sin descuento, más los extras).
   */
  const precioPublicoCarritoML = Number((subtotalBase + extrasML).toFixed(2));
  const alPublicoML =
    categoriaML || comisionRealNumML != null
      ? intentarML(() => desglose(precioPublicoCarritoML, opcionesML)).ok || null
      : null;
  const errorML = calculoML.error || null;
  const rangoEnvioML = recomendacionML
    ? rangoEnvio(pesoPaqueteKg, recomendacionML.precio, ofrecerEnvioGratisML)
    : null;
  const zonaMuertaML = recomendacionML
    ? zonaMuerta(recomendacionML.precio, opcionesML)
    : null;
  const comisionSinValidarML =
    recomendacionML &&
    comisionRealNumML == null &&
    comisionPorValidar(categoriaML, tipoPublicacionML, recomendacionML.precio);

  const gananciaML = recomendacionML
    ? Number((recomendacionML.recibes - costoProductoML - costosAparteML).toFixed(2))
    : 0;
  const margenML =
    recomendacionML?.precio > 0
      ? (gananciaML / recomendacionML.precio) * 100
      : 0;

  function generarPDF() {
    generarPDFPedido({
      cart,
      subtotalBase,
      subtotal,
      descuento,
      descuentoPercent,
      etiquetaDescuento: distriTiendaActivo
        ? `Precio distribuidor tienda física (${distriTiendaPercent}%)`
        : "",
      microfibras,
      esponjas,
      microfibrasGrandes,
      cubetas,
      atomizadores,
      PRECIO_MICRO,
      PRECIO_ESPONJA,
      PRECIO_MICRO_GRANDE,
      PRECIO_CUBETA,
      PRECIO_ATOMIZADOR,
      total,
      cotiza,
      brand,
      tipoPrecio,
    });
  }

  const cantidadArticulosCarrito =
    cart.reduce((acc, item) => acc + Number(item.qty || 0), 0) +
    Number(microfibras || 0) +
    Number(esponjas || 0) +
    Number(microfibrasGrandes || 0) +
    Number(cubetas || 0) +
    Number(atomizadores || 0);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 grid lg:grid-cols-3 gap-6 w-full flex-1">
      <section
        className={`lg:col-span-2 overflow-x-auto ${
          seleccion.cantidad > 0 ? "lg:pb-24" : ""
        }`}
      >
        {esPantallaChica ? (
          <div className={seleccion.cantidad > 0 ? "pb-40" : "pb-20"}>
            <ListaProductosMovil
              filtered={filtered}
              tipoPrecio={tipoPrecio}
              add={add}
              cart={cart}
              lineKeyFor={lineKeyFor}
              decLine={decLine}
              seleccion={seleccion}
            />
          </div>
        ) : (
        <table className="w-full text-sm bg-white rounded-2xl shadow overflow-hidden">
          <thead className="bg-[#FF1419] text-white">
            <tr>
              <th className="text-left p-3 w-56">Producto</th>
              <th className="text-left p-3">Descripción</th>
              <th className="text-left p-3 w-40">Precio</th>
              <th className="text-left p-3 w-[320px]">Acciones</th>
            </tr>
          </thead>

          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td className="p-4 text-gray-500" colSpan={4}>
                  Sin resultados.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <FilaProducto
                  key={getProductKey(p)}
                  p={p}
                  onAdd={add}
                  tipoPrecio={tipoPrecio}
                  seleccion={seleccion}
                />
              ))
            )}
          </tbody>
        </table>
        )}
      </section>

      {!(esPantallaChica && carritoMovilAbierto) && (
        <BarraSeleccion seleccion={seleccion} />
      )}

      {esPantallaChica && !carritoMovilAbierto && (
        <BarraCarritoMovil
          cantidad={cantidadArticulosCarrito}
          total={total}
          onAbrir={abrirCarritoMovil}
        />
      )}

      <aside
          className={
            panelCarrito
              ? `fixed inset-0 z-[45] flex flex-col bg-white transition-[translate,visibility] duration-300 ease-out motion-reduce:transition-none ${
                  carritoMovilAbierto
                    ? "translate-y-0 visible"
                    : "translate-y-full invisible"
                } ${panelListo ? "" : "pointer-events-none"}`
              : "lg:col-span-1 min-w-0 pb-8"
          }
          ref={cartRef}
          role={panelCarrito ? "dialog" : undefined}
          aria-modal={panelCarrito ? true : undefined}
          aria-label={panelCarrito ? "Carrito de compras" : undefined}
        >
          <div
            className={
              panelCarrito
                ? "bg-white h-full overflow-hidden flex flex-col"
                : "bg-white rounded-2xl shadow lg:sticky lg:top-28 lg:h-[calc(100vh-8.5rem)] lg:max-h-[calc(100vh-8.5rem)] overflow-hidden flex flex-col"
            }
          >
          <div
            className={`flex items-center justify-between border-b shrink-0 ${
              panelCarrito ? "gap-2 px-3 py-2.5" : "p-4"
            }`}
          >
            {panelCarrito && (
              <button
                ref={botonVolverRef}
                type="button"
                onClick={cerrarCarritoMovil}
                aria-label="Volver a los productos"
                className="w-10 h-10 shrink-0 rounded-full bg-gray-100 text-gray-700 grid place-content-center active:bg-gray-200"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
            )}

            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-semibold">Carrito de compras</h3>

              <div className="text-xs text-gray-500">
                {cantidadArticulosCarrito}{" "}
                {cantidadArticulosCarrito === 1 ? "artículo" : "artículos"}
              </div>
            </div>

            <button
              type="button"
              onClick={clearCart}
              disabled={
                !cart.length &&
                microfibras === 0 &&
                esponjas === 0 &&
                microfibrasGrandes === 0 &&
                cubetas === 0 &&
                atomizadores === 0
              }
              className={`inline-flex items-center justify-center rounded-lg px-2 py-1 transition ${
                cart.length ||
                microfibras > 0 ||
                esponjas > 0 ||
                microfibrasGrandes > 0 ||
                cubetas > 0 ||
                atomizadores > 0
                  ? "text-red-600 hover:bg-red-50"
                  : "text-gray-300 cursor-not-allowed"
              }`}
            >
              Vaciar
            </button>
          </div>

          <div
            className={
              panelCarrito
                ? "p-3 pb-4 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-3 bg-gray-50"
                : "p-4 pb-24 flex-1 min-h-0 overflow-y-scroll overscroll-contain [scrollbar-gutter:stable] space-y-3 touch-pan-y"
            }
          >
          <button
            type="button"
            onClick={
              generarComboAleatorioMargrey
            }
            disabled={
              generandoComboAleatorio
            }
            className={`w-full rounded-xl px-4 py-3 text-white font-semibold shadow-sm transition ${
              generandoComboAleatorio
                ? "bg-gray-400 cursor-wait"
                : "bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99]"
            }`}
          >
            <span className="inline-flex items-center justify-center gap-2">
              <span className="text-lg">
                🎲
              </span>

              {generandoComboAleatorio
                ? "Buscando productos con PNG..."
                : "Generar combo aleatorio Margrey"}
            </span>
          </button>
            {/* =========================
                RESUMEN COLAPSABLE
            ========================== */}
            <div className="border rounded-xl overflow-hidden bg-white">
              <button
                type="button"
                onClick={() =>
                  setMostrarResumenCarrito((prev) => !prev)
                }
                className="w-full flex items-center justify-between gap-3 px-3 py-3 bg-gray-50 hover:bg-gray-100 transition text-left"
                aria-expanded={mostrarResumenCarrito}
              >
                <div>
                  <div className="font-semibold">
                    Resumen de productos
                  </div>

                  <div className="text-xs text-gray-500">
                    {cart.reduce(
                      (acc, item) => acc + Number(item.qty || 0),
                      0
                    )}{" "}
                    productos agregados
                  </div>
                </div>

                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center border bg-white text-lg font-bold transition-transform ${
                    mostrarResumenCarrito ? "" : "rotate-0"
                  }`}
                >
                  {mostrarResumenCarrito ? "−" : "⌄"}
                </span>
              </button>

              {mostrarResumenCarrito && (
                <div className="border-t">
                  {cart.length === 0 ? (
                    <div className="py-5 px-3 text-sm text-gray-500 text-center">
                      Aún no hay productos.
                    </div>
                  ) : (
                    <ul className="divide-y">
                      {cart.map((l) => (
                        <LineaCarrito
                          key={l.key}
                          linea={l}
                          decLine={decLine}
                          incLine={incLine}
                          updateLineQty={updateLineQty}
                          removeLine={removeLine}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* =========================
                TOTALES Y CONFIGURACIÓN
            ========================== */}
            <div className="border rounded-xl p-3 bg-white space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span>Subtotal productos</span>
                <span className="font-medium">
                  {peso(subtotalBase)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMostrarCalculadoraML((prev) => !prev)}
                  aria-pressed={mostrarCalculadoraML}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold border transition ${
                    mostrarCalculadoraML
                      ? "bg-yellow-400 text-yellow-950 border-yellow-500"
                      : "bg-yellow-50 text-yellow-800 border-yellow-300 hover:bg-yellow-100"
                  }`}
                >
                  ML
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDistriTiendaActivo((prev) => !prev);
                    setDescuentoPercent(0);
                  }}
                  aria-pressed={distriTiendaActivo}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold border transition leading-tight ${
                    distriTiendaActivo
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
                  }`}
                >
                  Distri tienda física
                </button>
              </div>

              {distriTiendaActivo && (
                <label className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-blue-900">
                  <span className="text-xs leading-tight">
                    % sobre el precio anterior (Margrey y Zach Automotriz: costo × 2)
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      inputMode="decimal"
                      value={distriTiendaPercent}
                      onChange={(e) =>
                        setDistriTiendaPercent(
                          e.target.value === "" ? 0 : Number(e.target.value)
                        )
                      }
                      className="w-16 border border-blue-300 rounded-lg px-2 py-1 bg-white text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    %
                  </span>
                </label>
              )}

              <label className="block">
                <span className="text-sm font-medium">Descuento a cliente (opcional)</span>

                <select
                  value={distriTiendaActivo ? 0 : descuentoPercent}
                  onChange={(e) => {
                    setDescuentoPercent(Number(e.target.value));
                    if (Number(e.target.value) > 0) setDistriTiendaActivo(false);
                  }}
                  className="mt-1 w-full border rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  {opcionesDescuento.map((n) => (
                    <option key={n} value={n}>
                      {n === 0
                        ? "Sin descuento"
                        : `${n}% de descuento`}
                    </option>
                  ))}
                </select>
              </label>

              {descuento > 0 && (
                <>
                  <div className="flex items-center justify-between text-red-600">
                    <span>
                      {distriTiendaActivo
                        ? `Distri tienda física ${distriTiendaPercent}%`
                        : `Descuento aplicado ${descuentoPercent}%`}
                    </span>

                    <span className="font-medium">
                      - {peso(descuento)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span>{distriTiendaActivo ? "Subtotal distribuidor" : "Subtotal con descuento"}</span>

                    <span className="font-medium">
                      {peso(subtotal)}
                    </span>
                  </div>
                </>
              )}

                  {mostrarCalculadoraML && (
                    <div className="rounded-xl border border-yellow-300 bg-yellow-50 p-3 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-yellow-800">
                        <span className="font-semibold">Calculadora Mercado Libre</span>
                        <span>Tarifas ML vigentes al {TARIFAS_ML_VIGENTES}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                        <label className="block sm:col-span-2">
                          <span className="text-xs font-semibold text-yellow-900">
                            Categoría ML de la publicación
                          </span>
                          <select
                            value={categoriaMLElegida}
                            onChange={(e) => setCategoriaMLElegida(e.target.value)}
                            className="mt-1 w-full border border-yellow-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          >
                            <option value="">
                              {categoriaSugeridaML
                                ? `Sugerida: ${CATEGORIAS_ML[categoriaSugeridaML].nombre}`
                                : "Falta categoría ML (elige una)"}
                            </option>
                            {Object.entries(CATEGORIAS_ML).map(([clave, c]) => (
                              <option key={clave} value={clave}>
                                {c.nombre} · {textoTasas(c)}
                              </option>
                            ))}
                          </select>
                          {kitSinCategoriaSugeridaML && !categoriaMLElegida && (
                            <span className="mt-1 block text-xs text-orange-700">
                              En un kit, una caja o varias piezas la categoría depende de lo que se entrega: elígela según la ficha.
                            </span>
                          )}
                        </label>

                        <label className="block">
                          <span className="text-xs font-semibold text-yellow-900">
                            Tipo de publicación
                          </span>
                          <select
                            value={tipoPublicacionML}
                            onChange={(e) => setTipoPublicacionML(e.target.value)}
                            className="mt-1 w-full border border-yellow-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          >
                            <option value="clasica">Clásica</option>
                            <option value="premium">Premium</option>
                          </select>
                        </label>

                        <label className="block">
                          <span className="text-xs font-semibold text-yellow-900">
                            Comisión real % (opcional)
                          </span>
                          <input
                            type="number"
                            min="0"
                            max="40"
                            step="0.1"
                            inputMode="decimal"
                            placeholder="Según la tabla"
                            value={comisionRealML}
                            onChange={(e) => setComisionRealML(e.target.value)}
                            className="mt-1 w-full border border-yellow-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          />
                        </label>

                        <label className="block">
                          <span className="text-xs font-semibold text-yellow-900">
                            Envío
                          </span>
                          <select
                            value={ofrecerEnvioGratisML ? "si" : "no"}
                            onChange={(e) => setOfrecerEnvioGratisML(e.target.value === "si")}
                            className="mt-1 w-full border border-yellow-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          >
                            <option value="no">A cargo del comprador (abajo de ${UMBRAL_ENVIO_GRATIS})</option>
                            <option value="si">Ofrecer envío gratis</option>
                          </select>
                        </label>

                        <label className="block">
                          <span className="text-xs font-semibold text-yellow-900">
                            Reputación de la cuenta
                          </span>
                          <select
                            value={reputacionML}
                            onChange={(e) => setReputacionML(e.target.value)}
                            className="mt-1 w-full border border-yellow-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          >
                            {REPUTACIONES_ML.map(([valor, texto]) => (
                              <option key={valor} value={valor}>{texto}</option>
                            ))}
                          </select>
                        </label>

                        <label className="block">
                          <span className="text-xs font-semibold text-yellow-900">
                            IVA del producto
                          </span>
                          <select
                            value={ivaML}
                            onChange={(e) => setIvaML(e.target.value)}
                            className="mt-1 w-full border border-yellow-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          >
                            <option value="auto">Según la categoría</option>
                            <option value="16">16%</option>
                            <option value="0">0% (alimentos y agua)</option>
                          </select>
                        </label>

                        <label className="block">
                          <span className="text-xs font-semibold text-yellow-900">
                            Peso facturable del paquete (kg)
                          </span>
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={pesoPaqueteKg}
                            onChange={(e) =>
                              setPesoPaqueteKg(
                                Math.max(0.01, Number(e.target.value || 0.01))
                              )
                            }
                            className="mt-1 w-full border border-yellow-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => setPesoPaqueteKg(pesoEstimadoKg)}
                          className="sm:col-span-2 rounded-lg border border-yellow-400 bg-white px-3 py-2 text-xs font-medium text-yellow-900 hover:bg-yellow-100"
                        >
                          Usar estimado {pesoEstimadoKg} kg
                        </button>

                        <label className="block sm:col-span-2">
                          <span className="text-xs font-semibold text-yellow-900">
                            Tengo precio: ¿cuánto recibo? (vacío = calcular el precio para recibir el neto)
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            placeholder={soloPrecioDirectoML ? `Precio Digital ${precioDigitalListaML}` : "Precio a publicar"}
                            value={precioManualML}
                            onChange={(e) => setPrecioManualML(e.target.value)}
                            className="mt-1 w-full border border-yellow-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          />
                        </label>

                        <label className="block sm:col-span-2">
                          <span className="text-xs font-semibold text-yellow-900">
                            Quiero recibir (vacío = {netoObjetivoCalcML.ok != null ? `${peso(netoObjetivoCalcML.ok)}, costo × 1.5 en Margrey y Zach Automotriz` : "neto calculado"})
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            placeholder={netoObjetivoCalcML.ok != null ? String(netoObjetivoCalcML.ok) : "Neto que quieres recibir"}
                            value={netoManualML}
                            onChange={(e) => setNetoManualML(e.target.value)}
                            className="mt-1 w-full border border-yellow-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          />
                        </label>

                        <label className="block sm:col-span-2">
                          <span className="text-xs font-semibold text-yellow-900">
                            Margen mínimo, % del precio (vacío = usar el neto de arriba). Usa el costo de productos y el empaque de abajo.
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            inputMode="decimal"
                            placeholder="Por ejemplo 10"
                            value={margenMinimoML}
                            onChange={(e) => setMargenMinimoML(e.target.value)}
                            className="mt-1 w-full border border-yellow-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          />
                        </label>
                      </div>

                      <div className="rounded-lg border border-yellow-300 bg-white p-3 space-y-2 text-xs text-yellow-950">
                        <div className="font-semibold text-sm">
                          Datos para declarar el paquete en Mercado Libre
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                          <span>Medidas de la caja</span>
                          <span className="text-right font-semibold">
                            {paqueteMLEstimado.caja.join(" × ")} cm
                          </span>

                          <span>Peso físico estimado</span>
                          <span className="text-right font-semibold">
                            {paqueteMLEstimado.fisico.toFixed(2)} kg
                          </span>

                          <span>Peso volumétrico (L × A × H ÷ 5000)</span>
                          <span className="text-right font-semibold">
                            {paqueteMLEstimado.volumetrico.toFixed(2)} kg
                          </span>

                          <span>Peso facturable estimado</span>
                          <span className="text-right font-bold text-yellow-900">
                            {paqueteMLEstimado.kg.toFixed(2)} kg (manda el {paqueteMLEstimado.manda})
                          </span>
                        </div>
                        <div className="text-[11px] leading-tight text-yellow-700">
                          Incluye aproximadamente 2 cm extra en cada medida, 150 g de empaque y 0.5 kg de colchón. Si ya tienes la medida declarada en ML, escribe su peso facturable arriba. En combos se calcula una caja compacta con todos los artículos.
                        </div>
                      </div>

                      {errorML && (
                        <div className="rounded-lg border border-red-300 bg-red-50 p-2 text-xs font-semibold text-red-800">
                          {errorML}. No se calcula hasta resolverlo.
                        </div>
                      )}

                      {recomendacionML?.precio > 0 && (
                        <>
                          <div className="flex items-center justify-between gap-3 border-t border-yellow-300 pt-3">
                            <span className="font-semibold text-yellow-900">
                              {modoPrecioManualML ? "Precio a publicar en ML" : "Recomendación publicar en ML"}
                            </span>
                            <span className="text-xl font-bold text-yellow-900">
                              {peso(recomendacionML.precio)}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-yellow-900">
                            <span>
                              Cargo por venta ({recomendacionML.comisionPct}%
                              {comisionRealNumML != null ? ", real" : ""})
                            </span>
                            <span className="text-right">
                              - {peso(recomendacionML.cargoPorVenta)}
                            </span>

                            <span>
                              Envío {recomendacionML.envioGratis ? "gratis" : "(lo paga el comprador; ML igual lo descuenta)"}
                              {rangoEnvioML && (
                                <span className="block text-[11px] text-yellow-700">
                                  Rango {rangoEnvioML.desdeKg}–{rangoEnvioML.hastaKg} kg, precio {rangoEnvioML.rangoPrecio}. Te quedan {(rangoEnvioML.hastaKg - pesoPaqueteKg).toFixed(2)} kg antes del siguiente rango.
                                </span>
                              )}
                            </span>
                            <span className="text-right">
                              - {peso(recomendacionML.costoEnvio)}
                            </span>

                            <span>Retención ISR (al SAT, acreditable)</span>
                            <span className="text-right">
                              - {peso(recomendacionML.isr)}
                            </span>

                            <span>Retención IVA (al SAT, acreditable)</span>
                            <span className="text-right">
                              - {peso(recomendacionML.ivaRetenido)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between border-t border-yellow-300 pt-2 text-sm">
                            <span>Recibes</span>
                            <span className="font-bold text-green-700">
                              {peso(recomendacionML.recibes)}
                            </span>
                          </div>

                          {alPublicoML && !modoPrecioManualML && (
                            <div className="flex items-center justify-between gap-2 text-xs text-yellow-900">
                              <span>Si lo publicas al precio público ({peso(precioPublicoCarritoML)}) recibes</span>
                              <span className="font-semibold">{peso(alPublicoML.recibes)}</span>
                            </div>
                          )}

                          {soloPrecioDirectoML && !modoNetoManualML ? (
                            <div className="flex items-center justify-between text-xs text-yellow-900">
                              <span>Precio Digital de lista (se publica a este precio)</span>
                              <span className="font-semibold">{peso(precioDigitalListaML)}</span>
                            </div>
                          ) : netoObjetivoCalcML.ok != null ? (
                            <div className="flex items-center justify-between text-xs text-yellow-900">
                              <span>Neto objetivo ML</span>
                              <span className="font-semibold">{peso(netoObjetivoML)}</span>
                            </div>
                          ) : null}

                          <div className="rounded-lg border border-yellow-300 bg-white p-2 space-y-1 text-xs text-yellow-950">
                            <label className="grid grid-cols-[1fr_7rem] items-center gap-2">
                              <span>Costo del producto</span>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                inputMode="decimal"
                                placeholder={costoCarritoML.toFixed(2)}
                                value={costoManualML}
                                onChange={(e) => setCostoManualML(e.target.value)}
                                className="border border-yellow-300 rounded px-2 py-1 text-right"
                              />
                            </label>
                            {[
                              ["publicidad", "Publicidad por venta"],
                              ["empaque", "Empaque"],
                              ["devoluciones", "Devoluciones (promedio)"],
                            ].map(([campo, texto]) => (
                              <label key={campo} className="grid grid-cols-[1fr_7rem] items-center gap-2">
                                <span>{texto}</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  inputMode="decimal"
                                  placeholder="0"
                                  value={costosVentaML[campo]}
                                  onChange={(e) =>
                                    setCostosVentaML((prev) => ({ ...prev, [campo]: e.target.value }))
                                  }
                                  className="border border-yellow-300 rounded px-2 py-1 text-right"
                                />
                              </label>
                            ))}
                            <div className="grid grid-cols-[1fr_auto_4rem] items-center gap-2">
                              <span>Almacenamiento Full (días)</span>
                              <select
                                value={costosVentaML.fullTamano}
                                onChange={(e) =>
                                  setCostosVentaML((prev) => ({ ...prev, fullTamano: e.target.value }))
                                }
                                className="border border-yellow-300 rounded px-1 py-1 bg-white"
                              >
                                <option value="chico">Chico $0.01/día</option>
                                <option value="mediano">Mediano $0.06/día</option>
                                <option value="grande">Grande $0.17/día</option>
                                <option value="extragrande">Extragrande $0.50/día</option>
                              </select>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                placeholder="0"
                                value={costosVentaML.fullDias}
                                onChange={(e) =>
                                  setCostosVentaML((prev) => ({ ...prev, fullDias: e.target.value }))
                                }
                                className="border border-yellow-300 rounded px-2 py-1 text-right"
                              />
                            </div>
                            <div className="flex items-center justify-between border-t border-yellow-200 pt-1 text-sm">
                              <span>Ganancia</span>
                              <span className={`font-bold ${gananciaML < 0 ? "text-red-700" : "text-green-700"}`}>
                                {peso(gananciaML)} ({margenML.toFixed(1)}%)
                              </span>
                            </div>
                            <div className="text-[11px] leading-tight text-yellow-700">
                              Estos costos no salen en el "Recibes" de ML. Full: tarifa de terceros por confirmar; el stock antiguo paga un cargo extra que aquí no se calcula.
                            </div>
                          </div>

                          {recomendacionML.precio < PRECIO_MINIMO_ML && (
                            <div className="rounded-lg border border-red-300 bg-red-50 p-2 text-[11px] leading-tight text-red-800">
                              ML no deja publicar abajo de ${PRECIO_MINIMO_ML}.
                            </div>
                          )}

                          {gananciaML < 0 && (
                            <div className="rounded-lg border border-red-300 bg-red-50 p-2 text-[11px] leading-tight text-red-800">
                              A este precio pierdes {peso(-gananciaML)} por venta.
                            </div>
                          )}

                          {zonaMuertaML && (
                            <div className="rounded-lg border border-red-300 bg-red-50 p-2 text-[11px] leading-tight text-red-800">
                              Zona muerta: a {peso(zonaMuertaML.precioMejor)} recibes {peso(zonaMuertaML.recibesMejor)}, más que a {peso(recomendacionML.precio)} ({peso(zonaMuertaML.recibes)}).
                              {zonaMuertaML.recuperaEn
                                ? ` Pasando los $${zonaMuertaML.corte} no lo recuperas hasta ${peso(zonaMuertaML.recuperaEn)}.`
                                : ""}
                            </div>
                          )}

                          {comisionSinValidarML && (
                            <div className="rounded-lg border border-orange-300 bg-orange-50 p-2 text-[11px] leading-tight text-orange-800">
                              Comisión por validar en ML: {recomendacionML.precio < 149 ? "abajo de $149 esta categoría puede tener otra comisión; se usó la normal" : "el porcentaje viene de una tabla de terceros"}. Si ya la viste en tu cuenta, escríbela en "Comisión real %".
                            </div>
                          )}

                          {recomendacionML.precio >= UMBRAL_ENVIO_GRATIS && !ofrecerEnvioGratisML && (
                            <div className="text-[11px] leading-tight text-yellow-700">
                              Desde ${UMBRAL_ENVIO_GRATIS} el envío gratis es obligatorio y lo paga el vendedor.
                            </div>
                          )}
                        </>
                      )}

                      <div className="text-[11px] leading-tight text-yellow-700">
                        Categoría aplicada: {categoriaML ? CATEGORIAS_ML[categoriaML]?.nombre : "ninguna"}. {pesoPaqueteKg > PESO_MAXIMO_ML ? `Más de ${PESO_MAXIMO_ML} kg: cotízalo en el simulador de ML. ` : ""}El neto objetivo incluye los extras del carrito.
                      </div>

                      {productosSinCategoriaML.length > 0 && (
                        <div className="rounded-lg border border-orange-300 bg-orange-50 p-2 text-[11px] leading-tight text-orange-800">
                          Sin categoría ML: {productosSinCategoriaML.join(", ")}. {cart.length > 1 ? "Para el combo manda la categoría elegida arriba." : "Elige la categoría donde lo publicas."}
                        </div>
                      )}

                      {productosSinMedidasML.length > 0 && (
                        <div className="rounded-lg border border-orange-300 bg-orange-50 p-2 text-[11px] leading-tight text-orange-800">
                          Sin medidas declaradas: {productosSinMedidasML.join(", ")}. Su peso se estima de la descripción; revisa el peso facturable antes de publicar.
                        </div>
                      )}
                    </div>
                  )}

              <div className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-2">
                <span className="leading-tight">Microfibras</span>

                <Qty
                  value={microfibras}
                  onChange={setMicrofibras}
                  min={0}
                />

                <span className="text-right whitespace-nowrap">
                  {peso(microfibras * PRECIO_MICRO)}
                </span>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-2">
                <span className="leading-tight">Esponjas</span>

                <Qty
                  value={esponjas}
                  onChange={setEsponjas}
                  min={0}
                />

                <span className="text-right whitespace-nowrap">
                  {peso(esponjas * PRECIO_ESPONJA)}
                </span>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-2">
                <span className="leading-tight">Microfibras grandes 55×90</span>

                <Qty
                  value={microfibrasGrandes}
                  onChange={setMicrofibrasGrandes}
                  min={0}
                />

                <span className="text-right whitespace-nowrap">
                  {peso(microfibrasGrandes * PRECIO_MICRO_GRANDE)}
                </span>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-2">
                <span className="leading-tight">Cubetas 19 L con tapa</span>

                <Qty
                  value={cubetas}
                  onChange={setCubetas}
                  min={0}
                />

                <span className="text-right whitespace-nowrap">
                  {peso(cubetas * PRECIO_CUBETA)}
                </span>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-2">
                <span className="leading-tight">Atomizadores</span>

                <Qty
                  value={atomizadores}
                  onChange={setAtomizadores}
                  min={0}
                />

                <span className="text-right whitespace-nowrap">
                  {peso(atomizadores * PRECIO_ATOMIZADOR)}
                </span>
              </div>

              {productosSoloCarrito.map((p) => {
                const linea = cart.find((l) => l.id === p.id);
                const cantidad = Number(linea?.qty || 0);
                const precioUnitario = Number(
                  linea?.unitPrice ||
                    getPrecioModo(
                      calcularPreciosProducto(p, tipoPrecio),
                      getModoInicial(calcularPreciosProducto(p, tipoPrecio))
                    ) ||
                    0
                );

                return (
                  <div
                    key={p.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-2"
                  >
                    <span className="leading-tight">
                      {p.etiquetaCarrito || p.product}
                      <span className="block text-xs text-gray-500">
                        {peso(precioUnitario)} c/u
                      </span>
                    </span>

                    <Qty
                      value={cantidad}
                      onChange={(n) => setCantidadSoloCarrito?.(p, n)}
                      min={0}
                    />

                    <span className="text-right whitespace-nowrap">
                      {peso(cantidad * precioUnitario)}
                    </span>
                  </div>
                );
              })}

              <div className="flex items-center justify-between text-base border-t pt-3">
                <span className="font-semibold">Total</span>

                <span className="text-xl font-bold">
                  {peso(total)}
                </span>
              </div>

              <label className="block">
                <span className="text-sm">¿Quién cotiza?</span>

                <input
                  type="text"
                  value={cotiza}
                  onChange={(e) => setCotiza(e.target.value)}
                  placeholder="Nombre de la persona que cotiza"
                  className="mt-1 w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </label>
            </div>

            {/* =========================
                IMAGEN KIT COLAPSABLE
            ========================== */}
            <div className="border rounded-xl bg-gray-50 overflow-hidden">
              <button
                type="button"
                onClick={() =>
                  setMostrarImagenKit((prev) => !prev)
                }
                className="w-full flex items-center justify-between gap-3 px-3 py-3 hover:bg-gray-100 transition text-left"
                aria-expanded={mostrarImagenKit}
              >
                <div>
                  <div className="font-semibold">
                    Imagen automática del kit
                  </div>

                  <div className="text-xs text-gray-500">
                    1200 × 1200 px · máximo: {MAX_KIT_PRODUCTS} productos + {MAX_KIT_ACCESSORIES} adicionales
                  </div>
                </div>

                <span className="w-8 h-8 rounded-lg flex items-center justify-center border bg-white text-lg font-bold">
                  {mostrarImagenKit ? "−" : "⌄"}
                </span>
              </button>

              {mostrarImagenKit && (
                <div className="p-3 pt-3 space-y-3 border-t">
                  {imagenKit ? (
                    <div className="bg-white border rounded-xl p-2">
                      <img
                        src={imagenKit}
                        data-permitir-guardar
                        alt="Vista previa del kit"
                        className="w-full aspect-square object-contain rounded-lg bg-white"
                      />
                    </div>
                  ) : (
                    <div className="py-8 bg-white border border-dashed rounded-xl grid place-content-center text-center text-gray-400 px-5">
                      <div>
                        <div className="font-medium">
                          Sin imagen generada
                        </div>

                        <div className="text-xs mt-1">
                          Los productos se tomarán del carrito.
                        </div>
                      </div>
                    </div>
                  )}

                  {faltantesImagenKit.length > 0 && (
                    <div className="rounded-lg border border-yellow-300 bg-yellow-50 p-2 text-xs text-yellow-800">
                      <div className="font-semibold">
                        Imágenes que no se pudieron cargar:
                      </div>

                      <div>
                        {faltantesImagenKit
                          .map(
                            (item) =>
                              item.sku || item.name || "Sin nombre"
                          )
                          .join(", ")}
                      </div>
                    </div>
                  )}

                  <label className="flex items-center gap-2 text-sm text-gray-700 select-none cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-purple-600"
                      checked={kitConMarcaAgua}
                      disabled={generandoImagenKit}
                      onChange={(e) =>
                        cambiarKitConMarcaAgua?.(e.target.checked)
                      }
                    />
                    Marca de agua DTUP
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => generarImagenKit()}
                      disabled={
                        generandoImagenKit ||
                        (!cart.length &&
                          microfibras === 0 &&
                          esponjas === 0 &&
                          microfibrasGrandes === 0 &&
                          cubetas === 0 &&
                          atomizadores === 0)
                      }
                      className={`w-full py-2 rounded-xl text-white transition ${
                        generandoImagenKit
                          ? "bg-gray-400 cursor-wait"
                          : cart.length ||
                            microfibras > 0 ||
                            esponjas > 0 ||
                            microfibrasGrandes > 0 ||
                            cubetas > 0 ||
                            atomizadores > 0
                          ? "bg-purple-600 hover:bg-purple-700"
                          : "bg-gray-300 cursor-not-allowed"
                      }`}
                    >
                      {generandoImagenKit
                        ? "Generando..."
                        : imagenKit
                        ? "Actualizar imagen"
                        : "Generar imagen del kit"}
                    </button>

                    <button
                      type="button"
                      onClick={descargarImagenKit}
                      disabled={!imagenKit}
                      className={`w-full py-2 rounded-xl text-white transition ${
                        imagenKit
                          ? "bg-gray-900 hover:bg-black"
                          : "bg-gray-300 cursor-not-allowed"
                      }`}
                    >
                      Descargar PNG
                    </button>
                  </div>
                </div>
              )}
            </div>
              <div className="space-y-3 pb-2">
                {PUBLICACIONES_HABILITADAS && (
                <button
                  type="button"
                  onClick={guardarComboEnPublicaciones}
                  disabled={
                    !cart.length &&
                    microfibras === 0 &&
                    esponjas === 0 &&
                    microfibrasGrandes === 0 &&
                    cubetas === 0 &&
                    atomizadores === 0
                  }
                  className={`w-full py-2.5 rounded-xl text-white transition ${
                    cart.length ||
                    microfibras > 0 ||
                    esponjas > 0 ||
                    microfibrasGrandes > 0 ||
                    cubetas > 0 ||
                    atomizadores > 0
                      ? "bg-blue-600 hover:bg-blue-700"
                      : "bg-gray-300 cursor-not-allowed"
                  }`}
                >
                  Guardar combo en publicaciones ML
                </button>
                )}

                {!panelCarrito && (
                <button
                  type="button"
                  className="w-full py-2.5 rounded-xl bg-[#FF1419] text-white hover:opacity-90"
                  onClick={generarPDF}
                >
                  Generar cotización PDF
                </button>
                )}
              </div>    
          </div>

          {panelCarrito && (
            <div className="shrink-0 border-t bg-white px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs text-gray-500">Total</div>
                <div className="text-xl font-bold tabular-nums whitespace-nowrap">
                  {peso(total)}
                </div>
              </div>

              <button
                type="button"
                onClick={generarPDF}
                className="shrink-0 h-12 px-5 rounded-xl bg-[#FF1419] text-white font-semibold active:opacity-90"
              >
                Cotización PDF
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function VistaPublicacionesML({
  productos,
  publicacionesML,
  updatePublicacionML,
  totalPublicados,
  add,
  editarComboML,
  eliminarComboML,
  cart,
  clearCart,
  microfibras,
  setMicrofibras,
  esponjas,
  setEsponjas,
  microfibrasGrandes,
  setMicrofibrasGrandes,
  cubetas,
  atomizadores,
  setCubetas,
  setAtomizadores,
  PRECIO_MICRO,
  PRECIO_ESPONJA,
  PRECIO_MICRO_GRANDE,
  PRECIO_CUBETA,
  PRECIO_ATOMIZADOR,
  total,
  plataformasMensaje,
  setPlataformasMensaje,
  copiarMensajePublicacionML,
}) {
  const [
    filtroEstado,
    setFiltroEstado,
  ] = useState("todas");

  const [
    mostrarPanelMensaje,
    setMostrarPanelMensaje,
  ] = useState(false);

  const barraSuperiorRef =
    useRef(null);

  const tablaScrollRef =
    useRef(null);

  const sincronizandoScrollRef =
    useRef(false);

  useEffect(() => {
    const barraSuperior =
      barraSuperiorRef.current;

    const tablaScroll =
      tablaScrollRef.current;

    if (
      !barraSuperior ||
      !tablaScroll
    ) {
      return undefined;
    }

    function sincronizarDesdeArriba() {
      if (
        sincronizandoScrollRef.current
      ) {
        return;
      }

      sincronizandoScrollRef.current =
        true;

      tablaScroll.scrollLeft =
        barraSuperior.scrollLeft;

      window.requestAnimationFrame(
        () => {
          sincronizandoScrollRef.current =
            false;
        }
      );
    }

    function sincronizarDesdeTabla() {
      if (
        sincronizandoScrollRef.current
      ) {
        return;
      }

      sincronizandoScrollRef.current =
        true;

      barraSuperior.scrollLeft =
        tablaScroll.scrollLeft;

      window.requestAnimationFrame(
        () => {
          sincronizandoScrollRef.current =
            false;
        }
      );
    }

    barraSuperior.addEventListener(
      "scroll",
      sincronizarDesdeArriba,
      {
        passive: true,
      }
    );

    tablaScroll.addEventListener(
      "scroll",
      sincronizarDesdeTabla,
      {
        passive: true,
      }
    );

    return () => {
      barraSuperior.removeEventListener(
        "scroll",
        sincronizarDesdeArriba
      );

      tablaScroll.removeEventListener(
        "scroll",
        sincronizarDesdeTabla
      );
    };
  }, []);

  useEffect(() => {
    if (!mostrarPanelMensaje) {
      return undefined;
    }

    function cerrarConEscape(
      event
    ) {
      if (event.key === "Escape") {
        setMostrarPanelMensaje(
          false
        );
      }
    }

    document.addEventListener(
      "keydown",
      cerrarConEscape
    );

    const overflowAnterior =
      document.body.style.overflow;

    document.body.style.overflow =
      "hidden";

    return () => {
      document.removeEventListener(
        "keydown",
        cerrarConEscape
      );

      document.body.style.overflow =
        overflowAnterior;
    };
  }, [mostrarPanelMensaje]);

  const registros = useMemo(() => {
    const base = productos.map(
      (producto) => ({
        ...producto,
        tipoRegistro:
          "producto",
      })
    );

    const combos = Object.entries(
      publicacionesML
    )
      .filter(
        ([, data]) =>
          data?.isCombo
      )
      .map(([key, data]) => ({
        publicacionKey: key,

        product:
          data.product ||
          "Combo personalizado",

        brand:
          data.brand ||
          "Multiplataforma",

        sku:
          data.sku ||
          key,

        code:
          data.code ||
          "",

        description:
          data.description ||
          "",

        image:
          data.image ||
          "",

        price:
          data.total ||
          0,

        unitPrice:
          data.total ||
          0,

        tipoRegistro:
          "combo",
      }));

    return [
      ...combos,
      ...base,
    ];
  }, [
    productos,
    publicacionesML,
  ]);

  const productosFiltrados =
    useMemo(() => {
      return registros.filter(
        (producto) => {
          const data =
            publicacionesML[
              producto
                .publicacionKey
            ] || {};

          const plataformas =
            normalizarPlataformasRegistro(
              data
            );

          const tienePublicada =
            plataformas.some(
              (plataforma) =>
                plataforma.publicado ||
                plataforma.estado ===
                  "Publicado"
            );

          const tienePendiente =
            plataformas.length === 0 ||
            plataformas.some(
              (plataforma) =>
                !plataforma.publicado &&
                plataforma.estado !==
                  "Publicado"
            );

          const tieneSinLink =
            plataformas.length === 0 ||
            plataformas.some(
              (plataforma) =>
                !String(
                  plataforma.link ||
                    ""
                ).trim()
            );

          if (
            filtroEstado ===
            "todas"
          ) {
            return true;
          }

          if (
            filtroEstado ===
            "publicadas"
          ) {
            return tienePublicada;
          }

          if (
            filtroEstado ===
            "pendientes"
          ) {
            return tienePendiente;
          }

          if (
            filtroEstado ===
            "sinLink"
          ) {
            return tieneSinLink;
          }

          if (
            filtroEstado ===
            "sinPlataforma"
          ) {
            return (
              plataformas.length === 0
            );
          }

          if (
            filtroEstado ===
            "sinImagen"
          ) {
            return (
              !producto.image &&
              !data.isCombo
            );
          }

          return true;
        }
      );
    }, [
      registros,
      publicacionesML,
      filtroEstado,
    ]);

  function obtenerRegistroBase(
    producto
  ) {
    const actual =
      publicacionesML[
        producto.publicacionKey
      ] || {};

    return {
      ...actual,
      product:
        producto.product,
      brand:
        getBrand(producto),
      sku:
        producto.sku || "",
      code:
        producto.code || "",
      description:
        producto.description ||
        "",
      isCombo:
        Boolean(
          actual.isCombo
        ) ||
        producto.tipoRegistro ===
          "combo",
    };
  }

  function guardarPlataformasProducto(
    producto,
    plataformas
  ) {
    updatePublicacionML(
      producto.publicacionKey,
      {
        ...obtenerRegistroBase(
          producto
        ),

        /*
         * Es importante guardar incluso
         * un arreglo vacío.
         */
        plataformas,

        /*
         * Limpieza de propiedades antiguas.
         */
        linkML: "",
        estado: "",
        notas: "",
        fecha: "",
        publicado: false,
      }
    );
  }

  function agregarPlataformaProducto(
    producto
  ) {
    const data =
      publicacionesML[
        producto.publicacionKey
      ] || {};

    const plataformas =
      normalizarPlataformasRegistro(
        data
      );

    guardarPlataformasProducto(
      producto,
      [
        ...plataformas,
        crearPlataforma(
          "Mercado Libre"
        ),
      ]
    );
  }

  function actualizarPlataformaProducto(
    producto,
    plataformaId,
    patch
  ) {
    const data =
      publicacionesML[
        producto.publicacionKey
      ] || {};

    const plataformas =
      normalizarPlataformasRegistro(
        data
      ).map(
        (plataforma) => {
          if (
            plataforma.id !==
            plataformaId
          ) {
            return plataforma;
          }

          const siguiente = {
            ...plataforma,
            ...patch,
          };

          if (
            Object.prototype.hasOwnProperty.call(
              patch,
              "estado"
            )
          ) {
            siguiente.publicado =
              patch.estado ===
              "Publicado";

            if (
              patch.estado ===
                "Publicado" &&
              !siguiente.fecha
            ) {
              siguiente.fecha =
                new Date().toLocaleDateString(
                  "es-MX"
                );
            }
          }

          if (
            Object.prototype.hasOwnProperty.call(
              patch,
              "publicado"
            )
          ) {
            siguiente.estado =
              patch.publicado
                ? "Publicado"
                : siguiente.estado ===
                  "Publicado"
                ? "Pendiente"
                : siguiente.estado;

            if (
              patch.publicado &&
              !siguiente.fecha
            ) {
              siguiente.fecha =
                new Date().toLocaleDateString(
                  "es-MX"
                );
            }
          }

          return siguiente;
        }
      );

    guardarPlataformasProducto(
      producto,
      plataformas
    );
  }

  function eliminarPlataformaProducto(
    producto,
    plataformaId
  ) {
    const data =
      publicacionesML[
        producto.publicacionKey
      ] || {};

    const plataformas =
      normalizarPlataformasRegistro(
        data
      );

    const plataforma =
      plataformas.find(
        (item) =>
          item.id ===
          plataformaId
      );

    const confirmar =
      window.confirm(
        `¿Eliminar la publicación de ${
          plataforma?.nombre ||
          "esta plataforma"
        }?`
      );

    if (!confirmar) {
      return;
    }

    const nuevasPlataformas =
      plataformas.filter(
        (item) =>
          item.id !==
          plataformaId
      );

    guardarPlataformasProducto(
      producto,
      nuevasPlataformas
    );
  }

  function agregarPlataformaMensaje() {
    setPlataformasMensaje(
      (prev) => [
        ...prev,
        crearPlataforma(
          "Mercado Libre"
        ),
      ]
    );
  }

  function actualizarPlataformaMensaje(
    plataformaId,
    patch
  ) {
    setPlataformasMensaje(
      (prev) =>
        prev.map(
          (plataforma) => {
            if (
              plataforma.id !==
              plataformaId
            ) {
              return plataforma;
            }

            const siguiente = {
              ...plataforma,
              ...patch,
            };

            if (
              Object.prototype.hasOwnProperty.call(
                patch,
                "estado"
              )
            ) {
              siguiente.publicado =
                patch.estado ===
                "Publicado";

              if (
                patch.estado ===
                  "Publicado" &&
                !siguiente.fecha
              ) {
                siguiente.fecha =
                  new Date().toLocaleDateString(
                    "es-MX"
                  );
              }
            }

            return siguiente;
          }
        )
    );
  }

  function eliminarPlataformaMensaje(
    plataformaId
  ) {
    setPlataformasMensaje(
      (prev) =>
        prev.filter(
          (plataforma) =>
            plataforma.id !==
            plataformaId
        )
    );
  }

  function obtenerPlataformasDelCarrito() {
    const encontradas = [];

    cart.forEach((linea) => {
      const publicacionKey =
        linea.publicacionKey ||
        getProductKey(linea);

      const registro =
        publicacionesML[
          publicacionKey
        ];

      if (!registro) {
        return;
      }

      const plataformas =
        normalizarPlataformasRegistro(
          registro
        );

      plataformas.forEach(
        (plataforma) => {
          const nombre =
            String(
              plataforma.nombre ||
                ""
            ).trim();

          const link =
            String(
              plataforma.link ||
                ""
            ).trim();

          const tieneInformacion =
            nombre ||
            link ||
            String(
              plataforma.notas ||
                ""
            ).trim() ||
            plataforma.estado ===
              "Publicado";

          if (
            !tieneInformacion
          ) {
            return;
          }

          const yaExiste =
            encontradas.some(
              (existente) =>
                String(
                  existente.nombre ||
                    ""
                )
                  .trim()
                  .toLowerCase() ===
                  nombre.toLowerCase() &&
                String(
                  existente.link ||
                    ""
                ).trim() ===
                  link
            );

          if (!yaExiste) {
            encontradas.push({
              ...plataforma,
              id:
                crearIdPlataforma(),
            });
          }
        }
      );
    });

    return encontradas;
  }

  function cargarPlataformasCarrito() {
    const detectadas =
      obtenerPlataformasDelCarrito();

    if (
      detectadas.length === 0
    ) {
      setPlataformasMensaje([]);

      return false;
    }

    setPlataformasMensaje(
      detectadas
    );

    return true;
  }

  function abrirPanelMensaje() {
    cargarPlataformasCarrito();

    setMostrarPanelMensaje(
      true
    );
  }

  const totalProductosCarrito =
    cart.reduce(
      (acumulado, item) =>
        acumulado +
        Number(item.qty || 0),
      0
    );

  const subtotalProductosCarrito =
    cart.reduce(
      (acumulado, item) =>
        acumulado +
        Number(
          item.unitPrice || 0
        ) *
          Number(item.qty || 0),
      0
    );

  return (
    <div className="max-w-[1600px] mx-auto px-4 py-6 w-full flex-1 relative">
      <section className="w-full min-w-0">
        <div className="bg-white rounded-2xl shadow overflow-hidden">
          <div className="p-4 border-b flex flex-wrap items-center gap-3">
            <div className="mr-auto">
              <h3 className="text-lg font-semibold">
                Publicaciones
                multiplataforma
              </h3>

              <p className="text-sm text-gray-500">
                Publicaciones activas
                guardadas:{" "}
                {totalPublicados}
              </p>
            </div>

            <select
              value={
                filtroEstado
              }
              onChange={(event) =>
                setFiltroEstado(
                  event.target.value
                )
              }
              className="border rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="todas">
                Todas
              </option>

              <option value="pendientes">
                Con pendientes
              </option>

              <option value="publicadas">
                Con publicaciones
              </option>

              <option value="sinLink">
                Sin link
              </option>

              <option value="sinPlataforma">
                Sin plataforma
              </option>

              <option value="sinImagen">
                Sin imagen
              </option>
            </select>
          </div>

          <div className="bg-gray-50 border-b px-3 pt-2">
            <div
              ref={
                barraSuperiorRef
              }
              className="overflow-x-auto overflow-y-hidden"
              aria-label="Desplazamiento horizontal superior"
            >
              <div className="w-[1500px] h-2" />
            </div>
          </div>

          <div
            ref={
              tablaScrollRef
            }
            className="overflow-auto overscroll-contain max-h-[calc(100vh-14rem)]"
          >
            <table className="w-full text-sm min-w-[1500px]">
              <thead className="bg-[#FF1419] text-white sticky top-0 z-20 shadow-sm">
                <tr>
                  <th className="text-left p-3 w-[290px]">
                    Producto
                  </th>

                  <th className="text-left p-3 w-40">
                    SKU / UPC
                  </th>

                  <th className="text-left p-3 w-28">
                    Unidad
                  </th>

                  <th className="text-left p-3 w-32">
                    Precio digital
                  </th>

                  <th className="text-left p-3 min-w-[650px]">
                    Plataformas
                  </th>

                  <th className="text-left p-3 w-28">
                    Carrito
                  </th>

                  <th className="text-left p-3 w-32">
                    Administrar
                  </th>
                </tr>
              </thead>

              <tbody>
                {productosFiltrados.length ===
                0 ? (
                  <tr>
                    <td
                      className="p-5 text-gray-500 text-center"
                      colSpan={7}
                    >
                      Sin productos para
                      mostrar.
                    </td>
                  </tr>
                ) : (
                  productosFiltrados.map(
                    (producto) => {
                      const data =
                        publicacionesML[
                          producto
                            .publicacionKey
                        ] || {};

                      const plataformas =
                        normalizarPlataformasRegistro(
                          data
                        );

                      const precio =
                        data.isCombo
                          ? data.total ||
                            producto.price ||
                            0
                          : precioPublico(
                              producto.unitPrice ||
                                producto.price,
                              producto,
                              "digital"
                            );

                      return (
                        <tr
                          key={
                            producto.publicacionKey
                          }
                          className="border-t align-top hover:bg-gray-50"
                        >
                          <td className="p-3">
                            <div className="flex items-start gap-3">
                              {producto.image ? (
                                <img
                                  src={
                                    producto.image
                                  }
                                  alt={
                                    producto.product
                                  }
                                  className="w-14 h-14 object-contain rounded-lg bg-white border shrink-0"
                                />
                              ) : (
                                <div className="w-14 h-14 rounded-lg bg-gray-100 grid place-content-center text-[10px] text-gray-500 shrink-0">
                                  {data.isCombo
                                    ? "Combo"
                                    : "Sin foto"}
                                </div>
                              )}

                              <div className="min-w-0">
                                <div className="font-semibold leading-tight">
                                  {
                                    producto.product
                                  }
                                </div>

                                <div className="text-xs text-gray-500 mt-1">
                                  {getBrand(
                                    producto
                                  )}
                                </div>

                                <div className="text-xs text-gray-500 leading-tight mt-1">
                                  {producto.description ||
                                    "—"}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="p-3 text-xs">
                            <div>
                              {producto.sku ||
                                "—"}
                            </div>

                            <div className="text-gray-500 mt-1">
                              {producto.code ||
                                "—"}
                            </div>
                          </td>

                          <td className="p-3 text-xs">
                            {data.isCombo
                              ? "Combo"
                              : getUnidadLabel(
                                  getUnidadMedida(
                                    producto
                                  )
                                )}
                          </td>

                          <td className="p-3 font-medium whitespace-nowrap">
                            {peso(
                              precio
                            )}
                          </td>

                          <td className="p-3">
                            <div className="space-y-3">
                              {plataformas.length ===
                              0 ? (
                                <div className="rounded-xl border border-dashed bg-gray-50 p-4 text-center">
                                  <div className="text-sm text-gray-500">
                                    Este producto
                                    aún no tiene
                                    plataformas
                                    agregadas.
                                  </div>
                                </div>
                              ) : (
                                plataformas.map(
                                  (
                                    plataforma,
                                    index
                                  ) => {
                                    const opcionesFijas =
                                      PLATAFORMAS_SUGERIDAS.filter(
                                        (
                                          nombre
                                        ) =>
                                          nombre !==
                                          "Otra"
                                      );

                                    const esFija =
                                      opcionesFijas.includes(
                                        plataforma.nombre
                                      );

                                    const valorSelect =
                                      esFija
                                        ? plataforma.nombre
                                        : "Otra";

                                    return (
                                      <div
                                        key={
                                          plataforma.id
                                        }
                                        className="rounded-xl border bg-white p-3 shadow-sm"
                                      >
                                        <div className="flex items-start gap-2 mb-3">
                                          <div className="w-7 h-7 rounded-full bg-gray-100 grid place-content-center text-xs font-bold shrink-0 mt-1">
                                            {index +
                                              1}
                                          </div>

                                          <div className="flex-1 min-w-0">
                                            <select
                                              value={
                                                valorSelect
                                              }
                                              onChange={(
                                                event
                                              ) => {
                                                const seleccion =
                                                  event
                                                    .target
                                                    .value;

                                                actualizarPlataformaProducto(
                                                  producto,
                                                  plataforma.id,
                                                  {
                                                    nombre:
                                                      seleccion ===
                                                      "Otra"
                                                        ? ""
                                                        : seleccion,
                                                  }
                                                );
                                              }}
                                              className="w-full border rounded-lg px-2 py-1.5 bg-white font-semibold"
                                            >
                                              {PLATAFORMAS_SUGERIDAS.map(
                                                (
                                                  nombrePlataforma
                                                ) => (
                                                  <option
                                                    key={
                                                      nombrePlataforma
                                                    }
                                                    value={
                                                      nombrePlataforma
                                                    }
                                                  >
                                                    {
                                                      nombrePlataforma
                                                    }
                                                  </option>
                                                )
                                              )}
                                            </select>

                                            {valorSelect ===
                                              "Otra" && (
                                              <input
                                                type="text"
                                                value={
                                                  plataforma.nombre ||
                                                  ""
                                                }
                                                onChange={(
                                                  event
                                                ) =>
                                                  actualizarPlataformaProducto(
                                                    producto,
                                                    plataforma.id,
                                                    {
                                                      nombre:
                                                        event
                                                          .target
                                                          .value,
                                                    }
                                                  )
                                                }
                                                placeholder="Escribe el nombre de la plataforma"
                                                className="mt-2 w-full border rounded-lg px-2 py-1.5 bg-white"
                                              />
                                            )}
                                          </div>

                                          <label className="inline-flex items-center gap-2 text-xs whitespace-nowrap mt-2">
                                            <input
                                              type="checkbox"
                                              checked={
                                                Boolean(
                                                  plataforma.publicado
                                                ) ||
                                                plataforma.estado ===
                                                  "Publicado"
                                              }
                                              onChange={(
                                                event
                                              ) =>
                                                actualizarPlataformaProducto(
                                                  producto,
                                                  plataforma.id,
                                                  {
                                                    publicado:
                                                      event
                                                        .target
                                                        .checked,
                                                  }
                                                )
                                              }
                                              className="w-4 h-4"
                                            />

                                            Publicado
                                          </label>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              eliminarPlataformaProducto(
                                                producto,
                                                plataforma.id
                                              )
                                            }
                                            className="w-9 h-9 rounded-lg text-red-600 hover:bg-red-50 grid place-content-center text-xl shrink-0"
                                            title="Eliminar plataforma"
                                            aria-label="Eliminar plataforma"
                                          >
                                            ×
                                          </button>
                                        </div>

                                        <div className="grid grid-cols-1 xl:grid-cols-[minmax(220px,1.4fr)_150px_120px_minmax(180px,1fr)] gap-2">
                                          <input
                                            type="url"
                                            value={
                                              plataforma.link ||
                                              ""
                                            }
                                            onChange={(
                                              event
                                            ) =>
                                              actualizarPlataformaProducto(
                                                producto,
                                                plataforma.id,
                                                {
                                                  link: event
                                                    .target
                                                    .value,
                                                }
                                              )
                                            }
                                            placeholder="Link de la publicación"
                                            className="border rounded-lg px-2 py-1.5"
                                          />

                                          <select
                                            value={
                                              plataforma.estado ||
                                              "Pendiente"
                                            }
                                            onChange={(
                                              event
                                            ) =>
                                              actualizarPlataformaProducto(
                                                producto,
                                                plataforma.id,
                                                {
                                                  estado:
                                                    event
                                                      .target
                                                      .value,
                                                }
                                              )
                                            }
                                            className="border rounded-lg px-2 py-1.5 bg-white"
                                          >
                                            <option value="Pendiente">
                                              Pendiente
                                            </option>

                                            <option value="En proceso">
                                              En
                                              proceso
                                            </option>

                                            <option value="Publicado">
                                              Publicado
                                            </option>

                                            <option value="En revisión">
                                              En
                                              revisión
                                            </option>

                                            <option value="Pausado">
                                              Pausado
                                            </option>

                                            <option value="Sin stock">
                                              Sin
                                              stock
                                            </option>

                                            <option value="Revisar">
                                              Revisar
                                            </option>
                                          </select>

                                          <input
                                            type="text"
                                            value={
                                              plataforma.fecha ||
                                              ""
                                            }
                                            onChange={(
                                              event
                                            ) =>
                                              actualizarPlataformaProducto(
                                                producto,
                                                plataforma.id,
                                                {
                                                  fecha:
                                                    event
                                                      .target
                                                      .value,
                                                }
                                              )
                                            }
                                            placeholder="Fecha"
                                            className="border rounded-lg px-2 py-1.5"
                                          />

                                          <input
                                            type="text"
                                            value={
                                              plataforma.notas ||
                                              ""
                                            }
                                            onChange={(
                                              event
                                            ) =>
                                              actualizarPlataformaProducto(
                                                producto,
                                                plataforma.id,
                                                {
                                                  notas:
                                                    event
                                                      .target
                                                      .value,
                                                }
                                              )
                                            }
                                            placeholder="Notas internas"
                                            className="border rounded-lg px-2 py-1.5"
                                          />
                                        </div>
                                      </div>
                                    );
                                  }
                                )
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  agregarPlataformaProducto(
                                    producto
                                  )
                                }
                                className="inline-flex items-center gap-2 rounded-lg border border-blue-300 bg-blue-50 text-blue-700 px-3 py-2 text-sm font-medium hover:bg-blue-100"
                              >
                                <span className="text-lg leading-none">
                                  +
                                </span>

                                Agregar
                                plataforma
                              </button>
                            </div>
                          </td>

                          <td className="p-3">
                            {!data.isCombo ? (
                              <button
                                type="button"
                                onClick={() =>
                                  add(
                                    producto,
                                    isUnitOnly(
                                      producto
                                    )
                                      ? "pack"
                                      : "unit",
                                    1
                                  )
                                }
                                className="px-3 py-2 rounded-xl bg-[#FF1419] text-white hover:opacity-90"
                              >
                                Agregar
                              </button>
                            ) : (
                              <span className="text-xs text-gray-400">
                                Combo
                              </span>
                            )}
                          </td>

                          <td className="p-3">
                            {data.isCombo ? (
                              <div className="flex flex-col gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    editarComboML(
                                      producto.publicacionKey
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                                >
                                  Editar
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    eliminarComboML(
                                      producto.publicacionKey
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700"
                                >
                                  Eliminar
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">
                                Catálogo
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    }
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <button
        type="button"
        onClick={
          abrirPanelMensaje
        }
        className={`fixed right-5 bottom-5 z-40 flex items-center gap-3 rounded-full bg-green-600 text-white shadow-2xl px-4 py-3 hover:bg-green-700 transition-all ${
          mostrarPanelMensaje
            ? "opacity-0 pointer-events-none translate-x-6"
            : "opacity-100 translate-x-0"
        }`}
        aria-label="Abrir generador de mensaje"
      >
        <span className="w-9 h-9 rounded-full bg-white/20 grid place-content-center text-xl">
          <i className="fab fa-whatsapp" />
        </span>

        <span className="hidden sm:block font-semibold">
          Generar mensaje
        </span>
      </button>

      {mostrarPanelMensaje && (
        <button
          type="button"
          onClick={() =>
            setMostrarPanelMensaje(
              false
            )
          }
          className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px]"
          aria-label="Cerrar generador"
        />
      )}

      <div
        className={`fixed top-0 right-0 z-50 h-dvh w-full sm:w-[500px] bg-white shadow-2xl transform transition-transform duration-300 ease-out ${
          mostrarPanelMensaje
            ? "translate-x-0"
            : "translate-x-full"
        }`}
      >
        <div className="h-full flex flex-col">
          <div className="shrink-0 flex items-center justify-between gap-3 border-b bg-green-600 text-white px-4 py-4">
            <div>
              <h3 className="text-lg font-semibold">
                Generador de
                mensaje
              </h3>

              <p className="text-xs text-green-50 mt-1">
                Vista previa de
                productos y
                plataformas del
                carrito.
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                setMostrarPanelMensaje(
                  false
                )
              }
              className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 grid place-content-center text-2xl"
              aria-label="Cerrar panel"
            >
              ×
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            <div className="rounded-2xl border bg-gray-50 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">
                    Productos agregados
                  </div>

                  <div className="text-xs text-gray-500">
                    Vista previa exacta del carrito
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="rounded-full bg-white border px-3 py-1 text-xs font-semibold">
                    {totalProductosCarrito}{" "}
                    {totalProductosCarrito === 1
                      ? "producto"
                      : "productos"}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      clearCart();
                      setPlataformasMensaje([]);
                    }}
                    disabled={
                      !cart.length &&
                      microfibras === 0 &&
                      esponjas === 0 &&
                      microfibrasGrandes === 0 &&
                      cubetas === 0 &&
                      atomizadores === 0
                    }
                    className={`inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                      cart.length ||
                      microfibras > 0 ||
                      esponjas > 0 ||
                      microfibrasGrandes > 0 ||
                      cubetas > 0 ||
                      atomizadores > 0
                        ? "border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                        : "border-gray-200 bg-gray-100 text-gray-300 cursor-not-allowed"
                    }`}
                    title="Vaciar carrito"
                  >
                    <i className="fas fa-trash-alt mr-1.5" />
                    Vaciar
                  </button>
                </div>
              </div>

              {cart.length === 0 ? (
                <div className="rounded-xl border border-dashed bg-white p-5 text-center">
                  <div className="text-sm font-medium text-gray-600">
                    No hay productos
                    agregados
                  </div>

                  <div className="text-xs text-gray-400 mt-1">
                    Usa el botón
                    Agregar de la
                    tabla.
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {cart.map(
                    (linea) => (
                      <div
                        key={
                          linea.key
                        }
                        className="rounded-xl border bg-white p-3"
                      >
                        <div className="flex items-start gap-3">
                          {linea.image ? (
                            <img
                              src={
                                linea.image
                              }
                              alt={
                                linea.product
                              }
                              className="w-14 h-14 rounded-lg border object-contain bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-lg bg-gray-100 border grid place-content-center text-[9px] text-gray-400 shrink-0">
                              Sin foto
                            </div>
                          )}

                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-sm leading-tight">
                              {
                                linea.product
                              }
                            </div>

                            <div className="text-[11px] text-gray-500 mt-1 leading-tight">
                              {linea.description ||
                                "—"}
                            </div>

                            <div className="text-[10px] text-gray-400 mt-1">
                              {linea.sku
                                ? `SKU: ${linea.sku}`
                                : ""}

                              {linea.sku &&
                              linea.code
                                ? " · "
                                : ""}

                              {linea.code
                                ? `UPC: ${linea.code}`
                                : ""}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t text-xs">
                          <div>
                            <div className="text-gray-400">
                              Cantidad
                            </div>

                            <div className="font-semibold">
                              {
                                linea.qty
                              }
                            </div>
                          </div>

                          <div>
                            <div className="text-gray-400">
                              Precio
                            </div>

                            <div className="font-semibold">
                              {peso(
                                linea.unitPrice
                              )}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="text-gray-400">
                              Importe
                            </div>

                            <div className="font-bold">
                              {peso(
                                Number(
                                  linea.unitPrice ||
                                    0
                                ) *
                                  Number(
                                    linea.qty ||
                                      0
                                  )
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}

              <div className="space-y-2 border-t pt-3">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-gray-500">
                    Subtotal
                    productos
                  </span>

                  <span className="font-semibold">
                    {peso(
                      subtotalProductosCarrito
                    )}
                  </span>
                </div>

                {microfibras >
                  0 && (
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-gray-500">
                      {microfibras} ×
                      Microfibra
                    </span>

                    <span className="font-semibold">
                      {peso(
                        microfibras *
                          PRECIO_MICRO
                      )}
                    </span>
                  </div>
                )}

                {esponjas > 0 && (
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-gray-500">
                      {esponjas} ×
                      Esponja
                    </span>

                    <span className="font-semibold">
                      {peso(
                        esponjas *
                          PRECIO_ESPONJA
                      )}
                    </span>
                  </div>
                )}

                {microfibrasGrandes >
                  0 && (
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-gray-500">
                      {microfibrasGrandes} ×
                      Microfibra grande 55×90
                    </span>

                    <span className="font-semibold">
                      {peso(
                        microfibrasGrandes *
                          PRECIO_MICRO_GRANDE
                      )}
                    </span>
                  </div>
                )}

                {cubetas > 0 && (
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-gray-500">
                      {cubetas} ×
                      Cubeta 19 L con tapa
                    </span>

                    <span className="font-semibold">
                      {peso(
                        cubetas *
                          PRECIO_CUBETA
                      )}
                    </span>
                  </div>
                )}

                {atomizadores > 0 && (
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-gray-500">
                      {atomizadores} ×
                      Atomizador
                    </span>

                    <span className="font-semibold">
                      {peso(
                        atomizadores *
                          PRECIO_ATOMIZADOR
                      )}
                    </span>
                  </div>
                )}

                <div className="flex justify-between gap-3 border-t pt-3">
                  <span className="font-semibold">
                    Total interno
                  </span>

                  <span className="font-bold text-xl">
                    {peso(total)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border bg-white p-4 space-y-3">
              <div className="font-semibold">
                Accesorios
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-3">
                <span className="leading-tight">
                  Microfibras
                </span>

                <Qty
                  value={
                    microfibras
                  }
                  onChange={
                    setMicrofibras
                  }
                  min={0}
                />

                <span className="text-right whitespace-nowrap">
                  {peso(
                    microfibras *
                      PRECIO_MICRO
                  )}
                </span>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-3">
                <span className="leading-tight">
                  Esponjas
                </span>

                <Qty
                  value={
                    esponjas
                  }
                  onChange={
                    setEsponjas
                  }
                  min={0}
                />

                <span className="text-right whitespace-nowrap">
                  {peso(
                    esponjas *
                      PRECIO_ESPONJA
                  )}
                </span>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-3">
                <span className="leading-tight">
                  Microfibras grandes 55×90
                </span>

                <Qty
                  value={
                    microfibrasGrandes
                  }
                  onChange={
                    setMicrofibrasGrandes
                  }
                  min={0}
                />

                <span className="text-right whitespace-nowrap">
                  {peso(
                    microfibrasGrandes *
                      PRECIO_MICRO_GRANDE
                  )}
                </span>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-3">
                <span className="leading-tight">
                  Cubetas 19 L con tapa
                </span>

                <Qty
                  value={
                    cubetas
                  }
                  onChange={
                    setCubetas
                  }
                  min={0}
                />

                <span className="text-right whitespace-nowrap">
                  {peso(
                    cubetas *
                      PRECIO_CUBETA
                  )}
                </span>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-3">
                <span className="leading-tight">
                  Atomizadores
                </span>

                <Qty
                  value={
                    atomizadores
                  }
                  onChange={
                    setAtomizadores
                  }
                  min={0}
                />

                <span className="text-right whitespace-nowrap">
                  {peso(
                    atomizadores *
                      PRECIO_ATOMIZADOR
                  )}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-semibold">
                    Plataformas
                  </h4>

                  <p className="text-xs text-gray-500">
                    Solo se cargan
                    las plataformas
                    de los productos
                    agregados.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const cargadas =
                        cargarPlataformasCarrito();

                      if (
                        !cargadas
                      ) {
                        alert(
                          "Los productos agregados no tienen plataformas guardadas."
                        );
                      }
                    }}
                    className="rounded-lg border border-green-300 bg-green-50 text-green-700 px-3 py-2 text-xs font-medium hover:bg-green-100"
                  >
                    Actualizar
                  </button>

                  <button
                    type="button"
                    onClick={
                      agregarPlataformaMensaje
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 text-white px-3 py-2 text-sm hover:bg-blue-700"
                  >
                    <span className="text-lg leading-none">
                      +
                    </span>

                    Plataforma
                  </button>
                </div>
              </div>

              {plataformasMensaje.length ===
              0 ? (
                <div className="rounded-2xl border border-dashed bg-gray-50 p-5 text-center">
                  <div className="text-sm font-medium text-gray-600">
                    Sin plataformas
                  </div>

                  <div className="text-xs text-gray-400 mt-1">
                    Los productos del
                    carrito no tienen
                    plataformas
                    guardadas. Puedes
                    agregar una
                    manualmente.
                  </div>
                </div>
              ) : (
                plataformasMensaje.map(
                  (
                    plataforma,
                    index
                  ) => {
                    const opcionesFijas =
                      PLATAFORMAS_SUGERIDAS.filter(
                        (nombre) =>
                          nombre !==
                          "Otra"
                      );

                    const esFija =
                      opcionesFijas.includes(
                        plataforma.nombre
                      );

                    const valorSelect =
                      esFija
                        ? plataforma.nombre
                        : "Otra";

                    return (
                      <div
                        key={
                          plataforma.id
                        }
                        className="rounded-2xl border bg-gray-50 p-4 space-y-3"
                      >
                        <div className="flex items-start gap-2">
                          <div className="w-7 h-7 rounded-full bg-white border grid place-content-center text-xs font-bold mt-1 shrink-0">
                            {index +
                              1}
                          </div>

                          <div className="flex-1 min-w-0">
                            <select
                              value={
                                valorSelect
                              }
                              onChange={(
                                event
                              ) => {
                                const seleccion =
                                  event
                                    .target
                                    .value;

                                actualizarPlataformaMensaje(
                                  plataforma.id,
                                  {
                                    nombre:
                                      seleccion ===
                                      "Otra"
                                        ? ""
                                        : seleccion,
                                  }
                                );
                              }}
                              className="w-full border rounded-lg px-3 py-2 bg-white font-semibold"
                            >
                              {PLATAFORMAS_SUGERIDAS.map(
                                (
                                  nombrePlataforma
                                ) => (
                                  <option
                                    key={
                                      nombrePlataforma
                                    }
                                    value={
                                      nombrePlataforma
                                    }
                                  >
                                    {
                                      nombrePlataforma
                                    }
                                  </option>
                                )
                              )}
                            </select>

                            {valorSelect ===
                              "Otra" && (
                              <input
                                type="text"
                                value={
                                  plataforma.nombre ||
                                  ""
                                }
                                onChange={(
                                  event
                                ) =>
                                  actualizarPlataformaMensaje(
                                    plataforma.id,
                                    {
                                      nombre:
                                        event
                                          .target
                                          .value,
                                    }
                                  )
                                }
                                placeholder="Escribe el nombre de la plataforma"
                                className="mt-2 w-full border rounded-lg px-3 py-2 bg-white"
                              />
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              eliminarPlataformaMensaje(
                                plataforma.id
                              )
                            }
                            className="w-9 h-9 rounded-lg text-red-600 hover:bg-red-50 grid place-content-center text-xl shrink-0"
                            aria-label="Eliminar plataforma"
                          >
                            ×
                          </button>
                        </div>

                        <label className="block">
                          <span className="text-xs font-medium">
                            Link
                          </span>

                          <input
                            type="url"
                            value={
                              plataforma.link ||
                              ""
                            }
                            onChange={(
                              event
                            ) =>
                              actualizarPlataformaMensaje(
                                plataforma.id,
                                {
                                  link: event
                                    .target
                                    .value,
                                }
                              )
                            }
                            placeholder="https://..."
                            className="mt-1 w-full border rounded-lg px-3 py-2 bg-white"
                          />
                        </label>

                        <label className="block">
                          <span className="text-xs font-medium">
                            Estado
                          </span>

                          <select
                            value={
                              plataforma.estado ||
                              "Pendiente"
                            }
                            onChange={(
                              event
                            ) =>
                              actualizarPlataformaMensaje(
                                plataforma.id,
                                {
                                  estado:
                                    event
                                      .target
                                      .value,
                                }
                              )
                            }
                            className="mt-1 w-full border rounded-lg px-3 py-2 bg-white"
                          >
                            <option value="Pendiente">
                              Pendiente
                            </option>

                            <option value="En proceso">
                              En proceso
                            </option>

                            <option value="Publicado">
                              Publicado
                            </option>

                            <option value="En revisión">
                              En revisión
                            </option>

                            <option value="Pausado">
                              Pausado
                            </option>

                            <option value="Sin stock">
                              Sin stock
                            </option>

                            <option value="Revisar">
                              Revisar
                            </option>
                          </select>
                        </label>

                        <label className="block">
                          <span className="text-xs font-medium">
                            Notas
                          </span>

                          <textarea
                            value={
                              plataforma.notas ||
                              ""
                            }
                            onChange={(
                              event
                            ) =>
                              actualizarPlataformaMensaje(
                                plataforma.id,
                                {
                                  notas:
                                    event
                                      .target
                                      .value,
                                }
                              )
                            }
                            rows={3}
                            placeholder="Notas para el grupo..."
                            className="mt-1 w-full border rounded-lg px-3 py-2 bg-white resize-none"
                          />
                        </label>
                      </div>
                    );
                  }
                )
              )}
            </div>
          </div>

          <div className="shrink-0 border-t bg-white p-4">
            <button
              type="button"
              onClick={
                copiarMensajePublicacionML
              }
              disabled={
                !cart.length &&
                microfibras ===
                  0 &&
                esponjas === 0 &&
                microfibrasGrandes ===
                  0 &&
                cubetas === 0 &&
                atomizadores === 0
              }
              className={`w-full py-3 rounded-xl text-white font-semibold transition ${
                cart.length ||
                microfibras > 0 ||
                esponjas > 0 ||
                microfibrasGrandes > 0 ||
                cubetas > 0 ||
                atomizadores > 0
                  ? "bg-green-600 hover:bg-green-700"
                  : "bg-gray-300 cursor-not-allowed"
              }`}
            >
              <i className="fab fa-whatsapp mr-2" />

              Copiar mensaje
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/*
 * Precios de un producto según el tipo de precio.
 * Los usan la tabla de escritorio y las vistas de celular.
 */
function calcularPreciosProducto(p, tipoPrecio) {
  if (p.caja) return calcularPreciosConCaja(p, tipoPrecio);

  const unitOnly = isUnitOnly(p);
  const litros = getLitros(p);
  const brand = getBrand(p);

  const unitPriceCosto = unitOnly
    ? undefined
    : p.unitPrice;

  const packPriceCosto = p.price;

  const unitPrice = unitPriceCosto
    ? precioPublico(
        unitPriceCosto,
        p,
        tipoPrecio
      )
    : undefined;

  const packPrice = packPriceCosto
    ? precioPublico(
        packPriceCosto,
        p,
        tipoPrecio
      )
    : undefined;

  const pricePerLtInfo =
    unitPrice ??
    (packPrice && litros
      ? packPrice / litros
      : undefined);

  const esPrecioDirecto = [
    "zach chemical",
    "zach automotriz",
    "aqua zach",
    "zach food",
    "magno clean",
    ...MARCAS_PRECIO_FIJO,
  ].includes(
    String(brand || "")
      .trim()
      .toLowerCase()
  );

  return {
    unitOnly,
    brand,
    unitPrice,
    packPrice,
    pricePerLtInfo,
    hasUnit: !!unitPrice,
    hasPack: !!packPrice,
    esPrecioDirecto,
  };
}

/* Pieza y Caja de un producto con campo `caja` (precio directo por pieza). */
function calcularPreciosConCaja(p, tipoPrecio) {
  const unitPrice = precioPublico(p.unitPrice ?? p.price, p, tipoPrecio) || undefined;
  const caja = presentacionCaja(p);
  const packPrice = precioPublico(caja.price, caja, tipoPrecio) || undefined;

  return {
    unitOnly: false,
    brand: getBrand(p),
    unitPrice,
    packPrice,
    pricePerLtInfo: undefined,
    hasUnit: !!unitPrice,
    hasPack: !!packPrice,
    esPrecioDirecto: false,
    etiquetaPack: `Caja ${p.caja.piezas} pzs`,
  };
}

function BotonVerFicha({ p }) {
  const verFicha = useContext(VerFichaContext);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        verFicha(p);
      }}
      className="text-xs text-red-600 hover:underline text-left"
    >
      Ver detalle / ficha
    </button>
  );
}

function FilaProducto({ p, onAdd, tipoPrecio, seleccion }) {
  const {
    unitOnly,
    brand,
    unitPrice,
    packPrice,
    pricePerLtInfo,
    hasUnit,
    hasPack,
    esPrecioDirecto,
    etiquetaPack,
  } = calcularPreciosProducto(p, tipoPrecio);

  const [mode, setMode] = useState(
    unitOnly ? "pack" : "unit"
  );

  const fotoFila = productoSegunModo(p, mode).image;

  const [qty, setQty] = useState(1);

  const disabled =
    (mode === "unit" && !hasUnit) ||
    (mode === "pack" && !hasPack);

  const seleccionado = seleccion.estaSeleccionado(p);

  function alternarSeleccion() {
    if (disabled && !seleccionado) return;
    seleccion.alternar(p, mode, qty);
  }

  function cambiarModo(m) {
    setMode(m);
    seleccion.actualizar(p, m, qty);
  }

  function cambiarQty(n) {
    setQty(n);
    seleccion.actualizar(p, mode, n);
  }

  return (
    <tr
      className={`border-t align-top cursor-pointer transition-colors ${
        seleccionado ? "bg-red-50" : "hover:bg-gray-50"
      }`}
      onClick={(e) => {
        if (!esToqueEnControl(e)) alternarSeleccion();
      }}
    >
      <td className="p-3">
        <div className="flex items-center gap-3">
          <CasillaSeleccion
            seleccionado={seleccionado}
            disabled={disabled && !seleccionado}
            onToggle={alternarSeleccion}
            nombre={p.product}
          />

          {fotoFila ? (
            <span className="relative shrink-0">
              <img
                src={fotoFila}
                alt={p.product}
                className="w-12 h-12 object-cover rounded"
              />
              <BotonMasFotos p={p} />
            </span>
          ) : (
            <div className="w-12 h-12 rounded bg-gray-100 grid place-content-center text-[10px] text-gray-500">
              Sin foto
            </div>
          )}

          <div>
            <div className="font-semibold leading-tight">
              {p.product}
            </div>

            <div className="text-[11px] text-gray-500">
              {brand}

              {p.sku && (
                <> · SKU: {p.sku}</>
              )}

              {p.code && (
                <> · UPC: {p.code}</>
              )}

              <>
                {" "}
                ·{" "}
                {getUnidadLabel(
                  getUnidadMedida(p)
                )}
              </>
            </div>
          </div>
        </div>
      </td>

      <td className="p-3">
        <div className="text-sm">
          {p.description ||
            p.unitDescription ||
            p.name ||
            "—"}
        </div>

        <BotonVerFicha p={p} />
      </td>

      <td className="p-3 whitespace-nowrap">
        {esPrecioDirecto ? (
          <>
            <div className="text-xs text-gray-500">
              {getTipoPrecioLabel(tipoPrecio)}
            </div>

            <div className="font-medium">
              {peso(packPrice)}
            </div>
          </>
        ) : unitOnly ? (
          <>
            <div className="text-xs text-gray-500">
              Precio por litro
            </div>

            <div className="font-medium">
              {pricePerLtInfo
                ? peso(pricePerLtInfo)
                : "—"}
            </div>

            <div className="text-xs text-gray-500 mt-1">
              Envase completo
            </div>

            <div className="font-medium">
              {hasPack
                ? peso(packPrice)
                : "—"}
            </div>
          </>
        ) : (
          <>
            <div className="text-xs text-gray-500">
              Pieza/Litro
            </div>

            <div className="font-medium">
              {hasUnit
                ? peso(unitPrice)
                : "—"}
            </div>

            <div className="text-xs text-gray-500 mt-1">
              {etiquetaPack || "Caja/Paquete"}
            </div>

            <div className="font-medium">
              {hasPack
                ? peso(packPrice)
                : "—"}
            </div>
          </>
        )}
      </td>

      <td className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="border rounded-lg px-2 py-1 text-sm"
            value={mode}
            onChange={(e) =>
              cambiarModo(e.target.value)
            }
          >
            <option
              value="unit"
              disabled={!hasUnit}
            >
              Pieza/Litro{" "}
              {hasUnit
                ? `(${peso(unitPrice)})`
                : "(—)"}
            </option>

            <option
              value="pack"
              disabled={!hasPack}
            >
              {etiquetaPack ||
                (unitOnly
                  ? "Envase completo"
                  : "Caja/Paquete")}{" "}
              {hasPack
                ? `(${peso(packPrice)})`
                : "(—)"}
            </option>
          </select>

          <Qty
            value={qty}
            onChange={cambiarQty}
          />

          <button
            type="button"
            className={`inline-flex items-center justify-center px-3 py-2 rounded-xl text-white whitespace-nowrap ${
              disabled
                ? "bg-gray-300"
                : "bg-[#FF1419] hover:opacity-90"
            }`}
            disabled={disabled}
            onClick={() => {
              onAdd(
                { ...p },
                mode,
                qty
              );
              // Ya quedó en el carrito: no se vuelve a agregar con la barra.
              seleccion.quitar(p);
            }}
          >
            Agregar
          </button>
        </div>
      </td>
    </tr>
  );
}

/* =========================
   SELECCIÓN DE VARIOS PRODUCTOS
   Tocar una tarjeta (o un renglón de la tabla) la marca; luego
   "Agregar al carrito" de la barra de abajo agrega todas de golpe.
   Los botones, campos y ligas de la tarjeta siguen funcionando
   igual: tocarlos no marca ni desmarca.
========================= */

function esToqueEnControl(e) {
  return Boolean(
    e.target.closest("button, a, input, select, textarea, label")
  );
}

/*
 * Guarda cada producto marcado con la presentación y la cantidad
 * que tenía su tarjeta, para agregarlo igual que con su botón.
 */
function useSeleccionProductos(add, tipoPrecio) {
  const [seleccion, setSeleccion] = useState({});

  const alternar = useCallback((p, mode, qty) => {
    const key = getProductKey(p);

    setSeleccion((prev) => {
      const next = { ...prev };

      if (next[key]) delete next[key];
      else next[key] = { p, mode, qty };

      return next;
    });
  }, []);

  const actualizar = useCallback((p, mode, qty) => {
    const key = getProductKey(p);

    setSeleccion((prev) =>
      prev[key] ? { ...prev, [key]: { p, mode, qty } } : prev
    );
  }, []);

  const quitar = useCallback((p) => {
    const key = getProductKey(p);

    setSeleccion((prev) => {
      if (!prev[key]) return prev;

      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const limpiar = useCallback(() => setSeleccion({}), []);

  const items = Object.values(seleccion);

  const total = items.reduce((acc, { p, mode, qty }) => {
    const precio = getPrecioModo(calcularPreciosProducto(p, tipoPrecio), mode);
    return acc + (precio || 0) * Number(qty || 1);
  }, 0);

  const piezas = items.reduce((acc, { qty }) => acc + Number(qty || 1), 0);

  function agregarTodos() {
    items.forEach(({ p, mode, qty }) => add({ ...p }, mode, qty));
    setSeleccion({});
  }

  return {
    estaSeleccionado: (p) => Boolean(seleccion[getProductKey(p)]),
    alternar,
    actualizar,
    quitar,
    limpiar,
    agregarTodos,
    cantidad: items.length,
    piezas,
    total,
  };
}

/*
 * La casilla que se ve en cada tarjeta. Se puede tocar ella sola
 * o cualquier parte libre de la tarjeta.
 */
function CasillaSeleccion({ seleccionado, disabled, onToggle, nombre }) {
  return (
    <input
      type="checkbox"
      checked={seleccionado}
      disabled={disabled}
      onChange={onToggle}
      aria-label={`Seleccionar ${nombre}`}
      className="w-5 h-5 shrink-0 accent-[#FF1419] cursor-pointer disabled:cursor-not-allowed"
    />
  );
}

/*
 * Barra que aparece mientras hay productos marcados. En el celular
 * queda justo arriba de la barra del carrito; en la computadora,
 * abajo al centro de la pantalla.
 */
function BarraSeleccion({ seleccion }) {
  if (seleccion.cantidad === 0) return null;

  return (
    <div className="fixed inset-x-0 z-40 px-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:inset-x-auto lg:left-[max(1rem,calc(50vw-39rem))] lg:bottom-6 lg:px-0 pointer-events-none">
      <div
        role="region"
        aria-label="Productos seleccionados"
        className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-white border-2 border-[#FF1419] shadow-2xl p-2 lg:min-w-[520px]"
      >
        <div className="min-w-0 flex-1 pl-1">
          <div className="text-sm font-semibold leading-tight truncate">
            {seleccion.cantidad}{" "}
            {seleccion.cantidad === 1 ? "marcado" : "marcados"}
          </div>

          <div className="text-[11px] text-gray-500 tabular-nums truncate">
            {seleccion.piezas} {seleccion.piezas === 1 ? "pieza" : "piezas"} ·{" "}
            {peso(seleccion.total)}
          </div>
        </div>

        <button
          type="button"
          onClick={seleccion.limpiar}
          aria-label="Quitar marcas"
          title="Quitar marcas"
          className="shrink-0 h-10 min-w-10 rounded-xl px-3 text-sm text-gray-600 hover:bg-gray-100 active:bg-gray-100"
        >
          <i className="fas fa-xmark lg:hidden" />
          <span className="hidden lg:inline">Quitar marcas</span>
        </button>

        <button
          type="button"
          onClick={seleccion.agregarTodos}
          className="shrink-0 h-10 rounded-xl px-4 text-sm font-semibold text-white bg-[#FF1419] hover:opacity-90 active:scale-[0.98] whitespace-nowrap"
        >
          <i className="fas fa-cart-plus mr-1.5" />
          Agregar al carrito
        </button>
      </div>
    </div>
  );
}

/* =========================
   LISTA EN CELULAR
   Tres vistas para pantallas chicas: Tarjetas, Lista y Cuadrícula.
   En escritorio se sigue usando la tabla (FilaProducto).
========================= */

const VISTAS_LISTA_MOVIL = [
  { id: "tarjetas", label: "Tarjetas", icon: "fa-grip-lines" },
  { id: "lista", label: "Lista", icon: "fa-list" },
  { id: "cuadricula", label: "Cuadrícula", icon: "fa-table-cells-large" },
];

const VISTA_LISTA_MOVIL_KEY = "cotizador_vista_lista_movil";
const KIT_MARCA_AGUA_KEY = "cotizador_kit_marca_agua";

function useEsPantallaChica() {
  const [chica, setChica] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia(MEDIA_PANTALLA_CHICA).matches
  );

  useEffect(() => {
    const mq = window.matchMedia(MEDIA_PANTALLA_CHICA);
    const onChange = () => setChica(mq.matches);

    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return chica;
}

function cargarVistaListaMovil() {
  try {
    const guardada = localStorage.getItem(VISTA_LISTA_MOVIL_KEY);

    if (VISTAS_LISTA_MOVIL.some((v) => v.id === guardada)) {
      return guardada;
    }
  } catch {
    // Sin acceso a localStorage: se usa la vista por defecto.
  }

  return "tarjetas";
}

function getDescripcionProducto(p) {
  return p.description || p.unitDescription || p.name || "";
}

function getModoInicial(precios) {
  if (precios.unitOnly || !precios.hasUnit) return "pack";
  return "unit";
}

function getPrecioModo(precios, mode) {
  return mode === "unit" ? precios.unitPrice : precios.packPrice;
}

/*
 * Nombre corto de cada presentación, como en la tabla.
 */
function getEtiquetaModo(precios, mode, tipoPrecio) {
  if (mode === "unit") return "Pieza/Litro";
  if (precios.etiquetaPack) return precios.etiquetaPack;
  if (precios.esPrecioDirecto) return getTipoPrecioLabel(tipoPrecio);
  return precios.unitOnly ? "Envase completo" : "Caja/Paquete";
}

/*
 * Muestra "Agregado" un momento después de tocar Agregar,
 * porque en el celular el carrito queda fuera de la pantalla.
 */
function useAvisoAgregado() {
  const [agregado, setAgregado] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  function marcar() {
    setAgregado(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setAgregado(false), 1200);
  }

  return [agregado, marcar];
}

function FotoProductoMovil({ p, className = "" }) {
  if (!p.image) {
    return (
      <div
        className={`rounded-lg bg-gray-100 grid place-content-center text-[10px] text-gray-500 shrink-0 ${className}`}
      >
        Sin foto
      </div>
    );
  }

  // Siempre lleva el botón para ver la foto en grande.
  return (
    <span className={`relative block shrink-0 ${className}`}>
      <img
        src={p.image}
        alt={p.product}
        loading="lazy"
        decoding="async"
        className="w-full h-full rounded-lg bg-white object-contain"
      />
      <BotonMasFotos p={p} />
    </span>
  );
}

/*
 * Botones Pieza / Caja con su precio. Si el producto solo
 * tiene una presentación, muestra ese precio sin botones.
 */
function SelectorPresentacionMovil({
  precios,
  mode,
  setMode,
  tipoPrecio,
  compacto = false,
}) {
  if (precios.hasUnit && precios.hasPack) {
    // En la cuadrícula no caben dos botones lado a lado: van uno sobre otro.
    if (compacto) {
      return (
        <div className="grid gap-1">
          {["unit", "pack"].map((m) => {
            const activo = mode === m;

            return (
              <button
                key={m}
                type="button"
                aria-pressed={activo}
                onClick={() => setMode(m)}
                className={`flex items-baseline justify-between gap-1 rounded-lg border-2 px-2 py-0.5 transition ${
                  activo
                    ? "border-[#FF1419] bg-red-50"
                    : "border-gray-200 bg-white"
                }`}
              >
                <span className="text-[11px] text-gray-500">
                  {m === "unit" ? "Pieza" : "Caja"}
                </span>

                <span className="text-xs font-semibold tabular-nums">
                  {peso(getPrecioModo(precios, m))}
                </span>
              </button>
            );
          })}
        </div>
      );
    }

    return (
      <div className="grid grid-cols-2 gap-1.5">
        {["unit", "pack"].map((m) => {
          const activo = mode === m;

          return (
            <button
              key={m}
              type="button"
              aria-pressed={activo}
              onClick={() => setMode(m)}
              className={`min-w-0 text-left rounded-xl border-2 px-3 py-1.5 transition ${
                activo
                  ? "border-[#FF1419] bg-red-50"
                  : "border-gray-200 bg-white"
              }`}
            >
              <span className="block text-[11px] text-gray-500 truncate">
                {getEtiquetaModo(precios, m, tipoPrecio)}
              </span>

              <span className="block text-sm font-semibold tabular-nums truncate">
                {peso(getPrecioModo(precios, m))}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  const modoUnico = precios.hasPack ? "pack" : "unit";

  return (
    <div className="min-w-0">
      <div className="text-[11px] text-gray-500">
        {getEtiquetaModo(precios, modoUnico, tipoPrecio)}
      </div>

      <div
        className={`font-semibold tabular-nums ${
          compacto ? "text-sm" : "text-base"
        }`}
      >
        {precios.hasPack || precios.hasUnit
          ? peso(getPrecioModo(precios, modoUnico))
          : "—"}
      </div>

      {precios.unitOnly &&
        !precios.esPrecioDirecto &&
        precios.pricePerLtInfo && (
          <div className="text-[11px] text-gray-500 tabular-nums">
            {peso(precios.pricePerLtInfo)} por litro
          </div>
        )}
    </div>
  );
}

function BotonAgregarMovil({
  disabled,
  agregado,
  onClick,
  children,
  className = "",
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold text-white whitespace-nowrap transition active:scale-[0.98] ${
        disabled
          ? "bg-gray-300"
          : agregado
            ? "bg-green-600"
            : "bg-[#FF1419] hover:opacity-90"
      } ${className}`}
    >
      {agregado ? (
        <>
          <i className="fas fa-check" /> Agregado
        </>
      ) : (
        children
      )}
    </button>
  );
}

/* ---------- Vista A: Tarjetas ---------- */

function TarjetaProductoMovil({ p, onAdd, tipoPrecio, seleccion }) {
  const precios = calcularPreciosProducto(p, tipoPrecio);
  const [mode, setModeBase] = useState(() => getModoInicial(precios));
  const [qty, setQtyBase] = useState(1);
  const [agregado, marcarAgregado] = useAvisoAgregado();
  const precio = getPrecioModo(precios, mode);
  const seleccionado = seleccion.estaSeleccionado(p);

  function setMode(m) {
    setModeBase(m);
    seleccion.actualizar(p, m, qty);
  }

  function setQty(n) {
    setQtyBase(n);
    seleccion.actualizar(p, mode, n);
  }

  function alternarSeleccion() {
    if (!precio && !seleccionado) return;
    seleccion.alternar(p, mode, qty);
  }

  return (
    <div
      onClick={(e) => {
        if (!esToqueEnControl(e)) alternarSeleccion();
      }}
      className={`rounded-2xl shadow-sm border-2 p-3 space-y-3 cursor-pointer transition-colors ${
        seleccionado
          ? "bg-red-50 border-[#FF1419]"
          : "bg-white border-gray-100"
      }`}
    >
      <div className="flex gap-3">
        <FotoProductoMovil p={productoSegunModo(p, mode)} className="w-16 h-16" />

        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="font-semibold leading-tight flex-1 min-w-0">
              {p.product}
            </div>

            <CasillaSeleccion
              seleccionado={seleccionado}
              disabled={!precio && !seleccionado}
              onToggle={alternarSeleccion}
              nombre={p.product}
            />
          </div>

          <div className="text-sm text-gray-700 leading-snug">
            {getDescripcionProducto(p) || "—"}
          </div>

          <div className="text-[11px] text-gray-500 truncate">
            {precios.brand}
            {p.sku && <> · SKU {p.sku}</>}
          </div>

          <BotonVerFicha p={p} />
        </div>
      </div>

      <SelectorPresentacionMovil
        precios={precios}
        mode={mode}
        setMode={setMode}
        tipoPrecio={tipoPrecio}
      />

      <div className="flex items-center gap-2">
        <Qty value={qty} onChange={setQty} />

        <BotonAgregarMovil
          disabled={!precio}
          agregado={agregado}
          className="flex-1 min-w-0 h-10 px-3 text-sm"
          onClick={() => {
            onAdd({ ...p }, mode, qty);
            setQtyBase(1);
            seleccion.quitar(p);
            marcarAgregado();
          }}
        >
          Agregar {precio ? peso(precio * qty) : ""}
        </BotonAgregarMovil>
      </div>
    </div>
  );
}

/* ---------- Vista B: Lista rápida ---------- */

function RenglonProductoMovil({
  p,
  onAdd,
  tipoPrecio,
  enCarrito,
  onAbrir,
  seleccion,
}) {
  const precios = calcularPreciosProducto(p, tipoPrecio);
  const mode = getModoInicial(precios);
  const precio = getPrecioModo(precios, mode);
  const [agregado, marcarAgregado] = useAvisoAgregado();
  // Suma pieza y caja: desde el panel se puede agregar cualquiera de las dos.
  const cantidad = enCarrito(p, "unit") + enCarrito(p, "pack");
  const seleccionado = seleccion.estaSeleccionado(p);

  // En la Lista se marca con la presentación de entrada y 1 pieza;
  // para elegir Caja o cantidad está el botón de opciones.
  function alternarSeleccion() {
    if (!precio && !seleccionado) return;
    seleccion.alternar(p, mode, 1);
  }

  return (
    <div
      onClick={(e) => {
        if (!esToqueEnControl(e)) alternarSeleccion();
      }}
      className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors ${
        seleccionado ? "bg-red-50" : ""
      }`}
    >
      <CasillaSeleccion
        seleccionado={seleccionado}
        disabled={!precio && !seleccionado}
        onToggle={alternarSeleccion}
        nombre={p.product}
      />

      <div className="flex items-center gap-3 min-w-0 flex-1 text-left">
        <FotoProductoMovil p={p} className="w-12 h-12" />

        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-tight break-words">
            {p.product}
          </span>

          <span className="block text-xs text-gray-600 truncate">
            {getDescripcionProducto(p) || "—"}
          </span>

          <span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
            <span className="whitespace-nowrap text-sm font-semibold">
              {precio ? peso(precio) : "—"}
            </span>

            <span className="min-w-0 text-[11px] text-gray-500">
              {getEtiquetaModo(precios, mode, tipoPrecio)}
            </span>

            {precios.hasUnit && precios.hasPack && (
              <span className="whitespace-nowrap text-[11px] text-gray-500">
                Caja {peso(precios.packPrice)}
              </span>
            )}
          </span>
        </span>
      </div>

      {cantidad > 0 && (
        <span
          className="min-w-8 h-8 px-2 rounded-full bg-red-50 text-[#FF1419] text-sm font-bold grid place-content-center tabular-nums"
          aria-label={`${cantidad} en el carrito`}
        >
          {cantidad}
        </span>
      )}

      <button
        type="button"
        aria-label={`Opciones de ${p.product}: pieza o caja y cantidad`}
        onClick={() => onAbrir(p)}
        className="w-9 h-10 shrink-0 rounded-full text-gray-500 grid place-content-center active:bg-gray-100"
      >
        <i className="fas fa-ellipsis-vertical" />
      </button>

      <button
        type="button"
        disabled={!precio}
        aria-label={`Agregar 1 ${p.product}`}
        onClick={() => {
          onAdd({ ...p }, mode, 1);
          seleccion.quitar(p);
          marcarAgregado();
        }}
        className={`w-10 h-10 shrink-0 rounded-full text-white text-xl grid place-content-center transition active:scale-95 ${
          !precio
            ? "bg-gray-300"
            : agregado
              ? "bg-green-600"
              : "bg-[#FF1419]"
        }`}
      >
        <i className={`fas ${agregado ? "fa-check" : "fa-plus"} text-base`} />
      </button>
    </div>
  );
}

/*
 * Panel que sube desde abajo al tocar un renglón de la Lista:
 * ahí se elige Pieza o Caja y la cantidad.
 */
function HojaProductoMovil({ p, onAdd, tipoPrecio, onCerrar, seleccion }) {
  const precios = calcularPreciosProducto(p, tipoPrecio);
  const [mode, setMode] = useState(() => getModoInicial(precios));
  const [qty, setQty] = useState(1);
  const precio = getPrecioModo(precios, mode);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onCerrar();
    }

    // Mientras el panel está abierto, la lista de atrás no se mueve.
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflowAnterior;
    };
  }, [onCerrar]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-end lg:hidden"
      onClick={onCerrar}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={p.product}
        onClick={(e) => e.stopPropagation()}
        className="w-full bg-white rounded-t-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain"
      >
        <div className="flex gap-3">
          <FotoProductoMovil p={productoSegunModo(p, mode)} className="w-20 h-20" />

          <div className="min-w-0 flex-1">
            <div className="font-semibold leading-tight">{p.product}</div>

            <div className="text-sm text-gray-700">
              {getDescripcionProducto(p) || "—"}
            </div>

            <div className="text-[11px] text-gray-500">
              {precios.brand}
              {p.sku && <> · SKU {p.sku}</>}
              {p.code && <> · UPC {p.code}</>}
            </div>

            <BotonVerFicha p={p} />
          </div>

          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="w-9 h-9 shrink-0 rounded-full bg-gray-100 text-gray-600 text-xl leading-none"
          >
            ×
          </button>
        </div>

        <SelectorPresentacionMovil
          precios={precios}
          mode={mode}
          setMode={setMode}
          tipoPrecio={tipoPrecio}
        />

        <div className="flex items-center gap-2">
          <Qty value={qty} onChange={setQty} />

          <button
            type="button"
            disabled={!precio}
            onClick={() => {
              onAdd({ ...p }, mode, qty);
              seleccion.quitar(p);
              onCerrar();
            }}
            className={`flex-1 min-w-0 h-11 rounded-xl text-white font-semibold whitespace-nowrap ${
              precio ? "bg-[#FF1419]" : "bg-gray-300"
            }`}
          >
            Agregar {precio ? peso(precio * qty) : ""}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Vista C: Cuadrícula ---------- */

function CeldaProductoMovil({
  p,
  onAdd,
  tipoPrecio,
  enCarrito,
  lineKeyFor,
  decLine,
  seleccion,
}) {
  const precios = calcularPreciosProducto(p, tipoPrecio);
  const [mode, setModeBase] = useState(() => getModoInicial(precios));
  const precio = getPrecioModo(precios, mode);
  const cantidad = enCarrito(p, mode);
  const seleccionado = seleccion.estaSeleccionado(p);

  function setMode(m) {
    setModeBase(m);
    seleccion.actualizar(p, m, 1);
  }

  function alternarSeleccion() {
    if (!precio && !seleccionado) return;
    seleccion.alternar(p, mode, 1);
  }

  return (
    <div
      onClick={(e) => {
        if (!esToqueEnControl(e)) alternarSeleccion();
      }}
      className={`rounded-2xl shadow-sm border-2 p-2 flex flex-col gap-2 min-w-0 cursor-pointer transition-colors ${
        seleccionado
          ? "bg-red-50 border-[#FF1419]"
          : "bg-white border-gray-100"
      }`}
    >
      <div className="relative">
        <FotoProductoMovil p={productoSegunModo(p, mode)} className="w-full aspect-square" />

        <span className="absolute top-1 left-1 rounded-md bg-white/90 p-0.5 grid place-content-center">
          <CasillaSeleccion
            seleccionado={seleccionado}
            disabled={!precio && !seleccionado}
            onToggle={alternarSeleccion}
            nombre={p.product}
          />
        </span>
      </div>

      <div className="min-w-0">
        <div className="text-sm font-semibold leading-tight break-words">
          {p.product}
        </div>

        <div className="text-xs text-gray-600 leading-snug line-clamp-2">
          {getDescripcionProducto(p) || "—"}
        </div>
      </div>

      <div className="mt-auto space-y-2">
        <SelectorPresentacionMovil
          precios={precios}
          mode={mode}
          setMode={setMode}
          tipoPrecio={tipoPrecio}
          compacto
        />

        {cantidad > 0 ? (
          <div className="flex items-center justify-between rounded-xl border-2 border-[#FF1419] overflow-hidden">
            <button
              type="button"
              aria-label="Quitar 1"
              onClick={() => decLine(lineKeyFor(p, mode))}
              className="w-9 h-8 text-[#FF1419] text-lg"
            >
              −
            </button>

            <span className="text-sm font-bold tabular-nums">
              {cantidad}
            </span>

            <button
              type="button"
              aria-label="Agregar 1"
              onClick={() => onAdd({ ...p }, mode, 1)}
              className="w-9 h-8 text-[#FF1419] text-lg"
            >
              +
            </button>
          </div>
        ) : (
          <BotonAgregarMovil
            disabled={!precio}
            agregado={false}
            className="w-full h-9 text-sm"
            onClick={() => {
              onAdd({ ...p }, mode, 1);
              seleccion.quitar(p);
            }}
          >
            Agregar
          </BotonAgregarMovil>
        )}
      </div>
    </div>
  );
}

function ListaProductosMovil({
  filtered,
  tipoPrecio,
  add,
  cart,
  lineKeyFor,
  decLine,
  seleccion,
}) {
  const [vista, setVista] = useState(cargarVistaListaMovil);
  const [productoAbierto, setProductoAbierto] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(VISTA_LISTA_MOVIL_KEY, vista);
    } catch {
      // Sin acceso a localStorage: la vista no se recuerda.
    }
  }, [vista]);

  const cantidadesCarrito = useMemo(() => {
    const mapa = new Map();

    cart.forEach((linea) => {
      mapa.set(
        linea.key,
        (mapa.get(linea.key) || 0) + Number(linea.qty || 0)
      );
    });

    return mapa;
  }, [cart]);

  const enCarrito = (p, mode) =>
    cantidadesCarrito.get(lineKeyFor(p, mode)) || 0;

  const cerrarHoja = useCallback(() => setProductoAbierto(null), []);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-gray-500 tabular-nums">
          {filtered.length}{" "}
          {filtered.length === 1 ? "producto" : "productos"}
        </div>

        <div
          className="flex rounded-xl bg-white border border-gray-200 p-0.5"
          role="radiogroup"
          aria-label="Forma de ver la lista"
        >
          {VISTAS_LISTA_MOVIL.map((v) => (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={vista === v.id}
              onClick={() => setVista(v.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                vista === v.id
                  ? "bg-[#FF1419] text-white"
                  : "text-gray-600"
              }`}
            >
              <i className={`fas ${v.icon}`} />
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm p-4 text-gray-500">
          Sin resultados.
        </div>
      ) : vista === "lista" ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 divide-y">
          {filtered.map((p) => (
            <RenglonProductoMovil
              key={getProductKey(p)}
              p={p}
              onAdd={add}
              tipoPrecio={tipoPrecio}
              enCarrito={enCarrito}
              onAbrir={setProductoAbierto}
              seleccion={seleccion}
            />
          ))}
        </div>
      ) : vista === "cuadricula" ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {filtered.map((p) => (
            <CeldaProductoMovil
              key={getProductKey(p)}
              p={p}
              onAdd={add}
              tipoPrecio={tipoPrecio}
              enCarrito={enCarrito}
              lineKeyFor={lineKeyFor}
              decLine={decLine}
              seleccion={seleccion}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((p) => (
            <TarjetaProductoMovil
              key={getProductKey(p)}
              p={p}
              onAdd={add}
              tipoPrecio={tipoPrecio}
              seleccion={seleccion}
            />
          ))}
        </div>
      )}

      {vista === "lista" && productoAbierto && (
        <HojaProductoMovil
          key={getProductKey(productoAbierto)}
          p={productoAbierto}
          onAdd={add}
          tipoPrecio={tipoPrecio}
          onCerrar={cerrarHoja}
          seleccion={seleccion}
        />
      )}
    </div>
  );
}

/*
 * Barra fija abajo en el celular con el total del carrito.
 * Al tocarla se abre el carrito. Hace un pequeño salto cuando
 * se agrega algo, para que se note sin ver el carrito.
 */
function BarraCarritoMovil({ cantidad, total, onAbrir }) {
  const [salto, setSalto] = useState(false);
  const cantidadAnteriorRef = useRef(cantidad);

  useEffect(() => {
    const aumento = cantidad > cantidadAnteriorRef.current;
    cantidadAnteriorRef.current = cantidad;

    if (!aumento) {
      setSalto(false);
      return;
    }

    setSalto(true);
    const t = setTimeout(() => setSalto(false), 180);
    return () => clearTimeout(t);
  }, [cantidad]);

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 lg:hidden px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pointer-events-none">
      <button
        type="button"
        onClick={onAbrir}
        className={`pointer-events-auto w-full flex items-center justify-between gap-3 rounded-2xl bg-gray-900 text-white px-4 py-3 shadow-2xl transition-transform duration-150 motion-reduce:transition-none ${
          salto ? "scale-[1.03]" : "scale-100"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <i className="fas fa-shopping-cart" />

          {cantidad > 0 ? (
            <>
              <span className="truncate text-sm text-gray-300">
                {cantidad} {cantidad === 1 ? "artículo" : "artículos"}
              </span>

              <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
                {peso(total)}
              </span>
            </>
          ) : (
            <span className="truncate">Carrito vacío</span>
          )}
        </span>

        <span className="shrink-0 rounded-lg bg-[#FF1419] px-3 py-1 text-sm font-semibold">
          Ver carrito
        </span>
      </button>
    </div>
  );
}

/*
 * Mientras el carrito del celular está abierto: bloquea el scroll de
 * la lista de atrás, cierra con Atrás del teléfono o Escape (primero
 * la ventana de confirmación si hay una) y lleva el foco al panel.
 * Regresa false los primeros 350 ms tras abrir, para que un doble
 * toque en "Ver carrito" no caiga en el botón de cotización PDF.
 */
function usePanelCarritoMovil({
  abierto,
  setAbierto,
  cerrar,
  hayDialogo,
  cerrarDialogos,
  enfocarRef,
}) {
  const [listo, setListo] = useState(false);
  const ultimoRef = useRef({});
  ultimoRef.current = { setAbierto, cerrar, hayDialogo, cerrarDialogos };

  useEffect(() => {
    if (!abierto) {
      setListo(false);
      return;
    }

    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // El foco va al panel cuando termina de subir (antes aún no es visible).
    const timer = setTimeout(() => {
      setListo(true);
      enfocarRef.current?.focus({ preventScroll: true });
    }, 350);

    function onPopState() {
      const u = ultimoRef.current;

      if (u.hayDialogo) {
        // Atrás cierra la ventana de confirmación y deja el carrito.
        u.cerrarDialogos();
        window.history.pushState({ carritoMovil: true }, "");
        return;
      }

      u.setAbierto(false);
    }

    function onKey(e) {
      if (e.key !== "Escape") return;

      const u = ultimoRef.current;
      if (u.hayDialogo) u.cerrarDialogos();
      else u.cerrar();
    }

    window.addEventListener("popstate", onPopState);
    window.addEventListener("keydown", onKey);

    return () => {
      clearTimeout(timer);
      document.body.style.overflow = overflowAnterior;
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("keydown", onKey);
    };
  }, [abierto, enfocarRef]);

  return listo;
}

/*
 * Una línea del carrito: nombre, presentación, cantidad y total.
 */
function LineaCarrito({ linea: l, decLine, incLine, updateLineQty, removeLine }) {
  return (
    <li className="flex gap-3 p-3">
      {l.image ? (
        <img
          src={l.image}
          alt=""
          loading="lazy"
          decoding="async"
          className="w-12 h-12 shrink-0 rounded-lg bg-white object-contain"
        />
      ) : null}

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-medium leading-tight break-words">
              {l.product}
            </div>

            <div className="text-[11px] leading-tight text-gray-500">
              {l.description || "—"}
            </div>

            <div className="text-[11px] leading-tight text-gray-500">
              {l.brand} · {getTipoPrecioLabel(l.tipoPrecio)} ·{" "}
              {l.mode === "unit" ? "Pieza/Litro" : "Caja/Paquete"}
            </div>
          </div>

          <button
            type="button"
            className="shrink-0 -mt-1 -mr-1 min-h-10 rounded-lg px-3 text-xs text-red-600 hover:bg-red-50 active:bg-red-50"
            onClick={() => removeLine(l.key)}
          >
            Quitar
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Quitar 1"
              className="w-9 h-9 rounded-lg bg-gray-100 hover:bg-gray-200 active:bg-gray-200 grid place-content-center text-lg"
              onClick={() => decLine(l.key)}
            >
              −
            </button>

            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={l.qty}
              aria-label={`Cantidad de ${l.product}`}
              onChange={(e) => {
                const nextQty = parseInt(e.target.value, 10);

                if (nextQty === 0) {
                  removeLine(l.key);
                  return;
                }

                if (Number.isNaN(nextQty) || nextQty < 1) {
                  updateLineQty(l.key, 1);
                  return;
                }

                updateLineQty(l.key, nextQty);
              }}
              className="w-12 h-9 text-center border rounded-lg text-sm"
            />

            <button
              type="button"
              aria-label="Agregar 1"
              className="w-9 h-9 rounded-lg bg-gray-100 hover:bg-gray-200 active:bg-gray-200 grid place-content-center text-lg"
              onClick={() => incLine(l.key)}
            >
              +
            </button>
          </div>

          <div className="ml-auto text-right">
            <div className="text-[11px] text-gray-500 tabular-nums whitespace-nowrap">
              {peso(l.unitPrice)} c/u
            </div>

            <div className="font-semibold tabular-nums whitespace-nowrap">
              {peso(l.unitPrice * l.qty)}
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}
