"use strict";

/* ==========================================
   FIREBASE
========================================== */

import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getFirestore,
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAg_7oOU6Rp4s3qAZz33xVNqDUl_K505lE",
  authDomain: "drones-fdf6f.firebaseapp.com",
  projectId: "drones-fdf6f",
  storageBucket: "drones-fdf6f.firebasestorage.app",
  messagingSenderId: "779349579009",
  appId: "1:779349579009:web:55f7f1d51b6f3c19877700",
  measurementId: "G-GDHN2CHST3"
};

/* ==========================================
   CONFIGURACIÓN
========================================== */

const CONFIG = {
  coleccion: "geofences",

  centro: [-12.0965, -77.0290],
  zoom: 15,
  zoomMaximo: 19,

  colores: [
    "#8b5cf6",
    "#2563eb",
    "#16a34a",
    "#e11d48",
    "#f59e0b",
    "#0891b2"
  ]
};

/* ==========================================
   INTERFAZ
========================================== */

const $ = id => document.getElementById(id);

const ui = {
  activar: $("toggleGeofences"),
  desplegable: $("sectorDropdown"),
  seleccionarTodos: $("selectAll"),
  lista: $("sectorList"),
  estado: $("status"),

  herramientas: document.querySelector(".tools-card"),
  pestañas: [
    ...document.querySelectorAll(".tools-tab[role='tab']")
  ]
};

/* ==========================================
   MAPA COMPARTIDO

   Los futuros módulos podrán importar map
   y dibujar sobre este mismo mapa.
========================================== */

export const map = L.map("map", {
  center: CONFIG.centro,
  zoom: CONFIG.zoom,
  maxZoom: CONFIG.zoomMaximo,

  zoomControl: false,
  attributionControl: true
});

L.control.zoom({
  position: "topright"
}).addTo(map);

L.tileLayer(
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  {
    maxZoom: CONFIG.zoomMaximo,

    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">' +
      "OpenStreetMap</a> contributors"
  }
).addTo(map);

/* ==========================================
   CAPAS INDEPENDIENTES
========================================== */

const capaGeocercas = L.featureGroup().addTo(map);

export const capas = Object.freeze({
  elementos: L.layerGroup().addTo(map),
  rutas: L.layerGroup().addTo(map),
  leyendas: L.layerGroup().addTo(map)
});

/* ==========================================
   ESTADO LOCAL
========================================== */

const sectores = [];

let promesaCarga = null;
let herramientaActiva = null;

/* ==========================================
   MENSAJES
========================================== */

function mostrarEstado(mensaje) {
  ui.estado.textContent = mensaje;
  ui.estado.hidden = false;
}

function ocultarEstado() {
  ui.estado.hidden = true;
}

/* ==========================================
   PESTAÑAS DE HERRAMIENTAS
========================================== */

export function activarHerramienta(
  nombre,
  enfocar = false
) {
  const destino = ui.pestañas.find(
    pestaña => pestaña.dataset.tool === nombre
  );

  if (!destino) return;

  for (const pestaña of ui.pestañas) {
    const activa = pestaña === destino;

    pestaña.classList.toggle("is-active", activa);

    pestaña.setAttribute(
      "aria-selected",
      String(activa)
    );

    pestaña.tabIndex = activa ? 0 : -1;

    const panel = $(
      pestaña.getAttribute("aria-controls")
    );

    if (panel) {
      panel.hidden = !activa;
    }
  }

  if (enfocar) {
    destino.focus();

    destino.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "auto"
    });
  }

  const anterior = herramientaActiva;
  herramientaActiva = nombre;

  // Los futuros módulos pueden escuchar este
  // evento para activar o cancelar sus modos.
  if (anterior !== nombre) {
    document.dispatchEvent(
      new CustomEvent("herramienta:cambio", {
        detail: {
          anterior,
          actual: nombre
        }
      })
    );
  }
}

export function obtenerHerramientaActiva() {
  return herramientaActiva;
}

function iniciarPestañas() {
  ui.pestañas.forEach((pestaña, indice) => {
    pestaña.addEventListener("click", () => {
      activarHerramienta(
        pestaña.dataset.tool,
        true
      );
    });

    pestaña.addEventListener("keydown", event => {
      let siguiente = indice;

      switch (event.key) {
        case "ArrowRight":
          siguiente = (indice + 1) % ui.pestañas.length;
          break;

        case "ArrowLeft":
          siguiente =
            (indice - 1 + ui.pestañas.length) %
            ui.pestañas.length;
          break;

        case "Home":
          siguiente = 0;
          break;

        case "End":
          siguiente = ui.pestañas.length - 1;
          break;

        default:
          return;
      }

      event.preventDefault();

      activarHerramienta(
        ui.pestañas[siguiente].dataset.tool,
        true
      );
    });
  });

  activarHerramienta("elements");
}

/* ==========================================
   VALIDACIÓN DE DATOS
========================================== */

function convertirNumero(valor) {
  if (
    typeof valor !== "number" &&
    typeof valor !== "string"
  ) {
    return null;
  }

  if (
    typeof valor === "string" &&
    valor.trim() === ""
  ) {
    return null;
  }

  const numero = Number(valor);

  return Number.isFinite(numero)
    ? numero
    : null;
}

function obtenerNombre(datos, indice) {
  if (
    typeof datos.nombre === "string" &&
    datos.nombre.trim()
  ) {
    return datos.nombre.trim();
  }

  return `Sector ${indice + 1}`;
}

function obtenerColor(datos, indice) {
  if (
    typeof datos.color === "string" &&
    /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(datos.color)
  ) {
    return datos.color;
  }

  return CONFIG.colores[
    indice % CONFIG.colores.length
  ];
}

/* ==========================================
   COORDENADAS

   Colección: geofences
   Campo: geometry.path
   Formato: [{ lat, lng }, ...]
========================================== */

function obtenerPuntos(datos) {
  const path = datos.geometry?.path;

  if (!Array.isArray(path)) {
    throw new Error(
      "No se encontró una lista en geometry.path."
    );
  }

  const puntos = path.map((punto, indice) => {
    const lat = convertirNumero(punto?.lat);
    const lng = convertirNumero(punto?.lng);

    if (
      lat === null ||
      lng === null ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      throw new Error(
        `Coordenadas inválidas en el punto ${indice}.`
      );
    }

    return [lat, lng];
  });

  const distintos = new Set(
    puntos.map(([lat, lng]) => `${lat},${lng}`)
  );

  if (distintos.size < 3) {
    throw new Error(
      "El sector necesita al menos tres puntos distintos."
    );
  }

  return puntos;
}

/* ==========================================
   CREAR GEOCERCA

   No muestra nombres.
   No muestra ventanas.
   No resalta al pasar el cursor.
   No captura clics sobre el mapa.
========================================== */

function crearSector(documento, indice) {
  const datos = documento.data();

  const nombre = obtenerNombre(datos, indice);
  const color = obtenerColor(datos, indice);
  const puntos = obtenerPuntos(datos);

  const capa = L.polygon(puntos, {
    color,
    weight: 2,
    opacity: 0.9,

    fillColor: color,
    fillOpacity: 0.12,

    interactive: false,
    bubblingMouseEvents: false
  });

  return {
    id: documento.id,
    nombre,
    capa,
    seleccionado: true,
    checkbox: null
  };
}

/* ==========================================
   MOSTRAR GEOCERCAS DESDE MEMORIA
========================================== */

function actualizarMapa() {
  for (const sector of sectores) {
    const debeMostrarse =
      ui.activar.checked &&
      sector.seleccionado;

    const visible =
      capaGeocercas.hasLayer(sector.capa);

    if (debeMostrarse && !visible) {
      capaGeocercas.addLayer(sector.capa);
    }

    if (!debeMostrarse && visible) {
      capaGeocercas.removeLayer(sector.capa);
    }
  }
}

/* ==========================================
   SELECCIÓN GENERAL
========================================== */

function actualizarSeleccionGeneral() {
  const cantidad = sectores.length;

  const seleccionados = sectores.filter(
    sector => sector.seleccionado
  ).length;

  ui.seleccionarTodos.checked =
    cantidad > 0 &&
    seleccionados === cantidad;

  ui.seleccionarTodos.indeterminate =
    seleccionados > 0 &&
    seleccionados < cantidad;
}

/* ==========================================
   LISTADO DE SECTORES
========================================== */

function crearListaSectores() {
  const fragmento = document.createDocumentFragment();

  for (const sector of sectores) {
    const fila = document.createElement("li");
    const etiqueta = document.createElement("label");
    const checkbox = document.createElement("input");
    const nombre = document.createElement("span");

    checkbox.type = "checkbox";
    checkbox.checked = sector.seleccionado;

    nombre.textContent = sector.nombre;

    checkbox.addEventListener("change", () => {
      sector.seleccionado = checkbox.checked;

      actualizarSeleccionGeneral();
      actualizarMapa();
    });

    etiqueta.append(checkbox, nombre);
    fila.appendChild(etiqueta);
    fragmento.appendChild(fila);

    sector.checkbox = checkbox;
  }

  ui.lista.replaceChildren(fragmento);

  actualizarSeleccionGeneral();
}

/* ==========================================
   CENTRADO INICIAL
========================================== */

function centrarGeocercas() {
  const limites = capaGeocercas.getBounds();

  if (!limites.isValid()) return;

  map.fitBounds(limites, {
    padding: [40, 40],
    maxZoom: 17,
    animate: false
  });
}

/* ==========================================
   CARGA ÚNICA DESDE FIRESTORE

   Una consulta por apertura de página.
   Las pestañas y controles no consultan
   Firebase.
========================================== */

function cargarGeocercasUnaVez() {
  if (promesaCarga) {
    return promesaCarga;
  }

  promesaCarga = (async () => {
    mostrarEstado("Cargando geocercas…");

    const app = initializeApp(firebaseConfig);
    const db = getFirestore(app);

    const snapshot = await getDocs(
      collection(db, CONFIG.coleccion)
    );

    let omitidos = 0;

    const documentos = [...snapshot.docs].sort(
      (a, b) => a.id.localeCompare(b.id)
    );

    documentos.forEach((documento, indice) => {
      const datos = documento.data();

      if (datos.activo === false) return;

      try {
        sectores.push(
          crearSector(documento, indice)
        );
      } catch (error) {
        omitidos++;

        console.warn(
          `Sector omitido (${documento.id}):`,
          error.message
        );
      }
    });

    sectores.sort((a, b) =>
      a.nombre.localeCompare(b.nombre, "es", {
        numeric: true
      })
    );

    crearListaSectores();
    actualizarMapa();

    const disponibles = sectores.length > 0;

    ui.activar.disabled = !disponibles;
    ui.seleccionarTodos.disabled = !disponibles;

    if (disponibles) {
      centrarGeocercas();
    }

    if (!disponibles) {
      mostrarEstado(
        omitidos > 0
          ? "No se pudieron interpretar las coordenadas de los sectores."
          : "No hay sectores activos disponibles."
      );
    } else if (omitidos > 0) {
      mostrarEstado(
        `${omitidos} sector(es) omitido(s) por coordenadas inválidas.`
      );
    } else {
      ocultarEstado();
    }
  })();

  return promesaCarga;
}

/* ==========================================
   CONTROLES DE GEOCERCAS
========================================== */

ui.activar.addEventListener(
  "change",
  actualizarMapa
);

ui.seleccionarTodos.addEventListener("change", () => {
  const seleccionado = ui.seleccionarTodos.checked;

  for (const sector of sectores) {
    sector.seleccionado = seleccionado;
    sector.checkbox.checked = seleccionado;
  }

  actualizarSeleccionGeneral();
  actualizarMapa();
});

/* ==========================================
   CERRAR SELECTOR DE SECTORES
========================================== */

document.addEventListener("click", event => {
  if (
    ui.desplegable.open &&
    !ui.desplegable.contains(event.target)
  ) {
    ui.desplegable.open = false;
  }
});

ui.desplegable.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;

  ui.desplegable.open = false;
  ui.desplegable.querySelector("summary").focus();
});

/* ==========================================
   AJUSTAR MAPA AL CAMBIAR EL TAMAÑO
========================================== */

if ("ResizeObserver" in window) {
  const observador = new ResizeObserver(() => {
    map.invalidateSize({
      pan: false
    });
  });

  observador.observe($("map"));
} else {
  window.addEventListener("resize", () => {
    map.invalidateSize({
      pan: false
    });
  });
}

/* ==========================================
   ERRORES
========================================== */

function manejarError(error) {
  console.error(
    "Error al cargar geocercas:",
    error
  );

  ui.activar.disabled = true;
  ui.seleccionarTodos.disabled = true;

  const mensajes = {
    "permission-denied":
      "Firebase no permite leer las geocercas. Revisa los permisos o la sesión del usuario.",

    "unauthenticated":
      "Debes iniciar sesión para consultar las geocercas.",

    "unavailable":
      "No se pudo contactar con Firebase. Comprueba tu conexión."
  };

  mostrarEstado(
    mensajes[error.code] ??
    "No se pudieron cargar las geocercas. Revisa la consola del navegador."
  );
}

/* ==========================================
   INICIALIZACIÓN
========================================== */

iniciarPestañas();

cargarGeocercasUnaVez().catch(manejarError);