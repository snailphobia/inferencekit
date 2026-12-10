/* small shared behaviours */
(function () {
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });
  document.querySelectorAll("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var sel = btn.getAttribute("data-copy");
      var el = document.querySelector(sel);
      if (!el) return;
      navigator.clipboard.writeText(el.textContent.trim()).then(function () {
        var old = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(function () { btn.textContent = old; }, 1400);
      });
    });
  });
  var card = document.querySelector("[data-card]");
  if (card && window.IK && window.IK.cardUrl && !/^(mailto:|.*option=)/.test(card.getAttribute("href") || "")) {
    card.href = window.IK.cardUrl;
    card.removeAttribute("aria-disabled");
    card.classList.add("primary");
    card.classList.remove("ghost");
  }
})();