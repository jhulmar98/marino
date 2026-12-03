"use strict";

import {
  map,
  capas,
  obtenerHerramientaActiva
} from "../interfaz/interfaz.js";

/* ==========================================
   CONFIGURACIÓN
========================================== */

const ESTILO = {
  color: "#e2192b",
  ancho: 6,
  borde: 10,

  separacionFlechas: 85,
  largoFlecha: 11,
  anchoFlecha: 8,
  grosorFlecha: 3
};

/* ==========================================
   ESTADO
========================================== */

const panel = document.getElementById("panelRoute");

let puntos = [];
let modo = "idle";

// Cada etiqueta se desplaza alrededor de su punto; el texto siempre queda horizontal.
const rotulos = {
  inicio: { angulo: 0, desplazamiento: null, marcador: null },
  final: { angulo: 180, desplazamiento: null, marcador: null }
};

const cursorAnterior = {
  valor: "",
  prioridad: ""
};

/* ==========================================
   CAPAS DEL RECORRIDO
========================================== */

const borde = L.polyline([], {
  color: "#ffffff",
  weight: ESTILO.borde,
  opacity: 1,

  lineCap: "round",
  lineJoin: "round",

  interactive: false
}).addTo(capas.rutas);

const linea = L.polyline([], {
  color: ESTILO.color,
  weight: ESTILO.ancho,
  opacity: 1,

  lineCap: "round",
  lineJoin: "round",

  interactive: false
}).addTo(capas.rutas);

const flechas = L.layerGroup().addTo(capas.rutas);
const extremos = L.layerGroup().addTo(capas.rutas);
const etiquetas = L.layerGroup().addTo(capas.rutas);
const vertices = L.layerGroup().addTo(capas.rutas);

/* ==========================================
   INTERFAZ
========================================== */

panel.replaceChildren();

const titulo = document.createElement("h2");
titulo.className = "tool-panel__title";
titulo.textContent = "Dibujar recorrido";

function crearCampo(id, etiqueta, valor) {
  const contenedor = document.createElement("div");
  contenedor.className = "ruta-campo";

  const label = document.createElement("label");
  label.htmlFor = id;
  label.textContent = etiqueta;

  const input = document.createElement("input");
  input.id = id;
  input.type = "text";
  input.value = valor;
  input.maxLength = 80;

  contenedor.append(label, input);

  return {
    contenedor,
    input
  };
}

const inicio = crearCampo(
  "routeStartLabel",
  "Nombre del inicio",
  "INICIO"
);

const destino = crearCampo(
  "routeEndLabel",
  "Nombre del destino",
  "DESTINO"
);

/* Controles independientes para las etiquetas. */
const ajustesEtiquetas = document.createElement("details");
ajustesEtiquetas.className = "elementos-catalogo";

const resumenEtiquetas = document.createElement("summary");
resumenEtiquetas.textContent = "Posición de las etiquetas";

const contenidoEtiquetas = document.createElement("div");
contenidoEtiquetas.className = "tool-panel";

function crearControlGiro(tipo, texto) {
  const campo = document.createElement("div");
  campo.className = "elementos-campo";

  const etiqueta = document.createElement("label");
  etiqueta.htmlFor = `routeAngle-${tipo}`;

  const valor = document.createElement("span");
  valor.textContent = `${rotulos[tipo].angulo}°`;
  etiqueta.append(`${texto}: `, valor);

  const rango = document.createElement("input");
  rango.id = `routeAngle-${tipo}`;
  rango.type = "range";
  rango.min = "0";
  rango.max = "360";
  rango.step = "1";
  rango.value = String(rotulos[tipo].angulo);

  rango.addEventListener("input", () => {
    rotulos[tipo].angulo = Number(rango.value);
    rotulos[tipo].desplazamiento = null;
    valor.textContent = `${rango.value}°`;
    dibujarExtremos();
  });

  campo.append(etiqueta, rango);
  contenidoEtiquetas.appendChild(campo);
  return { rango, valor };
}

const giroInicio = crearControlGiro("inicio", "Posición de INICIO");
const giroDestino = crearControlGiro("final", "Posición de DESTINO");

const restablecerEtiquetas = document.createElement("button");
restablecerEtiquetas.type = "button";
restablecerEtiquetas.className = "ruta-boton";
restablecerEtiquetas.textContent = "Restablecer etiquetas";

restablecerEtiquetas.addEventListener("click", () => {
  reiniciarEtiquetas();
  dibujarExtremos();
  estado.textContent = "Etiquetas restablecidas.";
});

const ayudaEtiquetas = document.createElement("p");
ayudaEtiquetas.className = "ruta-estado";
ayudaEtiquetas.textContent =
  "Arrastra las etiquetas para colocarlas donde quieras, sin mover los puntos. " +
  "Las barras cambian su posición alrededor del punto: 0° derecha, " +
  "90° abajo, 180° izquierda y 270° arriba. El texto permanece horizontal.";

contenidoEtiquetas.append(restablecerEtiquetas, ayudaEtiquetas);
ajustesEtiquetas.append(resumenEtiquetas, contenidoEtiquetas);

const acciones = document.createElement("div");
acciones.className = "ruta-acciones";

function crearBoton(texto, variante = "") {
  const boton = document.createElement("button");

  boton.type = "button";
  boton.className = `ruta-boton ${variante}`.trim();
  boton.textContent = texto;

  acciones.appendChild(boton);

  return boton;
}

const dibujar = crearBoton(
  "Dibujar ruta",
  "ruta-boton--principal"
);

const finalizar = crearBoton("Finalizar");
const editar = crearBoton("Editar puntos");
const deshacer = crearBoton("Deshacer punto");
const centrar = crearBoton("Centrar recorrido");

const borrar = crearBoton(
  "Borrar recorrido",
  "ruta-boton--eliminar"
);

const resumen = document.createElement("p");
resumen.className = "ruta-resumen";

const estado = document.createElement("p");
estado.className = "ruta-estado";
estado.setAttribute("role", "status");
estado.setAttribute("aria-live", "polite");

estado.textContent =
  "Pulsa Dibujar ruta y marca el inicio sobre el mapa.";

panel.append(
  titulo,
  inicio.contenedor,
  destino.contenedor,
  ajustesEtiquetas,
  acciones,
  resumen,
  estado
);

/* ==========================================
   DISTANCIA
========================================== */

function obtenerDistancia() {
  let distancia = 0;

  for (let i = 1; i < puntos.length; i++) {
    distancia += map.distance(
      puntos[i - 1],
      puntos[i]
    );
  }

  return distancia;
}

function formatearDistancia(metros) {
  return metros < 1000
    ? `${Math.round(metros)} m`
    : `${(metros / 1000).toFixed(2)} km`;
}

function actualizarResumen() {
  resumen.textContent =
    `${puntos.length} punto(s) · ` +
    `${formatearDistancia(obtenerDistancia())} aprox.`;
}

/* ==========================================
   MODOS Y CURSOR
========================================== */

function cambiarModo(nuevoModo) {
  const contenedor = map.getContainer();

  if (modo === "draw" && nuevoModo !== "draw") {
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

  if (nuevoModo === "draw" && modo !== "draw") {
    cursorAnterior.valor =
      contenedor.style.getPropertyValue("cursor");

    cursorAnterior.prioridad =
      contenedor.style.getPropertyPriority("cursor");

    contenedor.style.setProperty(
      "cursor",
      "crosshair",
      "important"
    );
  }

  modo = nuevoModo;

  dibujar.disabled = modo === "draw";

  dibujar.textContent = puntos.length
    ? "Continuar ruta"
    : "Dibujar ruta";

  finalizar.disabled = modo === "idle";

  editar.disabled =
    puntos.length === 0 ||
    modo === "edit";

  deshacer.disabled = puntos.length === 0;
  centrar.disabled = puntos.length === 0;
  borrar.disabled = puntos.length === 0;
  giroInicio.rango.disabled = puntos.length === 0;
  giroDestino.rango.disabled = puntos.length < 2;
  restablecerEtiquetas.disabled = puntos.length === 0;
}

/* ==========================================
   LÍNEA ROJA CON BORDE BLANCO
========================================== */

function actualizarLineas() {
  borde.setLatLngs(puntos);
  linea.setLatLngs(puntos);

  borde.bringToFront();
  linea.bringToFront();
}

/* ==========================================
   FLECHAS BLANCAS

   Son trazos sobre la línea roja.
   Apuntan del inicio hacia el destino.
========================================== */

function dibujarFlechas() {
  flechas.clearLayers();

  if (puntos.length < 2) return;

  for (let i = 1; i < puntos.length; i++) {
    const origen = map.latLngToLayerPoint(
      puntos[i - 1]
    );

    const destinoPunto = map.latLngToLayerPoint(
      puntos[i]
    );

    const dx = destinoPunto.x - origen.x;
    const dy = destinoPunto.y - origen.y;

    const longitud = Math.hypot(dx, dy);

    if (longitud < 35) continue;

    // Vector de dirección.
    const ux = dx / longitud;
    const uy = dy / longitud;

    // Vector perpendicular.
    const px = -uy;
    const py = ux;

    const cantidad = Math.max(
      1,
      Math.floor(
        longitud / ESTILO.separacionFlechas
      )
    );

    const mitadAncho = ESTILO.anchoFlecha / 2;
    const mitadLargo = ESTILO.largoFlecha / 2;

    for (let j = 1; j <= cantidad; j++) {
      const proporcion = j / (cantidad + 1);

      const centroX =
        origen.x + dx * proporcion;

      const centroY =
        origen.y + dy * proporcion;

      const punta = L.point(
        centroX + ux * mitadLargo,
        centroY + uy * mitadLargo
      );

      const alaIzquierda = L.point(
        centroX - ux * mitadLargo + px * mitadAncho,
        centroY - uy * mitadLargo + py * mitadAncho
      );

      const alaDerecha = L.point(
        centroX - ux * mitadLargo - px * mitadAncho,
        centroY - uy * mitadLargo - py * mitadAncho
      );

      L.polyline(
        [
          map.layerPointToLatLng(alaIzquierda),
          map.layerPointToLatLng(punta),
          map.layerPointToLatLng(alaDerecha)
        ],
        {
          color: "#ffffff",
          weight: ESTILO.grosorFlecha,
          opacity: 1,

          lineCap: "round",
          lineJoin: "round",

          interactive: false,
          smoothFactor: 0
        }
      ).addTo(flechas);
    }
  }

  flechas.eachLayer(flecha => {
    flecha.bringToFront();
  });
}

map.on("zoomend", dibujarFlechas);
map.on("moveend", dibujarFlechas);

/* ==========================================
   INICIO Y DESTINO
========================================== */

function crearIconoExtremo(tipo) {
  const circulo = document.createElement("div");

  circulo.className =
    `ruta-extremo ruta-extremo--${tipo}`;

  return L.divIcon({
    className: "ruta-extremo-icono",
    html: circulo,

    iconSize: [22, 22],
    iconAnchor: [11, 11]
  });
}

/* Etiquetas horizontales en SVG, compatibles con la exportación. */
function crearSVG(nombre, atributos = {}) {
  const nodo = document.createElementNS("http://www.w3.org/2000/svg", nombre);
  for (const [clave, valor] of Object.entries(atributos)) {
    nodo.setAttribute(clave, String(valor));
  }
  return nodo;
}

const medidor = document.createElement("canvas").getContext("2d");

function crearIconoRotulo(texto) {
  if (medidor) medidor.font = "800 12px Arial";
  const anchoTexto = medidor ? medidor.measureText(texto).width : texto.length * 8;
  const ancho = Math.max(72, Math.ceil(anchoTexto + 24));
  const alto = 34;
  const anchoLienzo = ancho + 6;
  const altoLienzo = alto + 6;

  const svg = crearSVG("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    width: anchoLienzo,
    height: altoLienzo,
    viewBox: `${-anchoLienzo / 2} ${-altoLienzo / 2} ${anchoLienzo} ${altoLienzo}`,
    "aria-hidden": "true"
  });
  svg.style.display = "block";
  svg.style.overflow = "visible";
  svg.style.cursor = obtenerHerramientaActiva() === "route" ? "grab" : "default";
  svg.style.userSelect = "none";

  // El texto nunca gira sobre sí mismo.
  const grupo = crearSVG("g", { transform: "rotate(0)" });
  const fondo = crearSVG("rect", {
    x: -ancho / 2, y: -alto / 2,
    width: ancho, height: alto, rx: 8,
    fill: "#ffffff", stroke: "#650078", "stroke-width": 2
  });
  const letra = crearSVG("text", {
    x: 0, y: 0,
    "text-anchor": "middle",
    "dominant-baseline": "central",
    "font-family": "Arial, Helvetica, sans-serif",
    "font-size": 12, "font-weight": 800,
    fill: "#17233f"
  });
  letra.textContent = texto;
  grupo.append(fondo, letra);
  svg.appendChild(grupo);

  return {
    ancho: anchoLienzo,
    alto: altoLienzo,
    icono: L.divIcon({
      className: "ruta-rotulo-icono",
      html: svg,
      iconSize: [anchoLienzo, altoLienzo],
      iconAnchor: [anchoLienzo / 2, altoLienzo / 2]
    })
  };
}

function referenciaRotulo(tipo) {
  if (!puntos.length) return null;
  return tipo === "inicio" ? puntos[0] : puntos[puntos.length - 1];
}

function posicionRotulo(tipo) {
  const referencia = referenciaRotulo(tipo);
  if (!referencia) return null;
  const centro = map.latLngToLayerPoint(referencia);
  const desplazamiento = rotulos[tipo].desplazamiento;
  return map.layerPointToLatLng(L.point(
    centro.x + desplazamiento.x,
    centro.y + desplazamiento.y
  ));
}

function agregarExtremo(punto, tipo, texto) {
  // El círculo sigue marcando el punto real de la ruta.
  L.marker(punto, {
    interactive: false,
    keyboard: false,
    zIndexOffset: 1000,
    icon: crearIconoExtremo(tipo)
  }).addTo(extremos);

  const configuracion = rotulos[tipo];
  const dibujo = crearIconoRotulo(texto);
  if (!configuracion.desplazamiento) {
    const radianes = configuracion.angulo * Math.PI / 180;
    const dx = Math.cos(radianes);
    const dy = Math.sin(radianes);
    const separacion = 24;
    // Mantiene la caja fuera del círculo en cualquier dirección.
    const distancia = Math.min(
      Math.abs(dx) > 1e-8 ? (dibujo.ancho / 2 + separacion) / Math.abs(dx) : Infinity,
      Math.abs(dy) > 1e-8 ? (dibujo.alto / 2 + separacion) / Math.abs(dy) : Infinity
    );
    configuracion.desplazamiento = {
      x: dx * distancia,
      y: dy * distancia
    };
  }

  const editable = obtenerHerramientaActiva() === "route";
  const marcador = L.marker(posicionRotulo(tipo), {
    icon: dibujo.icono,
    draggable: editable,
    interactive: editable,
    keyboard: editable,
    autoPan: true,
    title: `Mover etiqueta ${texto}`,
    bubblingMouseEvents: false,
    zIndexOffset: 2500
  }).addTo(etiquetas);

  configuracion.marcador = marcador;

  marcador.on("dragend", () => {
    const referencia = map.latLngToLayerPoint(referenciaRotulo(tipo));
    const actual = map.latLngToLayerPoint(marcador.getLatLng());
    configuracion.desplazamiento = {
      x: actual.x - referencia.x,
      y: actual.y - referencia.y
    };
    configuracion.angulo = (
      Math.atan2(configuracion.desplazamiento.y, configuracion.desplazamiento.x) *
      180 / Math.PI + 360
    ) % 360;
    const control = tipo === "inicio" ? giroInicio : giroDestino;
    control.rango.value = String(Math.round(configuracion.angulo));
    control.valor.textContent = `${Math.round(configuracion.angulo)}°`;
    estado.textContent = "Posición de la etiqueta actualizada. El punto de la ruta no se ha movido.";
  });
}

function dibujarExtremos() {
  extremos.clearLayers();
  etiquetas.clearLayers();
  rotulos.inicio.marcador = null;
  rotulos.final.marcador = null;
  if (!puntos.length) return;

  agregarExtremo(puntos[0], "inicio", inicio.input.value.trim() || "INICIO");
  if (puntos.length > 1) {
    agregarExtremo(
      puntos[puntos.length - 1], "final",
      destino.input.value.trim() || "DESTINO"
    );
  }
}

function reiniciarEtiquetas() {
  for (const tipo of ["inicio", "final"]) {
    rotulos[tipo].angulo = tipo === "inicio" ? 0 : 180;
    rotulos[tipo].desplazamiento = null;
  }
  giroInicio.rango.value = "0";
  giroInicio.valor.textContent = "0°";
  giroDestino.rango.value = "180";
  giroDestino.valor.textContent = "180°";
}

// Conserva la separación de los textos al cambiar de zoom.
map.on("zoomend", () => {
  for (const tipo of ["inicio", "final"]) {
    const configuracion = rotulos[tipo];
    if (configuracion.marcador && configuracion.desplazamiento) {
      configuracion.marcador.setLatLng(posicionRotulo(tipo));
    }
  }
});

/* ==========================================
   PUNTOS EDITABLES
========================================== */

function dibujarVertices() {
  vertices.clearLayers();

  if (modo !== "edit") return;

  puntos.forEach((punto, indice) => {
    const circulo = document.createElement("div");
    circulo.className = "ruta-vertice";

    const marcador = L.marker(punto, {
      draggable: true,
      autoPan: true,

      title: `Mover punto ${indice + 1}`,

      bubblingMouseEvents: false,
      zIndexOffset: 2000,

      icon: L.divIcon({
        className: "ruta-vertice-icono",
        html: circulo,

        iconSize: [16, 16],
        iconAnchor: [8, 8]
      })
    }).addTo(vertices);

    function actualizarPunto() {
      puntos[indice] = marcador.getLatLng();

      actualizarLineas();
      dibujarExtremos();
      dibujarFlechas();
      actualizarResumen();
    }

    marcador.on("drag", actualizarPunto);

    marcador.on("dragend", () => {
      actualizarPunto();

      estado.textContent =
        `Punto ${indice + 1} actualizado.`;
    });
  });
}

/* ==========================================
   ACTUALIZAR RECORRIDO
========================================== */

function renderizarRuta() {
  actualizarLineas();

  dibujarExtremos();
  dibujarVertices();
  dibujarFlechas();

  actualizarResumen();
  cambiarModo(modo);
}

/* ==========================================
   DIBUJAR
========================================== */

dibujar.addEventListener("click", () => {
  if (obtenerHerramientaActiva() !== "route") {
    return;
  }

  cambiarModo("draw");
  renderizarRuta();

  estado.textContent = puntos.length
    ? "Haz clic en el mapa para continuar el recorrido."
    : "Haz clic en el mapa para marcar el inicio.";
});

map.on("click", event => {
  if (
    modo !== "draw" ||
    obtenerHerramientaActiva() !== "route"
  ) {
    return;
  }

  if (event.originalEvent?.detail > 1) return;

  const nuevoPunto = L.latLng(
    event.latlng.lat,
    event.latlng.lng
  );

  const ultimo = puntos[puntos.length - 1];

  // Evita segmentos de longitud cero.
  if (ultimo && ultimo.equals(nuevoPunto)) {
    return;
  }

  puntos.push(nuevoPunto);

  renderizarRuta();

  estado.textContent = puntos.length === 1
    ? "Inicio colocado. Marca los siguientes puntos."
    : "Punto agregado. Pulsa Finalizar al llegar al destino.";
});

/* ==========================================
   FINALIZAR
========================================== */

function terminarRuta() {
  cambiarModo("idle");
  renderizarRuta();

  estado.textContent = puntos.length >= 2
    ? "Recorrido finalizado. Las flechas indican el sentido hacia el destino."
    : puntos.length === 1
      ? "Inicio colocado. Agrega otro punto para completar el recorrido."
      : "No hay puntos dibujados.";
}

finalizar.addEventListener(
  "click",
  terminarRuta
);

/* ==========================================
   EDITAR
========================================== */

editar.addEventListener("click", () => {
  cambiarModo("edit");
  renderizarRuta();

  estado.textContent =
    "Arrastra los puntos para modificar el recorrido. " +
    "Pulsa Finalizar al terminar.";
});

/* ==========================================
   DESHACER
========================================== */

deshacer.addEventListener("click", () => {
  if (!puntos.length) return;

  puntos.pop();

  if (!puntos.length && modo === "edit") {
    cambiarModo("idle");
  }

  renderizarRuta();

  estado.textContent = puntos.length
    ? "Último punto eliminado."
    : "No quedan puntos en el recorrido.";
});

/* ==========================================
   CENTRAR
========================================== */

centrar.addEventListener("click", () => {
  if (!puntos.length) return;

  if (puntos.length === 1) {
    map.panTo(puntos[0]);
    return;
  }

  map.fitBounds(
    L.latLngBounds(puntos),
    {
      padding: [50, 50],
      maxZoom: 17
    }
  );
});

/* ==========================================
   BORRAR
========================================== */

borrar.addEventListener("click", () => {
  if (!puntos.length) return;

  if (!window.confirm("¿Borrar todo el recorrido?")) {
    return;
  }

  puntos = [];
  reiniciarEtiquetas();

  cambiarModo("idle");
  renderizarRuta();

  estado.textContent =
    "Recorrido eliminado. Puedes dibujar uno nuevo.";
});

/* ==========================================
   ACTUALIZAR TEXTOS
========================================== */

inicio.input.addEventListener(
  "input",
  dibujarExtremos
);

destino.input.addEventListener(
  "input",
  dibujarExtremos
);

/* ==========================================
   CAMBIO DE HERRAMIENTA
========================================== */

document.addEventListener("herramienta:cambio", event => {
  if (event.detail.actual !== "route") cambiarModo("idle");
  renderizarRuta();
});

/* ==========================================
   TECLA ESCAPE
========================================== */

document.addEventListener("keydown", event => {
  if (
    event.key === "Escape" &&
    obtenerHerramientaActiva() === "route" &&
    modo !== "idle"
  ) {
    terminarRuta();
  }
});

/* ==========================================
   DATOS PARA FUTURA EXPORTACIÓN
========================================== */

export function obtenerRuta() {
  return {
    inicio: inicio.input.value.trim() || "INICIO",
    final: destino.input.value.trim() || "DESTINO",

    distanciaMetros: obtenerDistancia(),

    etiquetas: Object.fromEntries(
      Object.entries(rotulos).map(([tipo, configuracion]) => {
        const posicion = configuracion.marcador?.getLatLng();
        return [tipo, {
          anguloPosicion: configuracion.angulo,
          anguloTexto: 0,
          desplazamiento: configuracion.desplazamiento
            ? { ...configuracion.desplazamiento } : null,
          posicion: posicion ? { lat: posicion.lat, lng: posicion.lng } : null
        }];
      })
    ),

    estilo: {
      color: ESTILO.color,
      ancho: ESTILO.ancho,
      borde: ESTILO.borde,

      colorFlechas: "#ffffff",
      separacionFlechas: ESTILO.separacionFlechas,
      largoFlecha: ESTILO.largoFlecha,
      anchoFlecha: ESTILO.anchoFlecha,
      grosorFlecha: ESTILO.grosorFlecha
    },

    puntos: puntos.map(punto => ({
      lat: punto.lat,
      lng: punto.lng
    }))
  };
}

/* ==========================================
   INICIALIZACIÓN
========================================== */

renderizarRuta();