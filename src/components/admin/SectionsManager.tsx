/**
 * ============================================================================
 * SECTIONS MANAGER — MKATALINA · Editar una lista de contenido
 * ============================================================================
 *
 * Un solo editor para las cuatro formas que tiene el contenido en listas:
 *
 *   documentos  (Políticas, Privacidad, Términos) → título + texto;
 *   valores     (Quiénes somos)                   → título + texto + icono;
 *   equipo      (Quiénes somos)                   → nombre + rol + biografía;
 *   preguntas   (FAQ)                             → dos niveles: categorías,
 *                                                   y preguntas dentro.
 *
 * Qué campos aparecen lo decide el bloque, no este archivo: llegan en las
 * props desde src/lib/site-sections.ts.
 *
 * EL AVISO DE ARRIBA ES LA PARTE IMPORTANTE
 * Mientras la lista no tenga filas en la base, el sitio publica la que está
 * en el código. En cuanto hay una, manda la base COMPLETA. Si alguien
 * agregara una sola sección a un aviso de privacidad vacío, el sitio
 * publicaría ese documento con una sola sección.
 *
 * Por eso, cuando la lista está vacía, lo que se ofrece primero es "Copiar
 * el texto actual": deja en la base lo que el sitio ya publica y desde ahí
 * se edita. Empezar de cero queda como segunda opción, con el aviso al lado.
 *
 * Cada fila se edita en su propio bloque y se guarda por separado, para que
 * un error de red no se lleve el documento entero.
 *
 * Solo español: es el panel interno.
 * ============================================================================
 */

"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  createSection,
  deleteSection,
  moveSection,
  seedSectionsFromCode,
  updateSection,
  type AdminSection,
} from "@/actions/admin-site-sections";
import { cn } from "@/lib/utils";

/** Una fila en blanco, para cuando se edita algo que acaba de llegar. */
const FILA_VACIA: Omit<AdminSection, "id"> = {
  titleEs: "",
  titleEn: "",
  subtitleEs: "",
  subtitleEn: "",
  bodyEs: "",
  bodyEn: "",
  icon: "",
  position: 0,
  children: [],
};

export interface SectionsManagerProps {
  block: string;
  label: string;
  where: string;
  /** "nested" dibuja el segundo nivel; los demás, una lista plana. */
  kind: "sections" | "items" | "nested";
  rowLabel: string;
  rowLabelPlural: string;
  titleLabel: string;
  /** Si el título se captura en los dos idiomas (el nombre de una persona, no). */
  titleBilingual: boolean;
  bodyLabel: string;
  /** Etiqueta del subtítulo donde se usa (el rol, en el equipo). */
  subtitleLabel?: string;
  /** Los iconos disponibles, donde la lista lleva icono. */
  iconOptions?: readonly string[];
  /** Cuántas filas tiene la versión del código, para el aviso. */
  fallbackCount: number;
  initialSections: AdminSection[];
}

export function SectionsManager({
  block,
  label,
  where,
  kind,
  rowLabel,
  rowLabelPlural,
  titleLabel,
  titleBilingual,
  bodyLabel,
  subtitleLabel,
  iconOptions,
  fallbackCount,
  initialSections,
}: SectionsManagerProps) {
  const [sections, setSections] = useState(initialSections);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyGlobal, setBusyGlobal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  /** Lo que el usuario escribió y aún no se guarda, por fila. */
  const [borradores, setBorradores] = useState<Record<string, AdminSection>>({});

  const anidado = kind === "nested";

  /** Busca una fila en los dos niveles. */
  const deLaLista = (id: string): AdminSection | undefined => {
    for (const fila of sections) {
      if (fila.id === id) return fila;
      const hija = fila.children.find((h) => h.id === id);
      if (hija) return hija;
    }
    return undefined;
  };

  const valor = (id: string): AdminSection =>
    borradores[id] ?? deLaLista(id) ?? { id, ...FILA_VACIA };

  const editar = (id: string, cambios: Partial<AdminSection>) =>
    setBorradores((prev) => ({ ...prev, [id]: { ...valor(id), ...cambios } }));

  const aplicar = (
    res: Awaited<ReturnType<typeof createSection>>,
    mensaje: string,
  ) => {
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    setSections(res.sections);
    toast.success(mensaje);
    return true;
  };

  /* ───────────── Acciones ───────────── */

  const handleSeed = async () => {
    setBusyGlobal(true);
    const res = await seedSectionsFromCode(block);
    setBusyGlobal(false);
    aplicar(res, "Texto actual copiado. Ya puedes editarlo.");
  };

  const handleCreate = async (parentId?: string) => {
    setBusyGlobal(true);
    const res = await createSection(block, parentId);
    setBusyGlobal(false);
    aplicar(res, parentId ? "Pregunta agregada." : "Agregado al final.");
  };

  const handleSave = async (id: string) => {
    const borrador = valor(id);
    setBusyId(id);
    const res = await updateSection(block, id, {
      titleEs: borrador.titleEs,
      titleEn: borrador.titleEn,
      subtitleEs: borrador.subtitleEs,
      subtitleEn: borrador.subtitleEn,
      bodyEs: borrador.bodyEs,
      bodyEn: borrador.bodyEn,
      icon: borrador.icon,
    });
    setBusyId(null);
    if (aplicar(res, "Guardado. Se ve en el sitio al recargar.")) {
      // Guardado: el borrador ya no hace falta.
      setBorradores((prev) => {
        const resto = { ...prev };
        delete resto[id];
        return resto;
      });
    }
  };

  const handleMove = async (id: string, direction: -1 | 1) => {
    setBusyId(id);
    const res = await moveSection(block, id, direction);
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setSections(res.sections);
  };

  const handleDelete = async (id: string) => {
    setConfirmDeleteId(null);
    setBusyId(id);
    const res = await deleteSection(block, id);
    setBusyId(null);
    aplicar(res, "Borrado.");
  };

  const vacia = sections.length === 0;

  /** Los campos de una fila, según el bloque y el nivel en que está. */
  const camposDe = (esHija: boolean) => ({
    // En el FAQ, una categoría es solo un encabezado: el texto va en las
    // preguntas que contiene.
    conTexto: !anidado || esHija,
    tituloLabel: esHija ? "Pregunta" : titleLabel,
    tituloBilingue: esHija ? true : titleBilingual,
    textoLabel: bodyLabel,
    // El icono y el rol son de las filas de primer nivel.
    iconOptions: esHija ? undefined : iconOptions,
    subtitleLabel: esHija ? undefined : subtitleLabel,
  });

  /* ───────────── Interfaz ───────────── */

  const editorDe = (
    fila: AdminSection,
    index: number,
    total: number,
    esHija: boolean,
  ) => (
    <FilaEditor
      key={fila.id}
      valor={valor(fila.id)}
      index={index}
      total={total}
      rowLabel={esHija ? "Pregunta" : rowLabel}
      sinGuardar={borradores[fila.id] !== undefined}
      busy={busyId === fila.id || busyGlobal}
      guardando={busyId === fila.id}
      confirmando={confirmDeleteId === fila.id}
      {...camposDe(esHija)}
      onChange={(cambios) => editar(fila.id, cambios)}
      onSave={() => handleSave(fila.id)}
      onMove={(dir) => handleMove(fila.id, dir)}
      onAskDelete={() => setConfirmDeleteId(fila.id)}
      onCancelDelete={() => setConfirmDeleteId(null)}
      onDelete={() => handleDelete(fila.id)}
    />
  );

  return (
    <div className="space-y-6 max-w-3xl">
      <header className="space-y-1">
        <h2 className="font-display text-2xl font-medium">{label}</h2>
        <p className="text-sm text-muted-foreground">{where}</p>
      </header>

      {vacia ? (
        /*
          Lista vacía: el sitio está publicando la versión del código. Lo
          primero que se ofrece es copiarla, no agregar una fila sola.
        */
        <div className="border border-accent/40 bg-accent/5 rounded-md p-5 space-y-3">
          <p className="text-sm">
            Ahora mismo el sitio publica la versión escrita en el código, con{" "}
            <strong>
              {fallbackCount} {fallbackCount === 1 ? rowLabel : rowLabelPlural}
            </strong>
            . Esta lista todavía no tiene nada en la base.
          </p>
          <p className="text-sm text-muted-foreground">
            Copia el texto actual para empezar a editarlo. En cuanto esta lista
            tenga una fila, el sitio publicará <strong>solo</strong> lo que esté
            aquí, así que conviene partir del contenido completo y no de una
            fila suelta.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleSeed}
              disabled={busyGlobal}
              className="h-10 px-4 rounded-md bg-accent text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              {busyGlobal ? "Copiando…" : "Copiar el texto actual"}
            </button>
            <button
              type="button"
              onClick={() => handleCreate()}
              disabled={busyGlobal}
              className="h-10 px-4 rounded-md border border-border text-sm hover:bg-muted disabled:opacity-50"
            >
              Empezar de cero
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          El sitio publica {sections.length} {rowLabelPlural}, en este orden.
          {!anidado && " Los párrafos se separan con una línea en blanco."}
        </p>
      )}

      <ol className="space-y-5">
        {sections.map((fila, index) => (
          <li key={fila.id}>
            {editorDe(fila, index, sections.length, false)}

            {anidado && (
              /* Las preguntas de esta categoría, un nivel adentro. */
              <div className="ml-4 sm:ml-8 mt-3 space-y-3 border-l border-border pl-4">
                {fila.children.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Esta categoría no tiene preguntas, así que no se muestra en
                    el sitio.
                  </p>
                )}
                {fila.children.map((hija, i) =>
                  editorDe(hija, i, fila.children.length, true),
                )}
                <button
                  type="button"
                  onClick={() => handleCreate(fila.id)}
                  disabled={busyGlobal}
                  className="h-9 px-3 rounded-md border border-border text-xs hover:bg-muted disabled:opacity-50"
                >
                  Agregar pregunta a esta categoría
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>

      {!vacia && (
        <button
          type="button"
          onClick={() => handleCreate()}
          disabled={busyGlobal}
          className="h-10 px-4 rounded-md border border-border text-sm hover:bg-muted disabled:opacity-50"
        >
          {busyGlobal ? "Agregando…" : `Agregar ${rowLabel} al final`}
        </button>
      )}
    </div>
  );
}

/* ─────────────────────────── Una fila ─────────────────────────── */

function FilaEditor({
  valor: v,
  index,
  total,
  rowLabel,
  tituloLabel,
  tituloBilingue,
  textoLabel,
  conTexto,
  subtitleLabel,
  iconOptions,
  sinGuardar,
  busy,
  guardando,
  confirmando,
  onChange,
  onSave,
  onMove,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: {
  valor: AdminSection;
  index: number;
  total: number;
  rowLabel: string;
  tituloLabel: string;
  tituloBilingue: boolean;
  textoLabel: string;
  conTexto: boolean;
  subtitleLabel?: string;
  iconOptions?: readonly string[];
  sinGuardar: boolean;
  busy: boolean;
  guardando: boolean;
  confirmando: boolean;
  onChange: (cambios: Partial<AdminSection>) => void;
  onSave: () => void;
  onMove: (direction: -1 | 1) => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="border border-border rounded-md p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {rowLabel.charAt(0).toUpperCase() + rowLabel.slice(1)} {index + 1} de{" "}
          {total}
          {sinGuardar && <span className="text-accent"> · sin guardar</span>}
        </span>
        <span className="inline-flex gap-1 shrink-0">
          <button
            type="button"
            aria-label="Subir"
            title="Subir"
            disabled={busy || index === 0}
            onClick={() => onMove(-1)}
            className="h-8 w-8 rounded-md border border-border text-xs hover:bg-muted disabled:opacity-30"
          >
            ↑
          </button>
          <button
            type="button"
            aria-label="Bajar"
            title="Bajar"
            disabled={busy || index === total - 1}
            onClick={() => onMove(1)}
            className="h-8 w-8 rounded-md border border-border text-xs hover:bg-muted disabled:opacity-30"
          >
            ↓
          </button>
        </span>
      </div>

      {tituloBilingue ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            id={`${v.id}-titleEs`}
            label={`${tituloLabel} · español`}
            value={v.titleEs}
            onChange={(value) => onChange({ titleEs: value })}
          />
          <Campo
            id={`${v.id}-titleEn`}
            label={`${tituloLabel} · inglés`}
            value={v.titleEn}
            onChange={(value) => onChange({ titleEn: value })}
          />
        </div>
      ) : (
        /* No se traduce: se captura una vez y se guarda igual en los dos. */
        <div className="sm:max-w-sm">
          <Campo
            id={`${v.id}-titleEs`}
            label={tituloLabel}
            value={v.titleEs}
            onChange={(value) => onChange({ titleEs: value, titleEn: value })}
          />
        </div>
      )}

      {subtitleLabel && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            id={`${v.id}-subtitleEs`}
            label={`${subtitleLabel} · español`}
            value={v.subtitleEs}
            onChange={(value) => onChange({ subtitleEs: value })}
          />
          <Campo
            id={`${v.id}-subtitleEn`}
            label={`${subtitleLabel} · inglés`}
            value={v.subtitleEn}
            onChange={(value) => onChange({ subtitleEn: value })}
          />
        </div>
      )}

      {iconOptions && iconOptions.length > 0 && (
        <div className="space-y-1.5 sm:max-w-xs">
          <label htmlFor={`${v.id}-icon`} className="block text-xs font-medium">
            Icono
          </label>
          <select
            id={`${v.id}-icon`}
            value={v.icon}
            onChange={(e) => onChange({ icon: e.target.value })}
            className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:border-ring"
          >
            {/*
              La lista es cerrada y no incluye "sin icono": el icono se
              dibuja buscándolo por nombre, y la tarjeta siempre lo muestra.
            */}
            {iconOptions.map((nombre) => (
              <option key={nombre} value={nombre}>
                {ICON_LABELS[nombre] ?? nombre}
              </option>
            ))}
          </select>
        </div>
      )}

      {conTexto && (
        <>
          <Area
            id={`${v.id}-bodyEs`}
            label={`${textoLabel} · español`}
            value={v.bodyEs}
            onChange={(value) => onChange({ bodyEs: value })}
          />
          <Area
            id={`${v.id}-bodyEn`}
            label={`${textoLabel} · inglés`}
            value={v.bodyEn}
            onChange={(value) => onChange({ bodyEn: value })}
          />
        </>
      )}

      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onSave}
          disabled={busy || !sinGuardar}
          className="h-9 px-4 rounded-md bg-accent text-white text-xs font-medium hover:opacity-90 disabled:opacity-50"
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>

        {confirmando ? (
          <span className="inline-flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {v.children.length > 0
                ? `¿Borrar la categoría y sus ${v.children.length} preguntas?`
                : "¿Borrar?"}
            </span>
            <button
              type="button"
              onClick={onDelete}
              className="h-8 px-3 rounded-md bg-destructive text-xs font-medium text-white hover:opacity-90"
            >
              Sí, borrar
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="h-8 px-3 rounded-md border border-border text-xs hover:bg-muted"
            >
              No
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={onAskDelete}
            disabled={busy}
            className="h-8 px-3 rounded-md border border-destructive/40 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50"
          >
            Borrar
          </button>
        )}
      </div>
    </div>
  );
}

/** Nombres en español de los iconos, para no mostrar el nombre del código. */
const ICON_LABELS: Record<string, string> = {
  Heart: "Corazón",
  Sparkles: "Destellos",
  MapPin: "Ubicación",
};

/* ─────────────────────────── Campos ─────────────────────────── */

function Campo({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "w-full h-10 px-3 rounded-md border border-input bg-background text-sm",
          "focus:outline-none focus:border-ring",
        )}
      />
    </div>
  );
}

function Area({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium">
        {label}
      </label>
      <textarea
        id={id}
        rows={6}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "w-full px-3 py-2 rounded-md border border-input bg-background text-sm",
          "focus:outline-none focus:border-ring",
        )}
      />
    </div>
  );
}
