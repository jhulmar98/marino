"use strict";

import { map } from "../interfaz/interfaz.js";
import {
  leerExcel,
  crearTarjetaCapa,
  numero,
  normalizar
} from "./datos-excel.js";

const NIVELES = ["Inicial", "Primaria", "Secundaria", "Nido"];
const ARCHIVO = new URL("../datos/colegios.xlsx", import.meta.url);
const IMAGEN = new URL("../datos/colegio.png", import.meta.url);

function texto(valor) {
  return valor === null || valor === undefined ? "" : String(valor).trim();
}

function lineas(valor) {
  if (typeof valor === "number") return [valor];
  return texto(valor).split(/\r?\n/).map(parte => parte.trim()).filter(Boolean);
}

/* Función pura: conserva colegios y sedes como conceptos independientes. */
export function normalizarColegios(filas) {
  const colegios = [];
  const ubicaciones = [];
  let omitidas = 0;

  filas.forEach((fila, indice) => {
    const nombre = texto(fila.nombrecolegio);
    const nivelesTexto = texto(fila.niveleseducativos);
    const nivelNormalizado = normalizar(nivelesTexto);
    const niveles = NIVELES.filter(nivel =>
      nivelNormalizado.includes(normalizar(nivel))
    );
    const latitudes = lineas(fila.latitud);
    const longitudes = lineas(fila.longitud);
    const direcciones = lineas(fila.direccion);
    const id = `colegio-${indice + 2}`;
    const sedes = [];
    const cantidad = Math.max(latitudes.length, longitudes.length, 1);

    for (let sede = 0; sede < cantidad; sede++) {
      const lat = numero(latitudes[sede]);
      const lng = numero(longitudes[sede]);

      if (
        !nombre ||
        !Number.isFinite(lat) || !Number.isFinite(lng) ||
        Math.abs(lat) > 90 || Math.abs(lng) > 180 ||
        latitudes[sede] === undefined || longitudes[sede] === undefined
      ) {
        omitidas++;
        continue;
      }

      const ubicacion = {
        id: `${id}-sede-${sede + 1}`,
        colegioId: id,
        nombre,
        direccion: texto(direcciones[sede] ?? fila.direccion),
        nivelesTexto,
        niveles: [...niveles],
        sede: sede + 1,
        lat,
        lng
      };
      sedes.push(ubicacion);
      ubicaciones.push(ubicacion);
    }

    if (sedes.length) {
      colegios.push({ id, nombre, nivelesTexto, niveles, ubicaciones: sedes });
    }
  });

  return { colegios, ubicaciones, omitidas };
}

function iniciarColegios() {
  const ui = crearTarjetaCapa({
    id: "colegios",
    titulo: "Ubicación de colegios",
    resumen: "Filtrar por nivel educativo",
    orden: 20
  });

  if (!map.getPane("colegiosPane")) {
    const pane = map.createPane("colegiosPane");
    pane.style.zIndex = "590";
  }

  const capa = L.layerGroup();
  const icono = L.icon({
    iconUrl: IMAGEN.href,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28]
  });

  const filtros = new Map();
  let promesa = null;
  let datos = null;
  let marcadores = [];
  let cargando = false;
  let errorCarga = "";

  const ayuda = document.createElement("p");
  ayuda.className = "datos-ayuda";
  ayuda.textContent =
    "Selecciona los niveles que quieres mostrar. Se incluye un colegio si ofrece alguno de los niveles marcados.";

  const todosLabel = document.createElement("label");
  todosLabel.className = "datos-check datos-check--todos";
  const todos = document.createElement("input");
  todos.type = "checkbox";
  todos.checked = true;
  const todosTexto = document.createElement("span");
  todosTexto.textContent = "Seleccionar todos";
  todosLabel.append(todos, todosTexto);

  const grupo = document.createElement("div");
  grupo.className = "datos-niveles";
  grupo.setAttribute("role", "group");
  grupo.setAttribute("aria-label", "Niveles educativos");

  for (const nivel of NIVELES) {
    const label = document.createElement("label");
    label.className = "datos-check";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = true;
    const nombre = document.createElement("span");
    nombre.textContent = nivel;
    const contador = document.createElement("small");
    contador.className = "datos-contador";
    label.append(checkbox, nombre, contador);
    filtros.set(nivel, { checkbox, contador });
    grupo.appendChild(label);
    checkbox.addEventListener("change", actualizar);
  }

  ui.contenido.append(ayuda, todosLabel, grupo);

  function actualizarSeleccionGeneral() {
    const seleccionados = [...filtros.values()].filter(item => item.checkbox.checked).length;
    todos.checked = seleccionados === filtros.size;
    todos.indeterminate = seleccionados > 0 && seleccionados < filtros.size;
  }

  function crearPopup(ubicacion) {
    const popup = document.createElement("div");
    popup.className = "datos-popup";
    const titulo = document.createElement("strong");
    titulo.textContent = ubicacion.nombre;
    const direccion = document.createElement("p");
    direccion.textContent = ubicacion.direccion;
    const niveles = document.createElement("p");
    niveles.textContent = ubicacion.nivelesTexto;
    popup.append(titulo, direccion, niveles);
    return popup;
  }

  function actualizar() {
    actualizarSeleccionGeneral();

    if (cargando) {
      ui.estado.textContent = "Cargando colegios…";
      return;
    }

    if (errorCarga) {
      ui.estado.textContent = errorCarga;
      return;
    }

    if (!datos) {
      ui.estado.textContent = "Activa la capa o despliega los filtros para cargar los colegios.";
      return;
    }

    const elegidos = new Set(
      [...filtros].filter(([, item]) => item.checkbox.checked).map(([nivel]) => nivel)
    );
    const visibles = marcadores.filter(item =>
      item.ubicacion.niveles.some(nivel => elegidos.has(nivel))
    );

    capa.clearLayers();
    if (ui.activar.checked) {
      for (const item of visibles) capa.addLayer(item.marcador);
      if (!map.hasLayer(capa)) capa.addTo(map);
    } else if (map.hasLayer(capa)) {
      map.removeLayer(capa);
    }

    const colegiosVisibles = new Set(visibles.map(item => item.ubicacion.colegioId)).size;
    const sufijo = datos.omitidas
      ? ` · ${datos.omitidas} ubicación(es) sin coordenadas válidas`
      : "";

    ui.estado.textContent = ui.activar.checked
      ? `${colegiosVisibles} colegio(s) · ${visibles.length} ubicación(es) visibles${sufijo}`
      : `${datos.colegios.length} colegio(s) cargados · capa desactivada${sufijo}`;
  }

  async function cargar() {
    if (datos) return datos;
    if (promesa) return promesa;

    cargando = true;
    errorCarga = "";
    actualizar();

    promesa = leerExcel(ARCHIVO).then(filas => {
      const resultado = normalizarColegios(filas);
      const nuevosMarcadores = resultado.ubicaciones.map(ubicacion => ({
        ubicacion,
        marcador: L.marker([ubicacion.lat, ubicacion.lng], {
          pane: "colegiosPane",
          icon: icono,
          title: ubicacion.nombre,
          bubblingMouseEvents: false,
          keyboard: true
        }).bindPopup(crearPopup(ubicacion))
      }));

      datos = resultado;
      marcadores = nuevosMarcadores;

      for (const [nivel, filtro] of filtros) {
        filtro.contador.textContent = String(
          datos.colegios.filter(colegio => colegio.niveles.includes(nivel)).length
        );
      }

      return datos;
    }).catch(error => {
      promesa = null;
      errorCarga = error.message || "No se pudieron cargar los colegios.";
      console.error("Error al cargar colegios:", error);
      throw error;
    }).finally(() => {
      cargando = false;
      actualizar();
    });

    return promesa;
  }

  function solicitarCarga() {
    cargar().catch(() => {});
  }

  todos.addEventListener("change", () => {
    for (const filtro of filtros.values()) filtro.checkbox.checked = todos.checked;
    actualizar();
  });

  ui.activar.addEventListener("change", () => {
    if (ui.activar.checked) solicitarCarga();
    actualizar();
  });

  ui.detalles.addEventListener("toggle", () => {
    if (ui.detalles.open) solicitarCarga();
  });

  actualizar();
  if (ui.activar.checked || ui.detalles.open) solicitarCarga();
}

if (typeof document !== "undefined") iniciarColegios();
