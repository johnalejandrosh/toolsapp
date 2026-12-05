"use client";

import { useEffect, useRef, useState } from "react";
import { Btn, C, Chips, Link, Note, rowY, Sql, Stage, SvgTable, tableWidth, type Col, type Row } from "./svg";

/** Lección 1: tablas, filas, llave primaria y llave foránea. */

const CLI_COLS: Col[] = [
  { name: "id", w: 50, key: "pk" },
  { name: "nombre", w: 100 },
  { name: "ciudad", w: 100 },
];
const PED_COLS: Col[] = [
  { name: "id", w: 54, key: "pk" },
  { name: "cliente_id", w: 96, key: "fk" },
  { name: "total", w: 84 },
];
const CLIENTES = [
  [1, "Ana", "Bogotá"],
  [2, "Luis", "Lima"],
  [3, "Marta", "Quito"],
];
const PEDIDOS0 = [
  [101, 1, "$120"],
  [102, 3, "$45"],
  [103, 1, "$80"],
  [104, 2, "$300"],
];

type Msg = { tone: "good" | "bad"; title: string; text: string } | null;

export function LessonBasics() {
  const [pedidos, setPedidos] = useState<{ id: string; cells: (string | number)[]; tone?: Row["tone"]; shake?: number }[]>(() => PEDIDOS0.map((c) => ({ id: `p${c[0]}`, cells: c })));
  const [extraCli, setExtraCli] = useState<Row | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [auto, setAuto] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Recorrido automático por los pedidos mientras no se pase el mouse
  useEffect(() => {
    if (hover !== null) return;
    const id = setInterval(() => setAuto((a) => a + 1), 1700);
    return () => clearInterval(id);
  }, [hover]);
  const active = hover ?? (pedidos.length ? auto % pedidos.length : -1);

  const cliX = 30;
  const pedX = 440;
  const top = 34;
  const cliRows: Row[] = CLIENTES.map((c) => ({ id: `c${c[0]}`, cells: c, tone: pedidos[active] && pedidos[active].cells[1] === c[0] ? "hl" : undefined }));
  if (extraCli) cliRows.push(extraCli);
  const pedRows: Row[] = pedidos.map((p, i) => ({ ...p, tone: p.tone ?? (i === active ? "hl" : undefined) }));

  const addValid = () => {
    const next = Math.max(...pedidos.map((p) => Number(p.cells[0])), 100) + 1;
    const cli = 1 + Math.floor(Math.random() * 3);
    setPedidos((ps) => [...ps, { id: `p${next}`, cells: [next, cli, `$${10 + Math.floor(Math.random() * 90) * 5}`], tone: "good" }]);
    setHover(null);
    setAuto(pedidos.length);
    setMsg({ tone: "good", title: "✔ Pedido guardado", text: `cliente_id = ${cli} existe en clientes, así que la base de datos acepta la fila y la relación queda enlazada.` });
    later(1400, () => setPedidos((ps) => ps.map((p) => (p.tone === "good" ? { ...p, tone: undefined } : p))));
  };

  const addOrphan = () => {
    const next = Math.max(...pedidos.map((p) => Number(p.cells[0])), 100) + 1;
    setPedidos((ps) => [...ps, { id: `bad${Date.now()}`, cells: [next, 9, "$50"], tone: "bad", shake: Date.now() }]);
    setMsg({ tone: "bad", title: "✖ Violación de FOREIGN KEY", text: "El pedido apunta a cliente_id = 9, pero no existe ningún cliente con id 9. La base de datos rechaza la fila: así evita pedidos huérfanos." });
    later(1900, () => setPedidos((ps) => ps.filter((p) => p.tone !== "bad")));
  };

  const addDuplicate = () => {
    setExtraCli({ id: `dup${Date.now()}`, cells: [1, "Pedro", "Cali"], tone: "bad", shake: Date.now(), cellTones: ["bad"] });
    setMsg({ tone: "bad", title: "✖ Violación de PRIMARY KEY", text: "Ya existe un cliente con id = 1. La llave primaria identifica cada fila de forma única, así que no puede repetirse ni ser NULL." });
    later(1900, () => setExtraCli(null));
  };

  const reset = () => {
    timers.current.forEach(clearTimeout);
    setPedidos(PEDIDOS0.map((c) => ({ id: `p${c[0]}`, cells: c })));
    setExtraCli(null);
    setMsg(null);
  };

  const h = Math.max(top + 52 + cliRows.length * 26, top + 52 + pedRows.length * 26) + 24;
  const p = pedidos[active];
  const ci = p ? CLIENTES.findIndex((c) => c[0] === p.cells[1]) : -1;

  return (
    <div className="space-y-4">
      <div className="grid gap-2 text-[12.5px] leading-relaxed text-ctp-subtext1 @3xl:grid-cols-2">
        <p>
          Una base de datos relacional guarda la información en <b className="text-ctp-text">tablas</b>. Cada tabla representa una <b className="text-ctp-text">entidad</b> (clientes, pedidos…), cada{" "}
          <b className="text-ctp-text">columna</b> un atributo y cada <b className="text-ctp-text">fila</b> un registro concreto.
        </p>
        <p>
          La <b className="text-ctp-text">llave primaria (PK, punto amarillo)</b> identifica cada fila de forma única. La <b className="text-ctp-text">llave foránea (↗ FK)</b> es una columna que guarda la PK de otra tabla: así se
          conectan los datos sin repetirlos.
        </p>
      </div>

      <Stage w={720} h={h} label="Tablas clientes y pedidos conectadas por cliente_id">
        <SvgTable x={cliX} y={top} title="clientes" cols={CLI_COLS} rows={cliRows} color={C.blue} />
        <SvgTable x={pedX} y={top} title="pedidos" cols={PED_COLS} rows={pedRows} onHover={setHover} badge="pasa el mouse" />
        {pedidos.map((pp, i) => {
          const c = CLIENTES.findIndex((x) => x[0] === pp.cells[1]);
          if (c < 0) return null;
          return <Link key={pp.id + "-" + i} a={{ x: pedX, y: rowY(top, i) }} b={{ x: cliX + tableWidth(CLI_COLS), y: rowY(top, c) }} faint={i !== active} active={i === active} />;
        })}
        {p && ci >= 0 && (
          <text x={360} y={20} textAnchor="middle" fontSize={12} fill={C.sub}>
            pedido {p.cells[0]} → cliente_id {p.cells[1]} → {CLIENTES[ci][1]}
          </text>
        )}
      </Stage>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[12px] font-semibold text-ctp-text">Pon a prueba las reglas:</span>
        <Btn icon="plus" onClick={addValid}>
          Pedido válido
        </Btn>
        <Btn icon="link" onClick={addOrphan}>
          Pedido con cliente 9
        </Btn>
        <Btn icon="key" onClick={addDuplicate}>
          Cliente con id repetido
        </Btn>
        <Btn icon="reset" onClick={reset} title="Volver al inicio" />
      </div>
      {msg && (
        <Note key={msg.title + msg.text} tone={msg.tone} title={msg.title}>
          {msg.text}
        </Note>
      )}

      <Sql
        code={`CREATE TABLE clientes (
  id     INTEGER PRIMARY KEY,      -- único y nunca NULL
  nombre VARCHAR(80) NOT NULL,
  ciudad VARCHAR(60)
);

CREATE TABLE pedidos (
  id         INTEGER PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),  -- llave foránea
  total      NUMERIC(10,2)
);`}
      />
    </div>
  );
}

// ── Lección: integridad referencial (ON DELETE) ──────────────────────────

const CAT_COLS: Col[] = [
  { name: "id", w: 46, key: "pk" },
  { name: "nombre", w: 120 },
];
const PROD_COLS: Col[] = [
  { name: "id", w: 46, key: "pk" },
  { name: "nombre", w: 116 },
  { name: "categoria_id", w: 108, key: "fk" },
];
const CATS0 = [
  [1, "Tecnología"],
  [2, "Hogar"],
  [3, "Juguetes"],
];
const PRODS0: (string | number | null)[][] = [
  [10, "Laptop", 1],
  [11, "Lámpara", 2],
  [12, "Mouse", 1],
  [13, "Sofá", 2],
  [14, "Audífonos", 1],
];

type Action = "CASCADE" | "SET NULL" | "RESTRICT";
const ACTIONS: { id: Action; label: string; hint: string }[] = [
  { id: "CASCADE", label: "CASCADE", hint: "Borra también los hijos" },
  { id: "SET NULL", label: "SET NULL", hint: "Deja los hijos sin padre" },
  { id: "RESTRICT", label: "RESTRICT", hint: "Impide borrar si hay hijos" },
];
const EXPLAIN: Record<Action, string> = {
  CASCADE: "Al borrar la categoría se borran en cadena todos sus productos. Útil cuando los hijos no tienen sentido sin el padre (líneas de un pedido, comentarios de un post).",
  "SET NULL": "Al borrar la categoría, sus productos se conservan pero su categoria_id queda en NULL. La columna FK debe admitir NULL.",
  RESTRICT: "La base de datos se niega a borrar una categoría que todavía tiene productos. Primero hay que reasignarlos o borrarlos. Es la opción más segura y la que se aplica por defecto (NO ACTION).",
};

export function LessonIntegrity() {
  const [action, setAction] = useState<Action>("CASCADE");
  const [cats, setCats] = useState<Row[]>(() => CATS0.map((c) => ({ id: `k${c[0]}`, cells: c })));
  const [prods, setProds] = useState<Row[]>(() => PRODS0.map((c) => ({ id: `q${c[0]}`, cells: c })));
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ tone: "good" | "bad" | "warn"; text: string } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const reset = () => {
    timers.current.forEach(clearTimeout);
    setCats(CATS0.map((c) => ({ id: `k${c[0]}`, cells: c })));
    setProds(PRODS0.map((c) => ({ id: `q${c[0]}`, cells: c })));
    setBusy(null);
    setMsg(null);
  };

  const remove = (i: number) => {
    if (busy !== null) return;
    const catId = cats[i].cells[0];
    const kids = prods.filter((p) => p.cells[2] === catId).map((p) => p.id);
    const isKid = (p: Row) => kids.includes(p.id);
    setBusy(Number(catId));
    setMsg(null);
    setCats((cs) => cs.map((c, j) => (j === i ? { ...c, tone: "bad" } : c)));
    const done = () => later(400, () => setBusy(null));

    if (!kids.length) {
      later(700, () => {
        setCats((cs) => cs.filter((c) => c.cells[0] !== catId));
        setMsg({ tone: "good", text: `“${cats[i].cells[1]}” no tenía productos: se elimina sin afectar a nadie, con cualquier regla.` });
        done();
      });
      return;
    }
    if (action === "RESTRICT") {
      later(500, () => {
        setCats((cs) => cs.map((c) => (c.cells[0] === catId ? { ...c, shake: Date.now() } : c)));
        setProds((ps) => ps.map((p) => (isKid(p) ? { ...p, tone: "warn" } : p)));
        setMsg({ tone: "bad", text: `✖ No se puede borrar “${cats[i].cells[1]}”: ${kids.length} producto${kids.length > 1 ? "s" : ""} todavía la referencia${kids.length > 1 ? "n" : ""}.` });
      });
      later(1900, () => {
        setCats((cs) => cs.map((c) => ({ ...c, tone: undefined, shake: undefined })));
        setProds((ps) => ps.map((p) => ({ ...p, tone: undefined })));
        done();
      });
      return;
    }
    if (action === "CASCADE") {
      later(600, () => setProds((ps) => ps.map((p) => (isKid(p) ? { ...p, tone: "bad" } : p))));
      later(1400, () => {
        setCats((cs) => cs.filter((c) => c.cells[0] !== catId));
        setProds((ps) => ps.filter((p) => !isKid(p)));
        setMsg({ tone: "warn", text: `Se borró la categoría y, en cascada, ${kids.length} producto${kids.length > 1 ? "s" : ""}.` });
        done();
      });
      return;
    }
    later(600, () => setProds((ps) => ps.map((p) => (isKid(p) ? { ...p, tone: "warn", cells: [p.cells[0], p.cells[1], null], cellTones: [undefined, undefined, "warn"] } : p))));
    later(1300, () => {
      setCats((cs) => cs.filter((c) => c.cells[0] !== catId));
      setMsg({ tone: "warn", text: `Se borró la categoría; ${kids.length} producto${kids.length > 1 ? "s quedaron" : " quedó"} con categoria_id = NULL.` });
    });
    later(2300, () => {
      setProds((ps) => ps.map((p) => ({ ...p, tone: undefined, cellTones: undefined })));
      done();
    });
  };

  const catX = 40;
  const prodX = 410;
  const top = 30;
  const h = top + 52 + Math.max(CATS0.length, PRODS0.length) * 26 + 26;

  return (
    <div className="space-y-4">
      <p className="text-[12.5px] leading-relaxed text-ctp-subtext1">
        ¿Qué pasa con los productos si borras su categoría? La <b className="text-ctp-text">integridad referencial</b> garantiza que ninguna llave foránea apunte a algo que no existe. Con{" "}
        <code className="text-accent">ON DELETE</code> decides cómo reacciona la base de datos. Elige una regla y <b className="text-ctp-text">haz clic en una categoría para borrarla</b>.
      </p>
      <Chips
        value={action}
        onChange={(a) => {
          setAction(a);
          reset();
        }}
        options={ACTIONS}
      />
      <Note tone={action === "RESTRICT" ? "good" : action === "CASCADE" ? "bad" : "warn"} title={`ON DELETE ${action}`}>
        {EXPLAIN[action]}
      </Note>
      <Stage w={720} h={h} label="Categorías y productos con ON DELETE">
        <SvgTable x={catX} y={top} title="categorias" badge="clic = borrar" cols={CAT_COLS} rows={cats} onRow={remove} color={C.peach} />
        <SvgTable x={prodX} y={top} title="productos" cols={PROD_COLS} rows={prods} color={C.teal} />
        {prods.map((p, i) => {
          const c = cats.findIndex((k) => k.cells[0] === p.cells[2]);
          if (c < 0 || p.cells[2] === null) return null;
          const hot = busy !== null && p.cells[2] === busy;
          return <Link key={p.id} a={{ x: prodX, y: rowY(top, i) }} b={{ x: catX + tableWidth(CAT_COLS), y: rowY(top, c) }} color={hot ? C.red : C.accent} active={hot} faint={busy !== null && !hot} />;
        })}
      </Stage>
      <div className="flex items-center gap-2">
        <Btn icon="reset" onClick={reset}>
          Restaurar datos
        </Btn>
        {msg && (
          <p key={msg.text} className="animate-fade text-[12.5px] font-medium" style={{ color: msg.tone === "bad" ? C.red : msg.tone === "good" ? C.green : C.peach }}>
            {msg.text}
          </p>
        )}
      </div>
      <Sql
        code={`CREATE TABLE productos (
  id           INTEGER PRIMARY KEY,
  nombre       VARCHAR(80) NOT NULL,
  categoria_id INTEGER REFERENCES categorias(id)
               ON DELETE ${action}
);`}
      />
    </div>
  );
}
