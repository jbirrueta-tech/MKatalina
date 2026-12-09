/**
 * ============================================================================
 * TAXONOMY MANAGER — MKATALINA · Fase 13 · Etapa 9A
 * ============================================================================
 *
 * La pantalla de UNA lista del catálogo (/admin/catalogo/tipos, …/colecciones,
 * …/colores o …/materiales). La página de servidor le pasa la lista inicial
 * ya leída de la base; aquí se puede:
 *
 *   - CREAR ("+ Nuevo …") y EDITAR: abre TaxonomyForm.tsx arriba de la lista.
 *   - ORDENAR con ↑ / ↓: es el orden del menú, la portada y los filtros.
 *   - ACTIVAR / DESACTIVAR (solo tipos y colecciones): desactivar esconde el
 *     elemento de la tienda junto con sus productos, SIN borrar nada, y se
 *     puede volver a activar. Es la salida para un tipo en uso, que justamente
 *     no se puede borrar.
 *   - BORRAR, con confirmación y la regla de protección del servidor:
 *       · tipo, color o material en uso → no se borra (el aviso dice cuántos
 *         productos lo usan);
 *       · colección → se borra y sus productos quedan "sin colección" (la
 *         confirmación lo dice antes).
 *
 * Cada acción llama a src/actions/admin-taxonomies.ts y, si sale bien,
 * actualiza la lista aquí mismo (sin recargar la página).
 * Solo español: es el panel interno.
 * ============================================================================
 */

"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  deleteTaxonomyItem,
  moveTaxonomyItem,
  setTaxonomyActive,
} from "@/actions/admin-taxonomies";
import {
  TAXONOMY_CONFIG,
  swatchBackground,
  type TaxonomyItem,
  type TaxonomyKind,
} from "@/lib/taxonomy-schema";
import { cn } from "@/lib/utils";
import { TaxonomyForm } from "./TaxonomyForm";

/** Qué muestra el formulario: nada, uno nuevo o uno existente. */
type Editing = { mode: "closed" } | { mode: "create" } | { mode: "edit"; item: TaxonomyItem };

export function TaxonomyManager({
  kind,
  initialItems,
}: {
  kind: TaxonomyKind;
  initialItems: TaxonomyItem[];
}) {
  const config = TAXONOMY_CONFIG[kind];
  const article = config.feminine ? "Nueva" : "Nuevo";

  const [items, setItems] = useState(initialItems);
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });
  // Qué fila está guardando algo (para desactivar sus botones).
  const [busyId, setBusyId] = useState<string | null>(null);
  // Qué fila pide confirmación para borrar.
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  /* ───────────── Acciones ───────────── */

  /** Guardado desde el formulario: agrega o reemplaza la fila. */
  const handleSaved = (saved: TaxonomyItem) => {
    setItems((rows) =>
      rows.some((r) => r.id === saved.id)
        ? rows.map((r) => (r.id === saved.id ? saved : r))
        : [...rows, saved],
    );
    setEditing({ mode: "closed" });
  };

  const handleMove = async (item: TaxonomyItem, direction: -1 | 1) => {
    setBusyId(item.id);
    const res = await moveTaxonomyItem(kind, item.id, direction);
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setItems(res.items);
  };

  /**
   * Interruptor de la tienda. Se llama al servidor primero y solo se cambia
   * la fila en pantalla si allá se guardó: así nunca se ve "Oculto" en el
   * panel mientras la tienda lo sigue mostrando.
   */
  const handleToggleActive = async (item: TaxonomyItem) => {
    const activar = !item.isActive;
    setBusyId(item.id);
    const res = await setTaxonomyActive(kind, item.id, activar);
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setItems((rows) => rows.map((r) => (r.id === res.item.id ? res.item : r)));
    // Si el formulario tiene abierto este mismo elemento, se refresca para
    // que no quede con el estado viejo.
    if (editing.mode === "edit" && editing.item.id === item.id) {
      setEditing({ mode: "edit", item: res.item });
    }
    toast.success(
      activar
        ? `"${item.nameEs}" vuelve a verse en la tienda.`
        : `"${item.nameEs}" quedó oculto en la tienda${
            item.productCount > 0 ? `, junto con sus ${item.productCount} producto(s)` : ""
          }.`,
    );
  };

  const handleDelete = async (item: TaxonomyItem) => {
    setConfirmDeleteId(null);
    setBusyId(item.id);
    const res = await deleteTaxonomyItem(kind, item.id);
    setBusyId(null);
    if (!res.ok) {
      // Mensaje largo (ej. "lo usan 3 productos"): que dure más en pantalla.
      toast.error(res.error, { duration: 8000 });
      return;
    }
    setItems((rows) => rows.filter((r) => r.id !== item.id));
    if (editing.mode === "edit" && editing.item.id === item.id) setEditing({ mode: "closed" });
    toast.success(
      res.detachedProducts > 0
        ? `"${item.nameEs}" se borró; ${res.detachedProducts} producto(s) quedaron sin colección.`
        : `"${item.nameEs}" se borró.`,
    );
  };

  /** Texto de la confirmación de borrado. */
  const deleteQuestion = (item: TaxonomyItem) => {
    if (kind === "colecciones" && item.productCount > 0) {
      return `¿Borrar? ${item.productCount} producto(s) quedarán sin colección.`;
    }
    return "¿Borrar?";
  };

  /* ───────────── Interfaz ───────────── */

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">{config.intro}</p>
        {editing.mode === "closed" && (
          <button
            type="button"
            onClick={() => setEditing({ mode: "create" })}
            className="inline-flex h-10 items-center px-4 rounded-md bg-accent text-sm font-medium text-white hover:opacity-90"
          >
            + {article} {config.singular}
          </button>
        )}
      </div>

      {editing.mode !== "closed" && (
        <TaxonomyForm
          // key: al pasar de editar uno a editar otro, el formulario se reinicia.
          key={editing.mode === "edit" ? editing.item.id : "nuevo"}
          kind={kind}
          item={editing.mode === "edit" ? editing.item : null}
          onSaved={handleSaved}
          onCancel={() => setEditing({ mode: "closed" })}
        />
      )}

      {items.length === 0 ? (
        <p className="py-8 text-sm text-muted-foreground">
          Aún no hay {config.plural.toLowerCase()}. Crea {config.feminine ? "la primera" : "el primero"} con el
          botón de arriba.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-[0.1em] text-muted-foreground">
                <th className="py-3 pr-4 font-medium w-20">Orden</th>
                <th className="py-3 pr-4 font-medium">Nombre</th>
                <th className="py-3 pr-4 font-medium">Slug</th>
                <th className="py-3 pr-4 font-medium text-right">Productos</th>
                {config.canDeactivate && (
                  <th className="py-3 pr-4 font-medium">En la tienda</th>
                )}
                <th className="py-3 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => {
                const busy = busyId === item.id;
                return (
                  <tr
                    key={item.id}
                    className={cn(
                      "border-b border-border/60 hover:bg-muted/40",
                      // Oculto en la tienda: la fila se ve apagada, pero sigue
                      // siendo editable (no es un borrado).
                      !item.isActive && "bg-muted/20 text-muted-foreground",
                    )}
                  >
                    {/* Subir / bajar */}
                    <td className="py-3 pr-4">
                      <div className="flex gap-1">
                        <OrderButton
                          label={`Subir ${item.nameEs}`}
                          disabled={busy || index === 0}
                          onClick={() => handleMove(item, -1)}
                        >
                          ↑
                        </OrderButton>
                        <OrderButton
                          label={`Bajar ${item.nameEs}`}
                          disabled={busy || index === items.length - 1}
                          onClick={() => handleMove(item, 1)}
                        >
                          ↓
                        </OrderButton>
                      </div>
                    </td>

                    {/* Foto o muestra + nombres */}
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        {config.hasImage &&
                          (item.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.image.url}
                              alt=""
                              className="h-12 w-10 rounded object-cover bg-muted shrink-0"
                            />
                          ) : (
                            <div className="h-12 w-10 rounded bg-muted shrink-0" title="Sin foto" />
                          ))}
                        {config.hasHex && (
                          <span
                            aria-hidden="true"
                            className="h-6 w-6 rounded-full ring-1 ring-foreground/15 shrink-0"
                            style={{ background: swatchBackground(item.hex) }}
                          />
                        )}
                        <div>
                          <button
                            type="button"
                            onClick={() => setEditing({ mode: "edit", item })}
                            className="font-medium text-left hover:text-accent hover:underline"
                          >
                            {item.nameEs}
                          </button>
                          <div className="text-xs text-muted-foreground">{item.nameEn}</div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 pr-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {item.slug}
                    </td>

                    <td className="py-3 pr-4 text-right tabular-nums">{item.productCount}</td>

                    {/* Estado en la tienda + interruptor */}
                    {config.canDeactivate && (
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs",
                              item.isActive
                                ? "bg-emerald-500/10 text-emerald-700"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                item.isActive ? "bg-emerald-600" : "bg-muted-foreground/60",
                              )}
                            />
                            {item.isActive ? "Visible" : "Oculto"}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleActive(item)}
                            title={
                              item.isActive
                                ? `Esconder ${item.nameEs} y sus productos de la tienda`
                                : `Volver a mostrar ${item.nameEs} en la tienda`
                            }
                            className="h-8 px-3 rounded-md border border-border text-xs hover:bg-muted disabled:opacity-50"
                          >
                            {item.isActive ? "Desactivar" : "Activar"}
                          </button>
                        </span>
                      </td>
                    )}

                    {/* Editar / Borrar (con confirmación) */}
                    <td className="py-3 text-right whitespace-nowrap">
                      {confirmDeleteId === item.id ? (
                        <span className="inline-flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">{deleteQuestion(item)}</span>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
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
                        <span className="inline-flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setEditing({ mode: "edit", item })}
                            className="h-8 px-3 rounded-md border border-border text-xs hover:bg-muted disabled:opacity-50"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(item.id)}
                            className={cn(
                              "h-8 px-3 rounded-md border text-xs disabled:opacity-50",
                              "border-destructive/40 text-destructive hover:bg-destructive/10",
                            )}
                          >
                            Borrar
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Botón cuadrado de ↑ / ↓. */
function OrderButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="h-8 w-8 rounded-md border border-border text-sm hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed"
    >
      {children}
    </button>
  );
}