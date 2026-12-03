"use strict";

import { map } from "../interfaz/interfaz.js";
import {
  leerExcel, crearTarjetaCapa, cargarScript,
  numero, horarioExcel, mesExcel, nombreMes
} from "./datos-excel.js";

const CAMPOS = [
  ["horario", "Horario"], ["mes", "Mes"],
  ["tipo", "Tipo"], ["subtipo", "Subtipo"],
  ["objeto", "Objeto"], ["sector", "Sector"],
  ["subsector", "Subsector"]
];
const HORARIOS = ["Madrugada", "Mañana", "Tarde", "Noche"];
const texto = valor => String(valor ?? "").trim() || "Sin dato";

export function normalizarIncidentes(filas) {
  const registros = [];
  let omitidos = 0;
  filas.forEach((fila, indice) => {
    const lat = numero(fila.latitud);
    const lng = numero(fila.longitud);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) ||
        Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      omitidos++;
      return;
    }
    const cantidad = fila.cantidad === null || fila.cantidad === undefined || fila.cantidad === ""
      ? 1 : numero(fila.cantidad);
    if (!Number.isFinite(cantidad) || cantidad < 0) { omitidos++; return; }
    registros.push({
      id: indice + 2, lat, lng, cantidad,
      horario: horarioExcel(fila.hora),
      mes: mesExcel(fila.fecha),
      tipo: texto(fila.tipo),
      subtipo: texto(fila.subtipo),
      objeto: texto(fila.objeto),
      sector: texto(fila.sectorvecinal),
      subsector: texto(fila.subsectorvecinal)
    });
  });
  return { registros, omitidos };
}

export function filtrarIncidentes(registros, filtros) {
  return registros.filter(registro => CAMPOS.every(([campo]) =>
    !filtros[campo] || registro[campo] === filtros[campo]
  ));
}

function iniciarMapaCalor() {
  const ui = crearTarjetaCapa({
    id: "calor", titulo: "Activar mapa de calor",
    resumen: "Filtros de incidencias", orden: 10
  });
  const filtros = new Map();
  let datos = null;
  let carga = null;
  let capa = null;
  let cargando = false;

  const ayuda = document.createElement("p");
  ayuda.className = "datos-ayuda";
  ayuda.textContent = "Combina los filtros para mostrar la concentración de incidencias. Cada registro conserva su cantidad original.";

  const rejilla = document.createElement("div");
  rejilla.className = "datos-filtros";
  for (const [clave, etiqueta] of CAMPOS) {
    const campo = document.createElement("div");
    campo.className = "datos-campo";
    const label = document.createElement("label");
    label.htmlFor = `calor-${clave}`;
    label.textContent = etiqueta;
    const select = document.createElement("select");
    select.id = `calor-${clave}`;
    select.disabled = true;
    const todos = document.createElement("option");
    todos.value = "";
    todos.textContent = "Todos";
    select.appendChild(todos);
    filtros.set(clave, select);
    campo.append(label, select);
    rejilla.appendChild(campo);

    select.addEventListener("change", () => {
      if (clave === "tipo") {
        filtros.get("subtipo").value = "";
        filtros.get("objeto").value = "";
      }
      if (clave === "subtipo") filtros.get("objeto").value = "";
      if (clave === "sector") filtros.get("subsector").value = "";
      actualizarOpciones();
      actualizar();
    });
  }

  const limpiar = document.createElement("button");
  limpiar.type = "button";
  limpiar.className = "datos-boton";
  limpiar.textContent = "Restablecer filtros";
  limpiar.disabled = true;
  limpiar.addEventListener("click", () => {
    for (const select of filtros.values()) select.value = "";
    actualizarOpciones();
    actualizar();
  });

  const escala = document.createElement("div");
  escala.className = "datos-escala";
  const tituloEscala = document.createElement("span");
  tituloEscala.textContent = "Concentración de incidencias";
  const banda = document.createElement("div");
  banda.className = "datos-escala__banda";
  banda.setAttribute("aria-hidden", "true");
  const etiquetas = document.createElement("div");
  etiquetas.className = "datos-escala__etiquetas";
  const menor = document.createElement("span");
  menor.textContent = "Menor";
  const mayor = document.createElement("span");
  mayor.textContent = "Mayor";
  etiquetas.append(menor, mayor);
  escala.append(tituloEscala, banda, etiquetas);

  const horarios = document.createElement("p");
  horarios.className = "datos-ayuda datos-horarios";
  horarios.textContent = "Madrugada 00:00–05:59 · Mañana 06:00–11:59 · Tarde 12:00–17:59 · Noche 18:00–23:59.";
  ui.contenido.append(ayuda, rejilla, limpiar, escala, horarios);

  function seleccion() {
    return Object.fromEntries([...filtros].map(([clave, select]) => [clave, select.value]));
  }

  function actualizarOpciones() {
    if (!datos) return;
    const seleccionados = seleccion();
    for (const [clave] of CAMPOS) {
      let base = datos.registros;
      if (clave === "subtipo" || clave === "objeto") {
        if (seleccionados.tipo) base = base.filter(item => item.tipo === seleccionados.tipo);
      }
      if (clave === "objeto" && seleccionados.subtipo) {
        base = base.filter(item => item.subtipo === seleccionados.subtipo);
      }
      if (clave === "subsector" && seleccionados.sector) {
        base = base.filter(item => item.sector === seleccionados.sector);
      }
      let opciones = [...new Set(base.map(item => item[clave]))]
        .sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
      if (clave === "horario") {
        opciones = [...HORARIOS, ...(opciones.includes("Sin dato") ? ["Sin dato"] : [])];
      }
      const select = filtros.get(clave);
      const anterior = select.value;
      const fragmento = document.createDocumentFragment();
      const todos = document.createElement("option");
      todos.value = "";
      todos.textContent = "Todos";
      fragmento.appendChild(todos);
      for (const valor of opciones) {
        const opcion = document.createElement("option");
        opcion.value = valor;
        opcion.textContent = clave === "mes" ? nombreMes(valor) : valor;
        fragmento.appendChild(opcion);
      }
      select.replaceChildren(fragmento);
      select.value = opciones.includes(anterior) ? anterior : "";
      select.disabled = false;
    }
    limpiar.disabled = false;
  }

  function actualizar() {
    if (!ui.activar.checked && capa && map.hasLayer(capa)) map.removeLayer(capa);
    if (cargando) { ui.estado.textContent = "Cargando incidencias…"; return; }
    if (!datos) return;

    const visibles = filtrarIncidentes(datos.registros, seleccion());
    const cantidad = visibles.reduce((total, fila) => total + fila.cantidad, 0);
    const puntos = visibles.filter(fila => fila.cantidad > 0)
      .map(fila => [fila.lat, fila.lng, fila.cantidad]);

    capa.setLatLngs(puntos);
    if (ui.activar.checked && puntos.length) {
      if (!map.hasLayer(capa)) capa.addTo(map);
    } else if (map.hasLayer(capa)) map.removeLayer(capa);

    const aviso = datos.omitidos ? ` · ${datos.omitidos} fila(s) inválida(s) omitidas` : "";
    ui.estado.textContent = ui.activar.checked
      ? `${visibles.length} de ${datos.registros.length} registros · ${cantidad} incidencia(s)${aviso}`
      : `${datos.registros.length} registros cargados · capa desactivada${aviso}`;
    if (ui.activar.checked && !visibles.length) {
      ui.estado.textContent = "No hay incidencias que coincidan con los filtros.";
    }
  }

  function preparar() {
    if (datos) return Promise.resolve(datos);
    if (carga) return carga;
    cargando = true;
    actualizar();

    carga = Promise.all([
      leerExcel(new URL("../datos/incidentes.xlsx", import.meta.url)),
      typeof L.heatLayer === "function" ? Promise.resolve()
        : cargarScript(new URL("./vendor/leaflet-heat.js", import.meta.url))
    ]).then(([filas]) => {
      if (typeof L.heatLayer !== "function") throw new Error("No se pudo iniciar el mapa de calor.");
      const resultado = normalizarIncidentes(filas);
      if (!map.getPane("incidenciasCalorPane")) {
        const pane = map.createPane("incidenciasCalorPane");
        pane.style.zIndex = "350";
        pane.style.pointerEvents = "none";
      }
      capa = L.heatLayer([], {
        pane: "incidenciasCalorPane", radius: 28, blur: 20,
        minOpacity: 0.15, maxZoom: 17, max: 2,
        gradient: { 0.2: "#2563eb", 0.4: "#06b6d4", 0.6: "#facc15", 0.8: "#f97316", 1: "#dc2626" }
      });
      datos = resultado;
      actualizarOpciones();
      return datos;
    }).catch(error => {
      carga = null;
      ui.estado.textContent = error.message || "No se pudieron cargar las incidencias.";
      console.error("Error en mapa de calor:", error);
      throw error;
    }).finally(() => {
      cargando = false;
      if (datos) actualizar();
    });
    return carga;
  }

  ui.activar.addEventListener("change", () => {
    if (ui.activar.checked) preparar().catch(() => {});
    actualizar();
  });
  ui.detalles.addEventListener("toggle", () => {
    if (ui.detalles.open) preparar().catch(() => {});
  });
}

if (typeof document !== "undefined") iniciarMapaCalor();
