/**
 * ============================================================================
 * SECTIONS MANAGER — MKATALINA · Editar una lista de contenido
 * ============================================================================
 *
 * El editor de las secciones de un documento (Políticas, Privacidad,
 * Términos): agregar, editar, reordenar y quitar.
 *
 * EL AVISO DE ARRIBA ES LA PARTE IMPORTANTE
 * Mientras la lista no tenga secciones en la base, el sitio publica la que
 * está en el código. En cuanto hay una, manda la base COMPLETA. Si alguien
 * agregara una sola sección a un aviso de privacidad vacío, el sitio
 * publicaría ese documento con una sola sección.
 *
 * Por eso, cuando la lista está vacía, lo que se ofrece primero es "Copiar
 * el texto actual": deja en la base lo que el sitio ya publica y desde ahí
 * se edita. Agregar una sección desde cero queda como segunda opción, con el
 * aviso al lado.
 *
 * Cada sección se edita en su propio bloque y se guarda por separado, para
 * que un error de red no se lleve el documento entero.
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

export function SectionsManager({
  block,
  label,
  where,
  fallbackCount,
  initialSections,
}: {
  block: string;
  label: string;
  where: string;
  /** Cuántas secciones tiene la versión del código, para el aviso. */
  fallbackCount: number;
  initialSections: AdminSection[];
}) {
  const [sections, setSections] = useState(initialSections);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyGlobal, setBusyGlobal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  /** Lo que el usuario escribió y aún no se guarda, por sección. */
  const [borradores, setBorradores] = useState<Record<string, AdminSection>>({});

  const deLaLista = (id: string) => sections.find((s) => s.id === id);
  const valor = (id: string): AdminSection =>
    borradores[id] ?? deLaLista(id) ?? {
      id,
      titleEs: "",
      titleEn: "",
      bodyEs: "",
      bodyEn: "",
      position: 0,
    };

  const editar = (id: string, cambios: Partial<AdminSection>) =>
    setBorradores((prev) => ({ ...prev, [id]: { ...valor(id), ...cambios } }));

  const aplicar = (res: Awaited<ReturnType<typeof createSection>>, mensaje: string) => {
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

  const handleCreate = async () => {
    setBusyGlobal(true);
    const res = await createSection(block);
    setBusyGlobal(false);
    aplicar(res, "Sección agregada al final.");
  };

  const handleSave = async (id: string) => {
    const borrador = valor(id);
    setBusyId(id);
    const res = await updateSection(block, id, {
      titleEs: borrador.titleEs,
      titleEn: borrador.titleEn,
      bodyEs: borrador.bodyEs,
      bodyEn: borrador.bodyEn,
    });
    setBusyId(null);
    if (aplicar(res, "Sección guardada. Se ve en el sitio al recargar.")) {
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
    aplicar(res, "Sección borrada.");
  };

  const vacia = sections.length === 0;

  /* ───────────── Interfaz ───────────── */

  return (
    <div className="space-y-6 max-w-3xl">
      <header className="space-y-1">
        <h2 className="font-display text-2xl font-medium">{label}</h2>
        <p className="text-sm text-muted-foreground">{where}</p>
      </header>

      {vacia ? (
        /*
          Lista vacía: el sitio está publicando la versión del código. Lo
          primero que se ofrece es copiarla, no agregar una sección sola.
        */
        <div className="border border-accent/40 bg-accent/5 rounded-md p-5 space-y-3">
          <p className="text-sm">
            Ahora mismo el sitio publica la versión escrita en el código, con{" "}
            <strong>
              {fallbackCount} {fallbackCount === 1 ? "sección" : "secciones"}
            </strong>
            . Esta lista todavía no tiene nada en la base.
          </p>
          <p className="text-sm text-muted-foreground">
            Copia el texto actual para empezar a editarlo. En cuanto esta lista
            tenga una sección, el sitio publicará <strong>solo</strong> lo que
            esté aquí, así que conviene partir del texto completo y no de una
            sección suelta.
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
              onClick={handleCreate}
              disabled={busyGlobal}
              className="h-10 px-4 rounded-md border border-border text-sm hover:bg-muted disabled:opacity-50"
            >
              Empezar de cero
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          El sitio publica estas {sections.length} secciones, en este orden. Los
          párrafos se separan con una línea en blanco.
        </p>
      )}

      {/* Las secciones */}
      <ol className="space-y-5">
        {sections.map((section, index) => {
          const v = valor(section.id);
          const sinGuardar = borradores[section.id] !== undefined;
          const busy = busyId === section.id || busyGlobal;

          return (
            <li
              key={section.id}
              className="border border-border rounded-md p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  Sección {index + 1} de {sections.length}
                  {sinGuardar && (
                    <span className="text-accent"> · sin guardar</span>
                  )}
                </span>
                <span className="inline-flex gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Subir"
                    title="Subir"
                    disabled={busy || index === 0}
                    onClick={() => handleMove(section.id, -1)}
                    className="h-8 w-8 rounded-md border border-border text-xs hover:bg-muted disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label="Bajar"
                    title="Bajar"
                    disabled={busy || index === sections.length - 1}
                    onClick={() => handleMove(section.id, 1)}
                    className="h-8 w-8 rounded-md border border-border text-xs hover:bg-muted disabled:opacity-30"
                  >
                    ↓
                  </button>
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Campo
                  id={`${section.id}-titleEs`}
                  label="Título · español"
                  value={v.titleEs}
                  onChange={(value) => editar(section.id, { titleEs: value })}
                />
                <Campo
                  id={`${section.id}-titleEn`}
                  label="Título · inglés"
                  value={v.titleEn}
                  onChange={(value) => editar(section.id, { titleEn: value })}
                />
              </div>

              <Area
                id={`${section.id}-bodyEs`}
                label="Texto · español"
                value={v.bodyEs}
                onChange={(value) => editar(section.id, { bodyEs: value })}
              />
              <Area
                id={`${section.id}-bodyEn`}
                label="Texto · inglés"
                value={v.bodyEn}
                onChange={(value) => editar(section.id, { bodyEn: value })}
              />

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleSave(section.id)}
                  disabled={busy || !sinGuardar}
                  className="h-9 px-4 rounded-md bg-accent text-white text-xs font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {busyId === section.id ? "Guardando…" : "Guardar esta sección"}
                </button>

                {confirmDeleteId === section.id ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      ¿Borrar la sección?
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(section.id)}
                      className="h-8 px-3 rounded-md bg-destructive text-xs font-medium text-white hover:opacity-90"
                    >
                      Sí, borrar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-8 px-3 rounded-md border border-border text-xs hover:bg-muted"
                    >
                      No
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(section.id)}
                    disabled={busy}
                    className="h-8 px-3 rounded-md border border-destructive/40 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50"
                  >
                    Borrar
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {!vacia && (
        <button
          type="button"
          onClick={handleCreate}
          disabled={busyGlobal}
          className="h-10 px-4 rounded-md border border-border text-sm hover:bg-muted disabled:opacity-50"
        >
          {busyGlobal ? "Agregando…" : "Agregar sección al final"}
        </button>
      )}
    </div>
  );
}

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
