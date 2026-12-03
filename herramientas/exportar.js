"use strict";

import { map } from "../interfaz/interfaz.js";

const panel = document.getElementById("panelExport");
let exportando = false;
let libreria = null;
panel.replaceChildren();

const titulo = document.createElement("h2");
titulo.className = "tool-panel__title";
titulo.textContent = "Exportar mapa";
const campo = document.createElement("div");
campo.className = "leyenda-campo";
const etiqueta = document.createElement("label");
etiqueta.htmlFor = "exportFilename";
etiqueta.textContent = "Nombre del archivo";
const nombre = document.createElement("input");
nombre.id = "exportFilename";
nombre.type = "text";
nombre.value = "mapa-recorrido";
nombre.maxLength = 100;
campo.append(etiqueta, nombre);
const boton = document.createElement("button");
boton.type = "button";
boton.className = "elementos-boton elementos-boton--principal";
boton.textContent = "Exportar vista en PNG";
const estado = document.createElement("p");
estado.className = "elementos-estado";
estado.setAttribute("role", "status");
estado.setAttribute("aria-live", "polite");
estado.textContent = "Exporta el encuadre actual con los elementos, la ruta y la leyenda visible.";
panel.append(titulo, campo, boton, estado);

function cargarLibreria() {
  if (!libreria) {
    libreria = import("https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/+esm")
      .then(modulo => modulo.default).catch(error => {
        libreria = null;
        throw error;
      });
  }
  return libreria;
}

function esperarMapa() {
  return new Promise((resolve, reject) => {
    const inicio = Date.now();
    function comprobar() {
      let pendiente = false;
      map.eachLayer(capa => {
        if (typeof capa.isLoading === "function" && capa.isLoading()) pendiente = true;
      });
      if (!pendiente) resolve();
      else if (Date.now() - inicio > 15000) {
        reject(new Error("Espera a que carguen las calles e intenta otra vez."));
      } else setTimeout(comprobar, 150);
    }
    comprobar();
  });
}

function cargarImagen(url, cache) {
  if (cache.has(url)) return cache.get(url);
  const promesa = new Promise((resolve, reject) => {
    const imagen = new Image();
    const limite = setTimeout(() => terminar(false), 15000);
    function terminar(correcto) {
      clearTimeout(limite);
      imagen.onload = null;
      imagen.onerror = null;
      if (correcto) resolve(imagen);
      else reject(new Error("No se pudo cargar una imagen para exportar."));
    }
    if (!url.startsWith("data:") && !url.startsWith("blob:")) imagen.crossOrigin = "anonymous";
    imagen.onload = () => terminar(true);
    imagen.onerror = () => terminar(false);
    imagen.src = url;
  });
  cache.set(url, promesa);
  return promesa;
}

function hijosOrdenados(nodo) {
  return [...nodo.children]
    .map((elemento, orden) => ({
      elemento, orden,
      z: Number.parseFloat(getComputedStyle(elemento).zIndex) || 0
    }))
    .sort((a, b) => a.z - b.z || a.orden - b.orden)
    .map(item => item.elemento);
}

/* Registra posiciones reales, sin mover el mapa ni volver a proyectar la ruta. */
function fotografiarCapas(contenedor) {
  const limite = contenedor.getBoundingClientRect();
  const trabajos = [];

  function posicion(nodo) {
    const r = nodo.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0 || r.right <= limite.left ||
        r.left >= limite.right || r.bottom <= limite.top || r.top >= limite.bottom) return null;
    return { x: r.left - limite.left, y: r.top - limite.top, ancho: r.width, alto: r.height };
  }

  function recorrer(nodo, opacidadPadre = 1) {
    const estilo = getComputedStyle(nodo);
    if (estilo.display === "none" || estilo.visibility === "hidden") return;
    const opacidad = opacidadPadre * (Number.parseFloat(estilo.opacity) || 0);
    if (opacidad <= 0) return;
    const tag = nodo.tagName.toLowerCase();
    const rect = posicion(nodo);

    if (tag === "svg") {
      if (!rect) return;
      const copia = nodo.cloneNode(true);
      copia.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      copia.setAttribute("width", String(rect.ancho));
      copia.setAttribute("height", String(rect.alto));
      // Conserva viewBox y el orden de los trazos. El desplazamiento
      // del SVG ya está incluido en su rectángulo de pantalla.
      copia.style.cssText = `display:block;position:static;transform:none;margin:0;` +
        `width:${rect.ancho}px;height:${rect.alto}px;overflow:visible;`;
      trabajos.push({ tipo: "svg", ...rect, opacidad,
        texto: new XMLSerializer().serializeToString(copia) });
      return;
    }

    if (tag === "img") {
      if (!rect) return;
      if (!nodo.complete || !nodo.naturalWidth) throw new Error("Una imagen visible no ha terminado de cargar.");
      trabajos.push({ tipo: "imagen", ...rect, opacidad, url: nodo.currentSrc || nodo.src });
      return;
    }

    if (nodo.matches(".recursos-flotante, .ruta-extremo, .ruta-vertice, " +
        ".leaflet-tooltip, .leaflet-popup, .leaflet-control-attribution")) {
      if (!rect) return;
      const copia = nodo.cloneNode(true);
      const anchoBase = nodo.offsetWidth || rect.ancho;
      const altoBase = nodo.offsetHeight || rect.alto;
      // Captura el bloque aislado, sin las transformaciones de Leaflet.
      // Su escala se aplica una sola vez al componer el PNG.
      const propiedades = {
        position: "relative", transform: "none", "transform-origin": "0 0",
        top: "0", left: "0", right: "auto", bottom: "auto", margin: "0",
        width: `${anchoBase}px`, height: `${altoBase}px`,
        "min-width": "0", "max-width": "none", opacity: "1",
        visibility: "visible", outline: "none"
      };
      for (const [clave, valor] of Object.entries(propiedades)) copia.style.setProperty(clave, valor, "important");
      trabajos.push({ tipo: "html", ...rect, opacidad, copia, anchoBase, altoBase });
      return;
    }

    if (tag === "canvas") {
      if (!rect) return;
      const copia = document.createElement("canvas");
      copia.width = nodo.width;
      copia.height = nodo.height;
      copia.getContext("2d").drawImage(nodo, 0, 0);
      trabajos.push({ tipo: "canvas", ...rect, opacidad, copia });
      return;
    }

    for (const hijo of hijosOrdenados(nodo)) recorrer(hijo, opacidad);
  }

  const pane = contenedor.querySelector(".leaflet-map-pane");
  if (!pane) throw new Error("No se encontró el contenido del mapa.");
  recorrer(pane);
  // Conserva la atribución; excluye los demás controles.
  const atribucion = contenedor.querySelector(".leaflet-control-attribution");
  if (atribucion) recorrer(atribucion);
  if (!trabajos.some(item => item.tipo === "imagen")) throw new Error("No se encontraron imágenes del mapa base.");
  return { trabajos, ancho: limite.width, alto: limite.height };
}

async function capturarBloque(trabajo, html2canvas, escala) {
  const soporte = document.createElement("div");
  soporte.style.cssText = `position:fixed;left:-100000px;top:0;pointer-events:none;` +
    `width:${trabajo.anchoBase}px;height:${trabajo.altoBase}px;`;
  soporte.appendChild(trabajo.copia);
  document.body.appendChild(soporte);
  try {
    return await html2canvas(trabajo.copia, {
      backgroundColor: null,
      width: trabajo.anchoBase, height: trabajo.altoBase,
      scale: Math.min(4, Math.max(1, escala * trabajo.ancho / trabajo.anchoBase)),
      windowWidth: innerWidth, windowHeight: innerHeight,
      useCORS: true, allowTaint: false, logging: false, imageTimeout: 15000
    });
  } finally { soporte.remove(); }
}

function crearPNG(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error("No se pudo generar el PNG."));
    }, "image/png");
  });
}

function descargar(blob) {
  const archivo = (nombre.value.trim() || "mapa-recorrido")
    .replace(/\.png$/i, "")
    .replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "mapa-recorrido";
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = `${archivo}.png`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function exportarVistaPNG() {
  if (exportando) return;
  exportando = true;
  boton.disabled = true;
  boton.textContent = "Exportando…";
  estado.textContent = "Preparando la vista actual…";
  const controles = [];
  let canvas = null;
  let bloqueo = null;

  try {
    const html2canvas = await cargarLibreria();
    await esperarMapa();
    if (document.fonts?.ready) await document.fonts.ready;
    for (const clave of ["dragging", "scrollWheelZoom", "doubleClickZoom", "touchZoom", "boxZoom", "keyboard"]) {
      const control = map[clave];
      if (control?.enabled()) { control.disable(); controles.push(control); }
    }
    bloqueo = document.createElement("style");
    bloqueo.textContent = ".map-panels, .map-panels *, #map { pointer-events:none !important; }";
    document.head.appendChild(bloqueo);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    const escena = fotografiarCapas(map.getContainer());
    const escala = Math.min(2, Math.max(1, devicePixelRatio || 1),
      Math.sqrt(16000000 / (escena.ancho * escena.alto)));
    canvas = document.createElement("canvas");
    canvas.width = Math.round(escena.ancho * escala);
    canvas.height = Math.round(escena.alto * escala);
    const contexto = canvas.getContext("2d");
    if (!contexto) throw new Error("No se pudo preparar la imagen.");
    contexto.setTransform(escala, 0, 0, escala, 0, 0);
    contexto.fillStyle = "#edf2f7";
    contexto.fillRect(0, 0, escena.ancho, escena.alto);

    const cache = new Map();
    // Precarga sin alterar el orden de las capas.
    await Promise.all(escena.trabajos.map(trabajo => {
      if (trabajo.tipo === "imagen") return cargarImagen(trabajo.url, cache);
      if (trabajo.tipo === "svg") {
        trabajo.url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(trabajo.texto);
        return cargarImagen(trabajo.url, cache);
      }
    }));

    for (let i = 0; i < escena.trabajos.length; i++) {
      const trabajo = escena.trabajos[i];
      estado.textContent = `Preparando imagen… ${Math.round((i + 1) / escena.trabajos.length * 100)} %`;
      let imagen;
      if (trabajo.tipo === "html") imagen = await capturarBloque(trabajo, html2canvas, escala);
      else if (trabajo.tipo === "canvas") imagen = trabajo.copia;
      else imagen = await cargarImagen(trabajo.url, cache);

      contexto.globalAlpha = trabajo.opacidad;
      contexto.drawImage(imagen, trabajo.x, trabajo.y, trabajo.ancho, trabajo.alto);
      if (trabajo.tipo === "html" || trabajo.tipo === "canvas") {
        imagen.width = 0;
        imagen.height = 0;
      }
    }
    contexto.globalAlpha = 1;
    descargar(await crearPNG(canvas));
    estado.textContent = "PNG generado sin cambiar el encuadre del mapa.";
  } catch (error) {
    console.error("Error al exportar:", error);
    estado.textContent = error.message || "No se pudo exportar el mapa.";
  } finally {
    bloqueo?.remove();
    controles.forEach(control => control.enable());
    if (canvas) { canvas.width = 0; canvas.height = 0; }
    boton.disabled = false;
    boton.textContent = "Exportar vista en PNG";
    exportando = false;
  }
}

boton.addEventListener("click", exportarVistaPNG);
