"use strict";

import {
  map,
  capas
} from "../interfaz/interfaz.js";

/* ==========================================
   ESTADO
========================================== */

const recursos = [];

let siguienteId = 1;
let editandoId = null;
let tarjeta = null;
let zoomReferencia = null;

const formato = new Intl.NumberFormat("es-PE");

const panel = document.getElementById("panelLegend");

/* ==========================================
   UTILIDADES DE INTERFAZ
========================================== */

function crearCampo(texto, id, tipo, valor = "") {
  const campo = document.createElement("div");
  campo.className = "leyenda-campo";

  const etiqueta = document.createElement("label");
  etiqueta.htmlFor = id;
  etiqueta.textContent = texto;

  const input = document.createElement("input");
  input.id = id;
  input.type = tipo;
  input.value = valor;

  campo.append(etiqueta, input);

  return {
    campo,
    input,
    etiqueta
  };
}

function crearBoton(texto, principal = false) {
  const boton = document.createElement("button");

  boton.type = "button";

  boton.className = principal
    ? "leyenda-boton leyenda-boton--principal"
    : "leyenda-boton";

  boton.textContent = texto;

  return boton;
}

/* ==========================================
   CONTROLES DE LA HERRAMIENTA
========================================== */

panel.replaceChildren();

const titulo = document.createElement("h2");
titulo.className = "tool-panel__title";
titulo.textContent = "Tarjeta de recursos";

const campoTitulo = crearCampo(
  "Título de la tarjeta",
  "legendTitleInput",
  "text",
  "RECURSOS"
);

campoTitulo.input.maxLength = 80;

const formulario = document.createElement("form");

const nombre = crearCampo(
  "Nombre del recurso",
  "legendNameInput",
  "text"
);

nombre.input.placeholder = "Ej. Personal GAES";
nombre.input.maxLength = 100;
nombre.input.required = true;

const cantidad = crearCampo(
  "Cantidad",
  "legendQuantityInput",
  "number",
  "1"
);

cantidad.input.min = "1";
cantidad.input.max = "999999";
cantidad.input.step = "1";
cantidad.input.required = true;

const campos = document.createElement("div");
campos.className = "leyenda-fila-campos";

campos.append(
  nombre.campo,
  cantidad.campo
);

const agregar = crearBoton(
  "Agregar recurso",
  true
);

agregar.type = "submit";

const cancelar = crearBoton("Cancelar edición");
cancelar.hidden = true;

const acciones = document.createElement("div");
acciones.className = "leyenda-acciones";

acciones.append(
  agregar,
  cancelar
);

formulario.append(
  campos,
  acciones
);

const lista = document.createElement("ul");
lista.className = "leyenda-lista";
lista.setAttribute("aria-label", "Recursos agregados");

const tamaño = crearCampo(
  "Tamaño de la tarjeta: 300 px",
  "legendWidthInput",
  "range",
  "300"
);

tamaño.input.min = "100";
tamaño.input.max = "500";
tamaño.input.step = "10";

const visibilidad = document.createElement("label");
visibilidad.className = "leyenda-visibilidad";

const mostrar = document.createElement("input");
mostrar.type = "checkbox";
mostrar.checked = true;

const textoMostrar = document.createElement("span");
textoMostrar.textContent = "Mostrar tarjeta en el mapa";

visibilidad.append(
  mostrar,
  textoMostrar
);

const recuperar = crearBoton(
  "Traer tarjeta a la vista"
);

recuperar.disabled = true;

const estado = document.createElement("p");
estado.className = "leyenda-estado";
estado.setAttribute("role", "status");
estado.setAttribute("aria-live", "polite");

estado.textContent =
  "Agrega un recurso para mostrar la tarjeta. " +
  "Después podrás arrastrarla sobre el mapa.";

panel.append(
  titulo,
  campoTitulo.campo,
  formulario,
  lista,
  tamaño.campo,
  visibilidad,
  recuperar,
  estado
);

/* ==========================================
   TOTAL AUTOMÁTICO
========================================== */

function totalRecursos() {
  return recursos.reduce(
    (total, recurso) => total + recurso.cantidad,
    0
  );
}

/* ==========================================
   ESCALA RESPECTO AL MAPA

   Conserva la proporción con las calles:
   - Alejar el mapa reduce la tarjeta.
   - Acercar el mapa aumenta la tarjeta.

   El tamaño base solo cambia al mover la barra.
========================================== */

function obtenerEscalaLeyenda() {
  if (zoomReferencia === null) {
    return 1;
  }

  return Math.pow(
    2,
    map.getZoom() - zoomReferencia
  );
}

function aplicarEscala(caja) {
  caja.style.transformOrigin = "top left";

  caja.style.transform =
    `scale(${obtenerEscalaLeyenda()})`;
}

function actualizarEscalaLeyenda() {
  if (!tarjeta) return;

  const caja = tarjeta
    .getElement()
    ?.querySelector(".recursos-flotante");

  if (!caja) return;

  aplicarEscala(caja);
}

map.on("zoom", actualizarEscalaLeyenda);
map.on("zoomend", actualizarEscalaLeyenda);

/* ==========================================
   CONTENIDO DE LA TARJETA FLOTANTE
========================================== */

function crearTarjeta() {
  const caja = document.createElement("div");
  caja.className = "recursos-flotante";

  const ancho = Number(tamaño.input.value);

  caja.style.width = `${ancho}px`;

  // Evita que el ancho de la pantalla limite
  // la escala calculada respecto al mapa.
  caja.style.setProperty(
    "max-width",
    "none",
    "important"
  );

  caja.style.setProperty(
    "--letra-leyenda",
    `${Math.round(12 * ancho / 300)}px`
  );

  aplicarEscala(caja);

  /* Encabezado */

  const encabezado = document.createElement("div");

  encabezado.className =
    "recursos-flotante__encabezado";

  const texto = document.createElement("strong");

  texto.textContent =
    campoTitulo.input.value.trim() || "RECURSOS";

  const mover = document.createElement("span");
  mover.textContent = "⠿";
  mover.setAttribute("aria-hidden", "true");

  encabezado.append(
    texto,
    mover
  );

  /* Recursos */

  const contenido = document.createElement("div");

  contenido.className =
    "recursos-flotante__contenido";

  for (const recurso of recursos) {
    const fila = document.createElement("div");
    fila.className = "recursos-flotante__fila";

    const etiqueta = document.createElement("span");
    etiqueta.textContent = recurso.nombre;

    const numero = document.createElement("strong");

    numero.textContent = formato.format(
      recurso.cantidad
    );

    fila.append(
      etiqueta,
      numero
    );

    contenido.appendChild(fila);
  }

  /* Total */

  const pie = document.createElement("div");
  pie.className = "recursos-flotante__total";

  const textoTotal = document.createElement("span");
  textoTotal.textContent = "TOTAL DE RECURSOS";

  const numeroTotal = document.createElement("strong");

  numeroTotal.textContent = formato.format(
    totalRecursos()
  );

  pie.append(
    textoTotal,
    numeroTotal
  );

  caja.append(
    encabezado,
    contenido,
    pie
  );

  // Un clic en la tarjeta no debe colocar
  // imágenes ni agregar puntos al recorrido.
  L.DomEvent.on(
    caja,
    "click dblclick contextmenu",
    L.DomEvent.stopPropagation
  );

  L.DomEvent.disableScrollPropagation(contenido);

  return caja;
}

/* ==========================================
   UBICACIÓN VISIBLE

   Considera el tamaño actual de la tarjeta.
========================================== */

function posicionVisible() {
  const dimensiones = map.getSize();

  const anchoVisible =
    Number(tamaño.input.value) *
    obtenerEscalaLeyenda();

  const x = Math.max(
    15,
    dimensiones.x - anchoVisible - 25
  );

  const y = Math.max(
    25,
    Math.min(90, dimensiones.y * 0.15)
  );

  return map.containerPointToLatLng(
    L.point(x, y)
  );
}

/* ==========================================
   MOSTRAR O ACTUALIZAR TARJETA
========================================== */

function actualizarTarjeta() {
  const visible =
    mostrar.checked &&
    recursos.length > 0;

  recuperar.disabled = !visible;

  if (!visible) {
    if (tarjeta) {
      capas.leyendas.removeLayer(tarjeta);
    }

    return;
  }

  // La primera vez, el tamaño elegido corresponde
  // al zoom en el que aparece la tarjeta.
  if (!tarjeta) {
    zoomReferencia = map.getZoom();
  }

  const icono = L.divIcon({
    className: "recursos-flotante-marker",
    html: crearTarjeta(),

    iconSize: [Number(tamaño.input.value), 1],
    iconAnchor: [0, 0]
  });

  if (!tarjeta) {
    tarjeta = L.marker(
      posicionVisible(),
      {
        icon: icono,

        draggable: true,
        autoPan: true,
        keyboard: true,

        title: "Arrastra para mover la tarjeta",

        bubblingMouseEvents: false,
        zIndexOffset: 3000
      }
    );

    tarjeta.on("dragend", () => {
      estado.textContent =
        "Ubicación de la tarjeta actualizada.";
    });
  } else {
    // Editar contenido no reinicia la ubicación
    // ni el zoom de referencia.
    tarjeta.setIcon(icono);
  }

  if (!capas.leyendas.hasLayer(tarjeta)) {
    capas.leyendas.addLayer(tarjeta);
  }

  actualizarEscalaLeyenda();
}

/* ==========================================
   LISTADO PARA EDITAR RECURSOS
========================================== */

function actualizarLista() {
  const fragmento = document.createDocumentFragment();

  for (const recurso of recursos) {
    const fila = document.createElement("li");
    fila.className = "leyenda-recurso";

    const texto = document.createElement("span");
    texto.className = "leyenda-recurso__nombre";

    texto.textContent =
      `${formato.format(recurso.cantidad)} · ` +
      recurso.nombre;

    const editar = crearBoton("Editar");

    editar.setAttribute(
      "aria-label",
      `Editar ${recurso.nombre}`
    );

    editar.addEventListener("click", () => {
      editandoId = recurso.id;

      nombre.input.value = recurso.nombre;
      cantidad.input.value = String(recurso.cantidad);

      agregar.textContent = "Guardar cambios";
      cancelar.hidden = false;

      estado.textContent =
        `Editando: ${recurso.nombre}.`;

      nombre.input.focus();
    });

    const eliminar = crearBoton("×");

    eliminar.classList.add(
      "leyenda-boton--eliminar"
    );

    eliminar.setAttribute(
      "aria-label",
      `Eliminar ${recurso.nombre}`
    );

    eliminar.addEventListener("click", () => {
      const indice = recursos.findIndex(
        item => item.id === recurso.id
      );

      if (indice === -1) return;

      recursos.splice(indice, 1);

      if (editandoId === recurso.id) {
        limpiarFormulario();
      }

      actualizarLista();
      actualizarTarjeta();

      estado.textContent = "Recurso eliminado.";
    });

    fila.append(
      texto,
      editar,
      eliminar
    );

    fragmento.appendChild(fila);
  }

  lista.replaceChildren(fragmento);
}

/* ==========================================
   LIMPIAR FORMULARIO
========================================== */

function limpiarFormulario() {
  editandoId = null;

  nombre.input.value = "";
  cantidad.input.value = "1";

  agregar.textContent = "Agregar recurso";
  cancelar.hidden = true;
}

/* ==========================================
   AGREGAR O GUARDAR RECURSO
========================================== */

formulario.addEventListener("submit", event => {
  event.preventDefault();

  const texto = nombre.input.value.trim();
  const numero = Number(cantidad.input.value);

  if (!texto) {
    estado.textContent =
      "Escribe el nombre del recurso.";

    nombre.input.focus();
    return;
  }

  if (
    !Number.isSafeInteger(numero) ||
    numero < 1 ||
    numero > 999999
  ) {
    estado.textContent =
      "Escribe una cantidad entera entre 1 y 999999.";

    cantidad.input.focus();
    return;
  }

  if (editandoId !== null) {
    const recurso = recursos.find(
      item => item.id === editandoId
    );

    if (recurso) {
      recurso.nombre = texto;
      recurso.cantidad = numero;
    }
  } else {
    recursos.push({
      id: siguienteId++,
      nombre: texto,
      cantidad: numero
    });
  }

  limpiarFormulario();
  actualizarLista();
  actualizarTarjeta();

  estado.textContent =
    "Tarjeta actualizada. Puedes arrastrarla sobre el mapa.";

  nombre.input.focus();
});

/* ==========================================
   CANCELAR EDICIÓN
========================================== */

cancelar.addEventListener("click", () => {
  limpiarFormulario();

  estado.textContent = "Edición cancelada.";
});

/* ==========================================
   CAMBIAR TÍTULO
========================================== */

campoTitulo.input.addEventListener(
  "input",
  actualizarTarjeta
);

/* ==========================================
   CAMBIAR TAMAÑO

   El tamaño elegido se aplica en el zoom actual.
   A partir de ahí mantiene su proporción.
========================================== */

tamaño.input.addEventListener("input", () => {
  zoomReferencia = map.getZoom();

  tamaño.etiqueta.textContent =
    `Tamaño de la tarjeta: ${tamaño.input.value} px`;

  actualizarTarjeta();
});

/* ==========================================
   MOSTRAR U OCULTAR
========================================== */

mostrar.addEventListener(
  "change",
  actualizarTarjeta
);

/* ==========================================
   TRAER TARJETA A LA VISTA

   Solo cambia la posición.
   No altera el tamaño ni la escala.
========================================== */

recuperar.addEventListener("click", () => {
  if (!tarjeta) return;

  tarjeta.setLatLng(
    posicionVisible()
  );

  estado.textContent =
    "Tarjeta ubicada dentro de la vista actual.";
});

/* ==========================================
   DATOS PARA FUTURA EXPORTACIÓN
========================================== */

export function obtenerLeyenda() {
  const posicion = tarjeta
    ? tarjeta.getLatLng()
    : null;

  const anchoOriginal = Number(
    tamaño.input.value
  );

  return {
    titulo:
      campoTitulo.input.value.trim() || "RECURSOS",

    visible:
      mostrar.checked &&
      recursos.length > 0,

    ancho: anchoOriginal,
    anchoOriginal,

    zoomReferencia,

    anchoVisible:
      anchoOriginal *
      obtenerEscalaLeyenda(),

    recursos: recursos.map(recurso => ({
      nombre: recurso.nombre,
      cantidad: recurso.cantidad
    })),

    total: totalRecursos(),

    posicion: posicion
      ? {
          lat: posicion.lat,
          lng: posicion.lng
        }
      : null
  };
}

/* ==========================================
   INICIALIZACIÓN
========================================== */

actualizarLista();