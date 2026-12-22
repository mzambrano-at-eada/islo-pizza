// Tracker. With CONFIG.ordersUrl set it reads the real stage from the Google Sheet (Estado column);
// otherwise it runs the demo timers in this browser.
const code = new URLSearchParams(location.search).get("c");
const $ = (id) => document.getElementById(id);
const REAL = Boolean(CONFIG.ordersUrl);
const ESTADOS = ["Registrado", "Aprobado", "Preparando", "En el horno", "Reposando", "Listo"];

async function remote() {
  try {
    // POST (not GET): this is the request type Apps Script answers reliably to browsers.
    const reply = await (await fetch(CONFIG.ordersUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "status", code }),
    })).json();
    if (!reply.ok) console.error("ISLO: la hoja no encontró el pedido", code, reply);
    return reply.ok ? reply : null;
  } catch (err) {
    console.error("ISLO: no se pudo leer la hoja", err);
    return null;
  }
}

function waText(order) {
  const lines = order.lines.map((l) => `${l.qty}× ${l.name}${l.extras.length ? " + " + l.extras.join(", ") : ""}`);
  return [`Hola ISLO, pedido ${order.code}`, ...lines, `${order.mode === "delivery" ? "Delivery" : "Recojo"} · ${order.slot}`,
    `Total S/ ${order.total} · ${order.pay}`].join("\n");
}

function show(order, first) {
  $("found").hidden = false;
  const steps = [...DATA.stages, DATA.last[order.mode]];
  $("eyebrow").textContent = `Pedido ${order.code} · ${order.slot}`;
  $("steps").replaceChildren(...steps.map((s) => Object.assign(document.createElement("li"), { textContent: s.title })));
  $("lines").replaceChildren(...[...order.lines.map((l) => {
    const li = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = `${l.qty}× ${l.name} `;
    const small = document.createElement("small");
    small.textContent = [l.size, ...l.extras, l.note && `“${l.note}”`].filter(Boolean).join(" · ");
    text.append(small);
    const price = document.createElement("span");
    price.textContent = `S/ ${l.total}`;
    li.append(text, price);
    return li;
  }), ...(order.fee ? [(() => {
    const li = document.createElement("li");
    li.innerHTML = "<span>Delivery</span><span></span>";
    li.lastChild.textContent = `S/ ${order.fee}`;
    return li;
  })()] : [])]);
  $("total").textContent = `S/ ${order.total}`;
  $("hint").textContent = [order.name, order.pay, order.address].filter(Boolean).join(" · ");
  $("scene").dataset.mode = order.mode;

  // payment card: Yape/Plin number + WhatsApp button with the order already typed
  const cash = order.pay === DATA.payments.cash;
  const yape = CONFIG.yape.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
  $("pay-text").textContent = cash
    ? `Pagas S/ ${order.total} al recibir. Avísanos por WhatsApp para confirmar tu pedido.`
    : `Paga S/ ${order.total} por Yape o Plin al ${yape} y envía la captura por WhatsApp con tu código ${order.code}.`;
  $("wa").href = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(waText(order))}`;

  const paint = (now, paid) => {
    $("pay").hidden = paid;
    [...$("steps").children].forEach((li, i) => { li.className = i < now ? "done" : i === now ? "now" : ""; });
    $("scene").dataset.scene = now;
    $("now").textContent = steps[now].title;
    $("detail").textContent = steps[now].detail;
    return now === steps.length - 1;
  };

  if (REAL) {
    const tick = async () => {
      const reply = await remote();
      $("sync").hidden = Boolean(reply);
      if (!reply) return false; // keep what is on screen; try again next time
      return paint(Math.max(0, ESTADOS.indexOf(reply.estado)), reply.pagado);
    };
    paint(0, false);
    tick();
    const timer = setInterval(async () => { if (await tick()) clearInterval(timer); }, 10000);
  } else {
    const stepIndex = () => {
      const seconds = (Date.now() - order.created) / 1000;
      const times = [...DATA.stages.map((s) => s.at), DATA.lastAt];
      return times.reduce((now, at, i) => (seconds >= at ? i : now), 0);
    };
    if (!paint(stepIndex(), false)) {
      const timer = setInterval(() => { if (paint(stepIndex(), false)) clearInterval(timer); }, 1000);
    }
  }
}

(async () => {
  let order = (JSON.parse(localStorage.getItem("islo-orders") || "{}"))[code];
  if (!order && REAL) { // opened on another phone: rebuild the public part from the sheet
    const reply = await remote();
    if (reply) order = { ...reply.order, name: "", address: "", created: Date.now() };
  }
  if (order) show(order); else $("missing").hidden = false;
})();
