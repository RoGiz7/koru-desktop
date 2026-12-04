// El formulario de un pedido: UNO para Fabricación y para Plan de producción (fase 4a, 04-12).
//
// ⚠️ Una sola implementación a propósito: las dos pantallas guardan el MISMO pedido en la MISMA
//   tabla (`order_save`) hasta la 4f, y dos formularios copiados acaban guardando cosas distintas
//   (uno redondea la cantidad, el otro no; uno lee «5,2b» y el otro no). Lo que es de una sola
//   pantalla entra por las ranuras: `extra` (Plan de producción pone ahí su bloque «Jobs y pedidos»,
//   que en Fabricación vive en En marcha) y `onBorrar` (Fabricación borra desde aquí, en dos pasos;
//   Plan de producción, con su papelera de siempre).
//
// El formulario NO se cierra solo: lo cierra quien lo abrió, cuando el guardado ha ido bien. Si
// falla, se queda abierto y con lo escrito.
import { useMemo, useState, type ReactNode } from "react";
import { tr } from "./i18n";
import { typeIcon } from "./format";
import { parseIskShorthand, iskCorto } from "./isk";
import { AnclarPiloto } from "./notas";
import type { ProductionOrder } from "./pedidosPlan";

export function FormPedido({
  inicial,
  productos,
  onCancel,
  onSave,
  extra,
  onBorrar,
  ocupado = false,
}: {
  inicial: ProductionOrder;
  /** La lista de `productosPedibles` (src/fabPedidos.ts): la misma en las dos pantallas. */
  productos: { tid: number; n: string }[];
  onCancel: () => void;
  onSave: (o: ProductionOrder) => void;
  /** Lo que una pantalla añade debajo de la nota (Plan de producción: «Jobs y pedidos»). */
  extra?: ReactNode;
  /** Con esto, el formulario de EDITAR lleva «Borrar pedido» con su confirmación en la página. */
  onBorrar?: () => void;
  /** Guardando o borrando: los botones esperan, para no mandar dos veces lo mismo. */
  ocupado?: boolean;
}) {
  const [o, setO] = useState<ProductionOrder>(inicial);
  const [q, setQ] = useState(inicial.product_name);
  const [precio, setPrecio] = useState(iskCorto(inicial.price));
  const [anclar, setAnclar] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const sugerencias = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2 || (o.product_type_id && o.product_name === q)) return [];
    const empieza = productos.filter((p) => p.n.toLowerCase().startsWith(t));
    const contiene = productos.filter((p) => !p.n.toLowerCase().startsWith(t) && p.n.toLowerCase().includes(t));
    return [...empieza, ...contiene].slice(0, 12);
  }, [q, productos, o.product_type_id, o.product_name]);

  const precioNum = parseIskShorthand(precio);
  const precioMal = precio.trim() !== "" && precioNum == null;
  const valido = o.product_type_id > 0 && o.qty > 0 && !precioMal;

  return (
    <div className="ped-form">
      <h4>{o.id == null ? tr("Nuevo pedido") : tr("Editar pedido")}</h4>
      <div className="ped-form-fila">
        <label>
          {tr("Producto")}
          <input
            type="search"
            value={q}
            placeholder={tr("Escribe el nombre (p. ej. Hammerhead II)")}
            onChange={(e) => {
              setQ(e.target.value);
              setO({ ...o, product_type_id: 0, product_name: "" });
            }}
            autoFocus
          />
        </label>
        {o.product_type_id > 0 && <img className="kind-glyph" src={typeIcon(o.product_type_id, 32)} alt="" />}
        <label>
          {tr("Cantidad")}
          <input
            type="number"
            min={1}
            value={o.qty}
            onChange={(e) => setO({ ...o, qty: Math.max(1, Math.floor(Number(e.target.value) || 1)) })}
            style={{ width: "6rem" }}
          />
        </label>
      </div>
      {sugerencias.length > 0 && (
        <div className="ped-sug">
          {sugerencias.map((p) => (
            <button
              key={p.tid}
              className="linklike small"
              onClick={() => {
                setO({ ...o, product_type_id: p.tid, product_name: p.n });
                setQ(p.n);
              }}
            >
              <img className="kind-glyph" src={typeIcon(p.tid, 32)} alt="" /> {p.n}
            </button>
          ))}
        </div>
      )}
      <div className="ped-form-fila">
        <label>
          {tr("Cliente")}
          <input
            type="text"
            value={o.client_name}
            placeholder={tr("vacío = pedido propio")}
            onChange={(e) => setO({ ...o, client_name: e.target.value, client_char_id: null })}
          />
        </label>
        {o.client_char_id != null ? (
          <span className="small ped-si">
            <img
              className="ped-retrato"
              src={`https://images.evetech.net/characters/${o.client_char_id}/portrait?size=32`}
              alt=""
            />{" "}
            ✓ {tr("piloto comprobado")}
          </span>
        ) : (
          <button className="pp-add small" onClick={() => setAnclar(!anclar)}>
            {tr("Buscar piloto de EVE")}
          </button>
        )}
      </div>
      {anclar && o.client_char_id == null && (
        <AnclarPiloto
          onPick={(id, nombre) => {
            setO({ ...o, client_char_id: id, client_name: nombre });
            setAnclar(false);
          }}
        />
      )}
      <div className="ped-form-fila">
        <label>
          {tr("Fecha de entrega")}
          <input
            type="date"
            value={o.due_date ?? ""}
            onChange={(e) => setO({ ...o, due_date: e.target.value || null })}
          />
        </label>
        <label>
          {tr("Precio acordado")}
          <input
            type="text"
            value={precio}
            placeholder={tr("opcional, p. ej. 5,2b")}
            onChange={(e) => setPrecio(e.target.value)}
            className={precioMal ? "ped-mal" : ""}
            style={{ width: "9rem" }}
          />
        </label>
      </div>
      <label className="ped-form-nota">
        {tr("Nota")}
        <input type="text" value={o.note ?? ""} onChange={(e) => setO({ ...o, note: e.target.value || null })} />
      </label>
      {extra}
      <div className="ped-form-fila">
        <button className="pp-add" disabled={!valido || ocupado} onClick={() => onSave({ ...o, price: precioNum })}>
          {tr("Guardar")}
        </button>
        <button className="pp-add" onClick={onCancel}>
          {tr("Cancelar")}
        </button>
        {!o.product_type_id && <span className="muted small">{tr("Elige el producto de la lista")}</span>}
        {precioMal && <span className="muted small">{tr("El precio no se entiende: escribe un número, p. ej. 5,2b")}</span>}
        {onBorrar && inicial.id != null && !confirmar && (
          <button className="pp-add ped-borrar" disabled={ocupado} onClick={() => setConfirmar(true)}>
            {tr("Borrar pedido")}
          </button>
        )}
      </div>
      {onBorrar && inicial.id != null && confirmar && (
        <div className="ped-form-fila ped-confirmar">
          <span className="small">
            {tr("¿Borrar el pedido de")} {inicial.product_name}? {tr("No se puede deshacer.")}
          </span>
          <button className="pp-add" disabled={ocupado} onClick={onBorrar}>
            {tr("Sí, borrar")}
          </button>
          <button className="pp-add" onClick={() => setConfirmar(false)}>
            {tr("No")}
          </button>
        </div>
      )}
    </div>
  );
}
