"use strict";

import {
  map,
  capas,
  obtenerHerramientaActiva
} from "../interfaz/interfaz.js";

/* ==========================================
   CATÁLOGO
========================================== */

const ELEMENTOS = [
  { archivo: "gaes.png", nombre: "Personal GAES" },
  { archivo: "sereno.png", nombre: "Serenazgo" },
  { archivo: "brigadistas.png", nombre: "Brigadistas" },
  { archivo: "transito.png", nombre: "Tránsito" },
  { archivo: "persona-grd.png", nombre: "Personal GRD" },
  { archivo: "carro.png", nombre: "Vehículo municipal" },
  { archivo: "motociclista.png", nombre: "Motociclista" },
  { archivo: "ciclista.png", nombre: "Ciclista" },
  {
    archivo: "rescate-vehiculo.png",
    nombre: "Vehículo de rescate"
  },
  { archivo: "camara.png", nombre: "Cámara" },
  { archivo: "drones.png", nombre: "Dron" },
  { archivo: "grd.png", nombre: "Carpa GRD" }
].map(elemento => ({
  ...elemento,
  url: new URL(
    `../imagenes/${elemento.archivo}`,
    import.meta.url
  ).href
}));

/* ==========================================
   ESTADO

   El ancho se aplica a las siguientes imágenes.
   Las imágenes anteriores no cambian.
========================================== */

const MINIMO = 30;
const MAXIMO = 300;

let ancho = 100;
let elegido = null;
let seleccionado = null;
let colocando = false;

const registros = new Set();
const botonesCatalogo = new Map();

const cursorAnterior = {
  valor: "",
  prioridad: ""
};

const panel = document.getElementById("panelElements");

/* ==========================================
   INTERFAZ
========================================== */

panel.replaceChildren();

const titulo = document.createElement("h2");
titulo.className = "tool-panel__title";
titulo.textContent = "Insertar elemento";

const catalogo = document.createElement("details");
catalogo.className = "elementos-catalogo";

const resumen = document.createElement("summary");
resumen.textContent = "Seleccionar imagen";

const galeria = document.createElement("div");
galeria.className = "elementos-galeria";

catalogo.append(resumen, galeria);

const vistaPrevia = document.createElement("div");
vistaPrevia.className = "elementos-preview";
vistaPrevia.hidden = true;

const imagenPrevia = document.createElement("img");
imagenPrevia.alt = "";

const nombrePrevio = document.createElement("span");

vistaPrevia.append(imagenPrevia, nombrePrevio);

const campoAncho = document.createElement("div");
campoAncho.className = "elementos-campo";

const etiquetaAncho = document.createElement("label");
etiquetaAncho.htmlFor = "elementSize";

const valorAncho = document.createElement("span");

etiquetaAncho.append(
  "Ancho de las siguientes imágenes: ",
  valorAncho
);

const rango = document.createElement("input");
rango.id = "elementSize";
rango.type = "range";
rango.min = String(MINIMO);
rango.max = String(MAXIMO);
rango.step = "1";
rango.value = String(ancho);

campoAncho.append(etiquetaAncho, rango);

const acciones = document.createElement("div");
acciones.className = "elementos-acciones";

function crearBoton(texto, clase) {
  const boton = document.createElement("button");

  boton.type = "button";
  boton.className = clase;
  boton.textContent = texto;

  return boton;
}

const colocar = crearBoton(
  "Colocar en el mapa",
  "elementos-boton elementos-boton--principal"
);

const cancelar = crearBoton(
  "Finalizar colocación",
  "elementos-boton"
);

const eliminar = crearBoton(
  "Eliminar seleccionado",
  "elementos-boton elementos-boton--eliminar"
);

colocar.disabled = true;
cancelar.hidden = true;
eliminar.hidden = true;

acciones.append(colocar, cancelar, eliminar);

const estado = document.createElement("p");
estado.className = "elementos-estado";
estado.setAttribute("role", "status");
estado.setAttribute("aria-live", "polite");

estado.textContent =
  "Selecciona una imagen, ajusta el ancho y haz clic en el mapa.";

panel.append(
  titulo,
  catalogo,
  vistaPrevia,
  campoAncho,
  acciones,
  estado
);

/* ==========================================
   UTILIDADES
========================================== */

function limitarAncho(valor) {
  const numero = Number(valor);

  if (!Number.isFinite(numero)) return 100;

  return Math.max(
    MINIMO,
    Math.min(MAXIMO, numero)
  );
}

function actualizarAnchoVisible() {
  rango.value = String(ancho);
  valorAncho.textContent = `${ancho} px`;
}

function actualizarCatalogo() {
  for (const [elemento, boton] of botonesCatalogo) {
    boton.setAttribute(
      "aria-pressed",
      String(elemento === elegido)
    );
  }

  resumen.textContent = elegido
    ? elegido.nombre
    : "Seleccionar imagen";
}

function actualizarVistaPrevia() {
  vistaPrevia.hidden = !elegido;

  if (!elegido) return;

  imagenPrevia.src = elegido.url;
  nombrePrevio.textContent = elegido.nombre;
}

function mostrarInstruccion() {
  if (colocando && elegido) {
    estado.textContent =
      `${elegido.nombre} · ${ancho} px. ` +
      "Cada clic en el mapa coloca una imagen. " +
      "Pulsa Finalizar colocación o Escape para terminar.";
  } else {
    estado.textContent =
      `Las siguientes imágenes se colocarán con ${ancho} px de ancho.`;
  }
}

/* ==========================================
   TAMAÑO RESPECTO AL MAPA

   Cada imagen guarda:
   - Su ancho al colocarla.
   - El zoom en el que fue colocada.

   Al alejar el mapa, se reduce.
   Al acercar el mapa, aumenta.
========================================== */

function obtenerAnchoVisible(registro) {
  const factor = Math.pow(
    2,
    map.getZoom() - registro.zoomOriginal
  );

  return registro.anchoOriginal * factor;
}

/* ==========================================
   CREAR ICONO
========================================== */

function crearIcono(registro) {
  const anchoVisible = obtenerAnchoVisible(registro);

  const contenedor = document.createElement("div");
  contenedor.className = "elemento-mapa";

  if (seleccionado === registro) {
    contenedor.classList.add("is-selected");
  }

  contenedor.style.setProperty(
    "width",
    `${anchoVisible}px`,
    "important"
  );

  const imagen = document.createElement("img");

  imagen.src = registro.elemento.url;
  imagen.alt = registro.elemento.nombre;
  imagen.draggable = false;

  imagen.style.setProperty(
    "width",
    `${anchoVisible}px`,
    "important"
  );

  imagen.style.setProperty(
    "min-width",
    `${anchoVisible}px`,
    "important"
  );

  imagen.style.setProperty(
    "max-width",
    `${anchoVisible}px`,
    "important"
  );

  imagen.style.setProperty(
    "height",
    "auto",
    "important"
  );

  imagen.style.setProperty(
    "max-height",
    "none",
    "important"
  );

  contenedor.appendChild(imagen);

  registro.contenedor = contenedor;
  registro.imagen = imagen;

  return L.divIcon({
    className: "elemento-marker",
    html: contenedor,
    iconSize: [anchoVisible, 1],
    iconAnchor: [anchoVisible / 2, 0]
  });
}

/* ==========================================
   ACTUALIZAR ESCALA SIN RECREAR LA IMAGEN
========================================== */

function actualizarEscala(registro) {
  const anchoVisible = obtenerAnchoVisible(registro);

  registro.contenedor.style.setProperty(
    "width",
    `${anchoVisible}px`,
    "important"
  );

  for (const propiedad of [
    "width",
    "min-width",
    "max-width"
  ]) {
    registro.imagen.style.setProperty(
      propiedad,
      `${anchoVisible}px`,
      "important"
    );
  }

  const marcador = registro.marker.getElement();

  if (marcador) {
    marcador.style.width = `${anchoVisible}px`;
    marcador.style.marginLeft = `${-anchoVisible / 2}px`;
  }
}

function actualizarTodasLasEscalas() {
  for (const registro of registros) {
    actualizarEscala(registro);
  }
}

map.on("zoom", actualizarTodasLasEscalas);
map.on("zoomend", actualizarTodasLasEscalas);

/* ==========================================
   SELECCIÓN PARA MOVER O ELIMINAR

   Seleccionar una imagen colocada no cambia
   el ancho configurado para las siguientes.
========================================== */

function deseleccionarMarcador() {
  if (seleccionado) {
    seleccionado.contenedor.classList.remove(
      "is-selected"
    );
  }

  seleccionado = null;
  eliminar.hidden = true;
}

function seleccionarMarcador(registro) {
  detenerColocacion();
  deseleccionarMarcador();

  seleccionado = registro;

  registro.contenedor.classList.add(
    "is-selected"
  );

  eliminar.hidden = false;

  estado.textContent =
    "Imagen seleccionada. Puedes arrastrarla o eliminarla. " +
    "La barra de ancho solo afecta a las siguientes imágenes.";
}

/* ==========================================
   COLOCACIÓN CONTINUA
========================================== */

function iniciarColocacion() {
  if (
    !elegido ||
    colocando ||
    obtenerHerramientaActiva() !== "elements"
  ) {
    return;
  }

  if (botonesCatalogo.get(elegido)?.disabled) {
    return;
  }

  deseleccionarMarcador();

  const contenedor = map.getContainer();

  cursorAnterior.valor =
    contenedor.style.getPropertyValue("cursor");

  cursorAnterior.prioridad =
    contenedor.style.getPropertyPriority("cursor");

  colocando = true;

  contenedor.style.setProperty(
    "cursor",
    "crosshair",
    "important"
  );

  colocar.textContent = "Haz clic en el mapa";
  cancelar.hidden = false;

  mostrarInstruccion();
}

function detenerColocacion() {
  if (colocando) {
    const contenedor = map.getContainer();

    if (cursorAnterior.valor) {
      contenedor.style.setProperty(
        "cursor",
        cursorAnterior.valor,
        cursorAnterior.prioridad
      );
    } else {
      contenedor.style.removeProperty("cursor");
    }
  }

  colocando = false;

  colocar.textContent = "Colocar en el mapa";
  cancelar.hidden = true;
}

/* ==========================================
   CATÁLOGO
========================================== */

for (const elemento of ELEMENTOS) {
  const boton = document.createElement("button");

  boton.type = "button";
  boton.className = "elementos-opcion";
  boton.setAttribute("aria-pressed", "false");

  const imagen = document.createElement("img");
  imagen.alt = "";
  imagen.loading = "lazy";

  const nombre = document.createElement("span");
  nombre.textContent = elemento.nombre;

  boton.append(imagen, nombre);

  imagen.addEventListener("error", () => {
    boton.disabled = true;

    nombre.textContent =
      `${elemento.nombre}: imagen no encontrada`;

    if (elegido === elemento) {
      detenerColocacion();

      colocar.disabled = true;

      estado.textContent =
        `No se encontró ${elemento.archivo} ` +
        "en la carpeta imagenes.";
    }
  });

  imagen.src = elemento.url;

  boton.addEventListener("click", () => {
    detenerColocacion();
    deseleccionarMarcador();

    elegido = elemento;

    // Elegir otra imagen no reinicia el ancho.
    actualizarCatalogo();
    actualizarVistaPrevia();
    actualizarAnchoVisible();

    catalogo.open = false;
    colocar.disabled = false;

    iniciarColocacion();
  });

  botonesCatalogo.set(elemento, boton);
  galeria.appendChild(boton);
}

/* ==========================================
   COLOCAR IMÁGENES
========================================== */

colocar.addEventListener(
  "click",
  iniciarColocacion
);

map.on("click", event => {
  if (obtenerHerramientaActiva() !== "elements") {
    return;
  }

  if (!colocando) {
    deseleccionarMarcador();
    return;
  }

  if (!elegido) return;

  const registro = {
    elemento: elegido,

    anchoOriginal: ancho,
    zoomOriginal: map.getZoom(),

    marker: null,
    contenedor: null,
    imagen: null
  };

  registro.marker = L.marker(event.latlng, {
    draggable: true,
    autoPan: true,
    keyboard: true,

    title: elegido.nombre,
    bubblingMouseEvents: false,

    icon: crearIcono(registro)
  }).addTo(capas.elementos);

  registros.add(registro);

  registro.marker.on("click", () => {
    if (obtenerHerramientaActiva() !== "elements") {
      return;
    }

    seleccionarMarcador(registro);
  });

  // No selecciona automáticamente la imagen.
  // Mantiene activo el modo para seguir colocando.
  mostrarInstruccion();
});

/* ==========================================
   ANCHO DE LAS SIGUIENTES IMÁGENES

   No modifica ninguna imagen ya colocada.
========================================== */

function cambiarAncho() {
  ancho = limitarAncho(rango.value);

  actualizarAnchoVisible();
  mostrarInstruccion();
}

rango.addEventListener("input", cambiarAncho);
rango.addEventListener("change", cambiarAncho);

/* ==========================================
   FINALIZAR COLOCACIÓN
========================================== */

cancelar.addEventListener("click", () => {
  detenerColocacion();

  estado.textContent =
    "Colocación finalizada. El ancho elegido se conserva.";
});

/* ==========================================
   ELIMINAR
========================================== */

eliminar.addEventListener("click", () => {
  if (!seleccionado) return;

  const registro = seleccionado;

  deseleccionarMarcador();

  capas.elementos.removeLayer(registro.marker);
  registros.delete(registro);

  estado.textContent = "Imagen eliminada.";
});

/* ==========================================
   CAMBIO DE HERRAMIENTA
========================================== */

document.addEventListener("herramienta:cambio", event => {
  if (event.detail.actual === "elements") return;

  detenerColocacion();
  deseleccionarMarcador();

  estado.textContent =
    "Selecciona una imagen o pulsa Colocar en el mapa.";
});

/* ==========================================
   TECLA ESCAPE
========================================== */

document.addEventListener("keydown", event => {
  if (
    event.key !== "Escape" ||
    obtenerHerramientaActiva() !== "elements"
  ) {
    return;
  }

  detenerColocacion();
  deseleccionarMarcador();

  estado.textContent =
    "Colocación finalizada. El ancho elegido se conserva.";
});

/* ==========================================
   DATOS PARA LA FUTURA EXPORTACIÓN
========================================== */

export function obtenerElementos() {
  return [...registros].map(registro => {
    const posicion = registro.marker.getLatLng();

    return {
      archivo: registro.elemento.archivo,
      nombre: registro.elemento.nombre,
      url: registro.elemento.url,

      anchoOriginal: registro.anchoOriginal,
      zoomOriginal: registro.zoomOriginal,

      anchoVisible: obtenerAnchoVisible(registro),

      lat: posicion.lat,
      lng: posicion.lng
    };
  });
}

/* ==========================================
   INICIALIZACIÓN
========================================== */

actualizarAnchoVisible();