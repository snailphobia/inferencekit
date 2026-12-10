(function () {
  var MODELS = {
    "Qwen/Qwen3-8B":        { p: 8.2, l: 36, kv: 8, hd: 128, max: 131072, moe: false, label: "Qwen3 8B" },
    "Qwen/Qwen3-14B":       { p: 14.8, l: 40, kv: 8, hd: 128, max: 131072, moe: false, label: "Qwen3 14B" },
    "Qwen/Qwen3-32B":       { p: 32.8, l: 64, kv: 8, hd: 128, max: 131072, moe: false, label: "Qwen3 32B" },
    "Qwen/Qwen3-30B-A3B":   { p: 30.5, l: 48, kv: 4, hd: 128, max: 131072, moe: true, active: 3.3, label: "Qwen3 30B-A3B" },
    "meta-llama/Llama-3.1-8B-Instruct":  { p: 8.0, l: 32, kv: 8, hd: 128, max: 131072, moe: false, label: "Llama 3.1 8B" },
    "meta-llama/Llama-3.3-70B-Instruct": { p: 70.6, l: 80, kv: 8, hd: 128, max: 131072, moe: false, label: "Llama 3.3 70B" },
    "mistralai/Mistral-Small-3.2-24B-Instruct-2506": { p: 23.6, l: 40, kv: 8, hd: 128, max: 131072, moe: false, label: "Mistral Small 24B" },
    "google/gemma-3-27b-it": { p: 27.4, l: 62, kv: 16, hd: 128, max: 131072, moe: false, label: "Gemma 3 27B" },
    "deepseek-ai/DeepSeek-R1-Distill-Qwen-32B": { p: 32.8, l: 64, kv: 8, hd: 128, max: 131072, moe: false, label: "R1 Distill 32B" },
    "openai/gpt-oss-20b":   { p: 21.0, l: 24, kv: 8, hd: 128, max: 131072, moe: true, active: 3.6, label: "gpt-oss 20B" },
    "openai/gpt-oss-120b":  { p: 117.0, l: 36, kv: 8, hd: 128, max: 131072, moe: true, active: 5.1, label: "gpt-oss 120B" }
  };
  var BPP = { fp16: 2, fp8: 1, awq: 0.55, gptq: 0.55 };
  var fmt = function (n) { return n.toFixed(1); };
  var $ = function (id) { return document.getElementById(id); };
  var lastEnv = "";

  $("model").addEventListener("change", function () {
    $("custom-fields").style.display = this.value === "custom" ? "block" : "none";
  });

  $("reset").addEventListener("click", function () { $("calc-form").reset(); $("custom-fields").style.display = "none"; });

  $("copy-env").addEventListener("click", function () {
    if (!lastEnv) return;
    var b = this;
    navigator.clipboard.writeText(lastEnv).then(function () {
      b.textContent = "Copied";
      setTimeout(function () { b.textContent = "Copy .env"; }, 1400);
    });
  });

  $("calc-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var gpu = $("gpu").value.split("|");
    var gpus = Math.max(1, Math.min(16, parseInt($("gpus").value || "1", 10)));
    var vram = parseFloat(gpu[1]), bw = parseFloat(gpu[2]);
    var quant = $("quant").value, bpp = BPP[quant];
    var ctxWant = Math.max(1024, parseInt($("context").value || "8192", 10));
    var conc = Math.max(1, parseInt($("concurrency").value || "8", 10));
    var spec, name;

    if ($("model").value === "custom") {
      spec = {
        p: Math.max(0.5, parseFloat($("cparams").value || "7")),
        l: Math.max(1, parseInt($("clayers").value || "32", 10)),
        kv: Math.max(1, parseInt($("ckv").value || "8", 10)),
        hd: Math.max(8, parseInt($("chead").value || "128", 10)),
        max: 131072, moe: false, label: "custom"
      };
      name = "custom/model";
    } else {
      name = $("model").value;
      spec = MODELS[name];
    }

    var usable = gpus * vram * 0.92;
    var weights = spec.p * 1e9 * bpp / 1073741824;
    var overhead = 1.5 + weights * 0.05;
    var kvToken = 2 * spec.l * spec.kv * spec.hd * 2 / 1073741824;
    var budget = usable - weights - overhead;
    var fits = budget > 1;
    var ctxFit = fits ? Math.floor(budget / (kvToken * conc)) : 0;
    var maxCtx = Math.min(ctxWant, spec.max, Math.max(0, ctxFit));
    var seqs = maxCtx > 0 ? Math.max(1, Math.min(conc, Math.floor(budget / (kvToken * maxCtx)))) : 1;
    var tp = 1;
    while (tp < gpus && weights / tp + overhead + kvToken * Math.min(ctxWant, 8192) * Math.min(conc, 8) > vram * 0.92) tp *= 2;
    var active = spec.active || spec.p;
    var bytesStep = active * 1e9 * bpp + seqs * kvToken * Math.max(maxCtx, 1) * 1073741824;
    var tps = bw * 1e9 * gpus * 0.55 / Math.max(bytesStep, 1);
    var used = weights + overhead + kvToken * maxCtx * seqs;
    var pct = Math.min(100, Math.round(used / (gpus * vram) * 100));
    var ok = fits && maxCtx >= 2048;
    var note = "";

    if (!fits) {
      note = "Does not fit. Try 4-bit (AWQ/GPTQ), fewer concurrent requests, shorter context, or more GPUs.";
    } else if (maxCtx < ctxWant) {
      note = "Fits, but the requested context had to shrink to " + maxCtx + " tokens at " + seqs + " concurrent. Lower concurrency to keep more context.";
    } else if (pct > 94) {
      note = "Fits with little headroom. Watch preemption and keep GPU_MEMORY_UTILIZATION at 0.90.";
    }

    $("verdict").innerHTML = '<span class="verdict ' + (ok ? "ok" : "bad") + '">' + (ok ? "FITS" : "DOES NOT FIT") + "</span> <span class=\"small\">" + spec.label + " · " + gpus + " × " + vram + " GB · " + quant.toUpperCase() + "</span>";
    $("vram-bar").style.width = pct + "%";

    var lines = [
      "weights        " + fmt(weights) + " GiB",
      "KV @ target    " + fmt(kvToken * maxCtx * seqs) + " GiB (" + seqs + " seq × " + maxCtx + " ctx)",
      "overhead       " + fmt(overhead) + " GiB",
      "total          " + fmt(used) + " / " + fmt(gpus * vram) + " GiB (" + pct + "%)",
      "suggested TP   " + tp,
      "max context    " + maxCtx + " @ " + seqs + " concurrent",
      "est. decode    ~" + Math.round(tps) + " tok/s aggregate (roofline)"
    ];
    if (note) lines.push("", note);
    lines.push("", "API equivalent: 1M output tok/day would cost roughly $1–$15/day", "at frontier rates — before retention, rate limits and data terms.");
    $("result").textContent = lines.join("\n");

    lastEnv = [
      "MODEL=" + (name === "custom/model" ? "your-org/your-model" : name),
      "TENSOR_PARALLEL=" + tp,
      "MAX_MODEL_LEN=" + maxCtx,
      "GPU_MEMORY_UTILIZATION=0.90",
      "MAX_NUM_SEQS=" + seqs,
      "EXTRA_VLLM_ARGS=" + (quant === "fp8" ? "--quantization fp8 --enable-prefix-caching" : "--enable-prefix-caching")
    ].join("\n");
    $("copy-env").disabled = !ok;
  });
})();