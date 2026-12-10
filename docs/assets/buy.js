(function () {
  var IK = window.IK;
  var $ = function (id) { return document.getElementById(id); };
  var LIFETIME = 60 * 60 * 1000;
  var state = { plan: "solo", method: "card", order: null, timer: null, poll: null };

  var q = new URLSearchParams(location.search);

  var FALLBACK = {
    solo: { label: "Solo license", note: "1 deployment, 3 engineers" },
    team: { label: "Team license", note: "3 deployments, 10 engineers" },
    review: { label: "Stack review, 48 hours", note: "KV/VRAM, latency, keys, recovery, unit cost", service: true },
    deployment: { label: "Deployment, one host", note: "one model on one host, handover and runbook", service: true }
  };
  function plan() { return (IK.plans && IK.plans[state.plan]) || FALLBACK[state.plan] || FALLBACK.solo; }
  var wanted = q.get("plan");
  if (wanted && (FALLBACK[wanted])) state.plan = wanted;
  if (wanted) document.querySelectorAll("[data-plan]").forEach(function (b) { b.classList.toggle("primary", b.dataset.plan === wanted); });

  var CARD_OPTION = {
    solo: "tvzMCY6LzIVNE7tExUEtJQ==",
    team: "9FSPP_Xv9ZHQ8hRvTJYn9w=="
  };

  function cardHref() {
    var base = IK.cardUrl;
    if (!base) return "";
    var opt = CARD_OPTION[state.plan];
    return opt ? base + "?option=" + encodeURIComponent(opt) : base;
  }

  function syncCard() {
    var a = document.querySelector("[data-card]");
    if (!a) return;
    if (plan().service) {
      a.href = "mailto:" + IK.contact + "?subject=" + encodeURIComponent("InferenceKit service — invoice") +
        "&body=" + encodeURIComponent("Service: " + plan().label + "\nHost / GPU:\nWhat hurts:\n");
      a.textContent = "Ask for an invoice";
    } else if (IK.cardUrl) {
      a.href = cardHref();
      a.textContent = "Pay by card";
    }
    var note = $("card-note");
    if (note) note.textContent = "Card, PayPal and Apple Pay are handled by Gumroad, who also issue the receipt and the VAT invoice. Crypto is below if you prefer it.";
    var cta = $("service-cta");
    if (cta) cta.href = "mailto:" + IK.contact + "?subject=" + encodeURIComponent("InferenceKit service — quote") +
      "&body=" + encodeURIComponent("Service: " + plan().label + "\nHost / GPU:\nWhat hurts:\n");
  }

  function selectPlan(p) {
    state.plan = p;
    document.querySelectorAll("[data-plan]").forEach(function (b) {
      b.classList.toggle("primary", b.dataset.plan === p);
    });
    renderSummary();
    syncCard();
    applyServiceMode();
    if (state.order) startOrder();
  }

  function applyServiceMode() {
    var svc = !!plan().service;
    $("method-row").classList.toggle("hidden", svc);
    $("service-panel").classList.toggle("hidden", !svc);
    if (svc) {
      $("card-panel").classList.add("hidden");
      $("crypto-panel").classList.add("hidden");
    } else if (state.method === "card") {
      $("card-panel").classList.remove("hidden");
    } else {
      $("crypto-panel").classList.remove("hidden");
    }
  }

  function selectMethod(m) {
    state.method = m;
    document.querySelectorAll("[data-method]").forEach(function (b) {
      b.classList.toggle("primary", b.dataset.method === m);
    });
    $("card-panel").classList.toggle("hidden", m !== "card");
    $("crypto-panel").classList.toggle("hidden", m === "card");
    if (m !== "card") startOrder();
  }


  function renderSummary() {
    var p = plan(), price = IK.prices[state.plan];
    $("summary").innerHTML =
      "<div>InferenceKit · " + p.label + "</div>" +
      "<div>" + p.note + "</div>" +
      (p.service ? "<div>Kit and licence included</div>" : "<div>Updates and support: 12 months</div>") +
      "<div style=\"color:var(--accent);margin-top:6px\">€" + price + "</div>";
    syncCard();
    $("refund-note").innerHTML = (p.service
      ? "Refund in full if the report finds nothing actionable. "
      : "14-day refund. ") + "<a href=\"refunds.html\">Policy</a>.";
  }

  function rates() {
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem("ik_rates") || "null"); } catch (e) {}
    if (cached && Date.now() - cached.at < 5 * 60 * 1000) return Promise.resolve(cached);
    return fetch("https://api.coingecko.com/api/v3/simple/price?ids=tether,bitcoin&vs_currencies=eur")
      .then(function (r) { if (!r.ok) throw new Error("rate"); return r.json(); })
      .then(function (j) {
        var out = { usdt: j.tether.eur, btc: j.bitcoin.eur, at: Date.now() };
        localStorage.setItem("ik_rates", JSON.stringify(out));
        return out;
      })
      .catch(function () {
        return { usdt: 0.92, btc: 90000, at: Date.now(), fallback: true };
      });
  }

  function newOrder() {
    if (state.method === "card") return;
    var price = IK.prices[state.plan];
    rates().then(function (r) {
      var created = Date.now();
      var o = {
        id: "IK-" + created.toString(36).toUpperCase().slice(-5) + "-" + Math.random().toString(36).slice(2, 5).toUpperCase(),
        plan: state.plan, method: state.method, created: created, status: "pending"
      };
      if (state.method === "tron") {
        o.address = IK.tron;
        o.amount = (price / r.usdt * 1.015 + Math.random() * 0.9).toFixed(3);
      } else {
        o.address = IK.btc;
        o.sats = Math.ceil(price / r.btc * 1e8 * 1.015) + Math.floor(Math.random() * 9000);
        o.amount = (o.sats / 1e8).toFixed(8);
      }
      state.order = o;
      localStorage.setItem("ik_order", JSON.stringify(o));
      renderOrder();
      pollLoop();
    });
  }

  function startOrder() {
    if (state.method === "card") return;
    var o = state.order;
    if (o && o.plan === state.plan && o.method === state.method && (o.status === "paid" || Date.now() - o.created < LIFETIME)) {
      renderOrder(); pollLoop(); return;
    }
    newOrder();
  }

  function renderOrder() {
    var o = state.order;
    if (!o) return;
    $("order-id").textContent = o.id;
    $("amount").textContent = (o.method === "tron" ? o.amount + " USDT" : o.amount + " BTC");
    $("address").textContent = o.address;
    $("qr").innerHTML = "";
    var uri = o.method === "tron"
      ? "tron:" + o.address + "?amount=" + o.amount + "&token=TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"
      : "bitcoin:" + o.address + "?amount=" + o.amount;
    new QRCode($("qr"), { text: uri, width: 200, height: 200, correctLevel: QRCode.CorrectLevel.M });

    if (o.status === "paid") {
      $("status").textContent = "paid";
      $("status").className = "status paid";
      $("paid-box").classList.remove("hidden");
      $("download").href = IK.downloadBase + "/inferencekit-v1.0.0.zip";
      $("license").textContent = o.license;
      var svc = !!plan().service;
      $("kit-delivery").classList.toggle("hidden", svc);
      $("service-delivery").classList.toggle("hidden", !svc);
      $("timer").textContent = "Paid. Download and key saved locally in this browser.";
    } else {
      $("status").textContent = "waiting";
      $("status").className = "status pending";
      $("paid-box").classList.add("hidden");
      tick();
    }
  }

  function tick() {
    clearInterval(state.timer);
    var o = state.order;
    if (!o || o.status !== "pending") return;
    function paint() {
      var left = o.created + LIFETIME - Date.now();
      if (left <= 0) {
        $("timer").textContent = "Rate expired. Press Check payment — if nothing arrived, choose the method again for a new order.";
        clearInterval(state.timer);
        return;
      }
      var m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000);
      $("timer").textContent = "Rate locked for " + m + ":" + String(s).padStart(2, "0") + " · checking every 15s";
    }
    paint();
    state.timer = setInterval(paint, 1000);
  }

  function license() {
    var alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", out = [];
    var buf = new Uint8Array(16);
    crypto.getRandomValues(buf);
    for (var i = 0; i < 16; i++) out.push(alphabet[buf[i] % alphabet.length]);
    return "IK1-" + out.slice(0, 4).join("") + "-" + out.slice(4, 8).join("") + "-" + out.slice(8, 12).join("") + "-" + out.slice(12, 16).join("");
  }

  function markPaid() {
    var o = state.order;
    if (!o || o.status === "paid") return;
    o.status = "paid";
    o.license = license();
    localStorage.setItem("ik_order", JSON.stringify(o));
    renderOrder();
    clearInterval(state.poll);
  }

  function checkTron(o) {
    var url = "https://api.trongrid.io/v1/accounts/" + o.address +
      "/transactions/trc20?only_to=true&only_confirmed=true&limit=100&min_timestamp=" + (o.created - 60000);
    return fetch(url).then(function (r) { return r.json(); }).then(function (j) {
      var usdt = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
      var hit = (j.data || []).some(function (t) {
        return t.token_info && t.token_info.address === usdt &&
          Math.abs(Number(t.value) / 1e6 - Number(o.amount)) <= 0.02;
      });
      if (hit) markPaid();
    }).catch(function () {});
  }

  function checkBtc(o) {
    return fetch("https://mempool.space/api/address/" + o.address + "/txs").then(function (r) { return r.json(); }).then(function (txs) {
      var tol = Math.max(2000, Math.round(o.sats * 0.02));
      var hit = (txs || []).some(function (tx) {
        return tx.status && (!tx.status.confirmed || tx.status.block_time * 1000 >= o.created - 120000) &&
          (tx.vout || []).some(function (v) { return v.scriptpubkey_address === o.address && Math.abs(v.value - o.sats) <= tol; });
      });
      if (hit) markPaid();
    }).catch(function () {});
  }

  function check() {
    var o = state.order;
    if (!o) return;
    if (o.status === "paid") return;
    if (o.method === "tron") checkTron(o); else checkBtc(o);
  }

  function pollLoop() {
    clearInterval(state.poll);
    check();
    state.poll = setInterval(check, 15000);
  }

  document.querySelectorAll("[data-plan]").forEach(function (b) {
    b.addEventListener("click", function () { selectPlan(b.dataset.plan); });
  });
  document.querySelectorAll("[data-method]").forEach(function (b) {
    b.addEventListener("click", function () { selectMethod(b.dataset.method); });
  });

  $("copy-amount").addEventListener("click", function () {
    navigator.clipboard.writeText($("amount").textContent.replace(/ [A-Z]+$/, ""));
    var b = this; b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy amount"; }, 1400);
  });
  $("copy-address").addEventListener("click", function () {
    navigator.clipboard.writeText($("address").textContent);
    var b = this; b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy address"; }, 1400);
  });
  $("check").addEventListener("click", check);



  // restore
  try {
    var saved = JSON.parse(localStorage.getItem("ik_order") || "null");
    if (saved && saved.plan) {
      state.method = saved.method || state.method;
      if (saved.plan === state.plan) state.order = saved;
      else state.order = null;
    }
  } catch (e) {}

  selectPlan(state.plan);
  selectMethod(state.method);
  applyServiceMode();
  syncCard();
  if (state.order && state.order.status === "pending") pollLoop();
})();