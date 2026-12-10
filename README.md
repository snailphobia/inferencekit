# InferenceKit

![InferenceKit](docs/assets/cover.png)

**Private LLM inference, production-grade, in an afternoon.**

The paid kit: <https://inferencekit.dev>

This repository is the public home of the free tier and the documentation preview.
The production kit (compose stack with gateway auth, TLS, monitoring, backups, upgrade
rollback and runbook) lives on the site.

## Need it reviewed?

A fixed-scope 48-hour review of an existing stack is €490: memory/context sizing, p95
latency, key exposure, recovery and unit cost, with a severity-ranked report and a
reviewed diff. Example report (illustrative): https://snailphobia.github.io/inferencekit/sample-report.html

## Free tier

```bash
cd lite && docker compose up -d
```

A single-machine demo with Ollama and Open WebUI. No TLS, no auth, no budgets.

## What the paid kit adds

- vLLM/SGLang engine with tuned flags and a capacity planner;
- LiteLLM gateway: virtual keys, per-tenant budgets, rate limits, revoke;
- Caddy edge: automatic TLS, security headers, access logs;
- Prometheus + DCGM + Grafana + Alertmanager, with an engine dashboard;
- encrypted restic backups and a restore drill;
- preflight, smoke, benchmark, upgrade-with-rollback, key rotation;
- Proxmox GPU passthrough guide, hardening checklist, incident runbook.

## Docs preview

- [Install](https://inferencekit.dev/docs.html#install)
- [Hardening](https://inferencekit.dev/docs.html#hardening)
- [Runbook](https://inferencekit.dev/docs.html#runbook)
- [FAQ](https://inferencekit.dev/docs.html#faq)

## License

Free tier: MIT. Paid kit: commercial, see the license in the download.