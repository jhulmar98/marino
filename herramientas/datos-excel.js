"use strict";

const libros = new Map();
const scripts = new Map();
let lector = null;

export function normalizar(valor) {
  return String(valor ?? "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function numero(valor) {
  if (valor === null || valor === undefined || typeof valor === "boolean") return null;
  if (typeof valor === "string" && !valor.trim()) return null;
  const resultado = Number(typeof valor === "string" ? valor.trim().replace(",", ".") : valor);
  return Number.isFinite(resultado) ? resultado : null;
}

export async function leerExcel(url) {
  const clave = String(url);
  if (libros.has(clave)) return libros.get(clave);

  const promesa = (async () => {
    const controlador = new AbortController();
    const limite = setTimeout(() => controlador.abort(), 20000);
    try {
      if (!lector) lector = import("./vendor/xlsx.mjs").catch(error => { lector = null; throw error; });
      const [XLSX, respuesta] = await Promise.all([
        lector,
        fetch(clave, { signal: controlador.signal })
      ]);
      if (!respuesta.ok) throw new Error(`No se pudo leer ${new URL(clave).pathname.split("/").pop()} (${respuesta.status}).`);
      const libro = XLSX.read(await respuesta.arrayBuffer(), { type: "array", cellDates: false });
      const hoja = libro.Sheets[libro.SheetNames[0]];
      if (!hoja) throw new Error("El Excel no contiene hojas.");
      const filas = XLSX.utils.sheet_to_json(hoja, { raw: true, defval: null, blankrows: false });
      return filas.map(fila => Object.fromEntries(
        Object.entries(fila).map(([columna, valor]) => [normalizar(columna), valor])
      ));
    } finally {
      clearTimeout(limite);
    }
  })();

  libros.set(clave, promesa);
  promesa.catch(() => libros.delete(clave));
  return promesa;
}

export function cargarScript(url) {
  const clave = String(url);
  if (scripts.has(clave)) return scripts.get(clave);
  const promesa = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const limite = setTimeout(() => fallo(), 15000);
    script.src = clave;
    script.async = true;
    script.onload = () => { clearTimeout(limite); resolve(); };
    function fallo() {
      clearTimeout(limite);
      script.remove();
      reject(new Error("No se pudo cargar la librería del mapa de calor."));
    }
    script.onerror = fallo;
    document.head.appendChild(script);
  });
  scripts.set(clave, promesa);
  promesa.catch(() => scripts.delete(clave));
  return promesa;
}

export function crearTarjetaCapa({ id, titulo, resumen, orden }) {
  const paneles = document.querySelector(".map-panels");
  if (!paneles) throw new Error("No se encontró el contenedor de tarjetas del mapa.");

  const tarjeta = document.createElement("section");
  tarjeta.id = `capa-${id}`;
  tarjeta.className = "geofence-control datos-card";
  tarjeta.dataset.ordenCapa = String(orden);
  tarjeta.setAttribute("aria-label", titulo);

  const etiqueta = document.createElement("label");
  etiqueta.className = "switch-row";
  const texto = document.createElement("span");
  texto.textContent = titulo;
  const activar = document.createElement("input");
  activar.type = "checkbox";
  activar.id = `activar-${id}`;
  activar.className = "switch-input";
  const track = document.createElement("span");
  track.className = "switch-track";
  track.setAttribute("aria-hidden", "true");
  etiqueta.append(texto, activar, track);

  const detalles = document.createElement("details");
  detalles.className = "sector-dropdown datos-detalles";
  const encabezado = document.createElement("summary");
  encabezado.textContent = resumen;
  const contenido = document.createElement("div");
  contenido.className = "datos-contenido";
  detalles.append(encabezado, contenido);

  const estado = document.createElement("p");
  estado.className = "status datos-estado";
  estado.setAttribute("role", "status");
  estado.setAttribute("aria-live", "polite");
  estado.textContent = "Desactivado. Activa la capa para mostrarla en el mapa.";
  tarjeta.append(etiqueta, detalles, estado);

  const siguiente = [...paneles.children].find(nodo =>
    nodo.dataset.ordenCapa !== undefined
      ? Number(nodo.dataset.ordenCapa) > orden
      : true
  );
  paneles.insertBefore(tarjeta, siguiente || null);
  return { tarjeta, activar, contenido, estado, detalles };
}

export function horaExcel(valor) {
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) return valor.getHours();
  if (typeof valor === "number" && Number.isFinite(valor)) {
    const fraccion = ((valor % 1) + 1) % 1;
    return Math.min(23, Math.floor((fraccion * 86400 + 0.00001) / 3600));
  }
  const coincidencia = String(valor ?? "").trim().match(/^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?$/i);
  if (!coincidencia || Number(coincidencia[2]) > 59) return null;
  let hora = Number(coincidencia[1]);
  if (coincidencia[3]) {
    if (hora < 1 || hora > 12) return null;
    hora = hora % 12 + (/^p/i.test(coincidencia[3]) ? 12 : 0);
  }
  return hora >= 0 && hora <= 23 ? hora : null;
}

export function horarioExcel(valor) {
  const hora = horaExcel(valor);
  if (hora === null) return "Sin dato";
  if (hora < 6) return "Madrugada";
  if (hora < 12) return "Mañana";
  if (hora < 18) return "Tarde";
  return "Noche";
}

export function mesExcel(valor) {
  let año, mes;
  if (typeof valor === "number" && Number.isFinite(valor) && valor > 0) {
    const fecha = new Date(Date.UTC(1899, 11, 30) + Math.floor(valor) * 86400000);
    año = fecha.getUTCFullYear();
    mes = fecha.getUTCMonth() + 1;
  } else if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    año = valor.getFullYear();
    mes = valor.getMonth() + 1;
  } else {
    const texto = String(valor ?? "").trim();
    const iso = texto.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    const local = texto.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (iso) { año = Number(iso[1]); mes = Number(iso[2]); }
    else if (local) { año = Number(local[3]); mes = Number(local[2]); }
  }
  return año && mes >= 1 && mes <= 12 ? `${año}-${String(mes).padStart(2, "0")}` : "Sin dato";
}

export function nombreMes(clave) {
  if (!/^\d{4}-\d{2}$/.test(clave)) return clave;
  const nombres = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  return `${nombres[Number(clave.slice(5)) - 1]} ${clave.slice(0, 4)}`;
}
