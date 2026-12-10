# inferencekit-lite

The five-minute demo: an open model behind a chat UI on one machine.

This is the free tier. It is deliberately not production-ready — it has no TLS, no
authentication, no budgets, no monitoring and no backups. The paid kit at
<https://inferencekit.dev> adds those (and a runbook) for teams serving real traffic.

## Run

```bash
docker compose up -d
```

Open <http://localhost:3000> and pick a model. The first reply downloads weights.
With an NVIDIA GPU and `nvidia-container-toolkit` installed, uncomment the GPU block in
`compose.yaml` first. CPU-only works for small models (3B and under) and is slow.

Stop and remove everything:

```bash
docker compose down -v
```

## What you get

| Service | Role |
| --- | --- |
| Ollama | model runtime, OpenAI-compatible API on `127.0.0.1:11434` |
| Open WebUI | chat interface on `127.0.0.1:3000` |

Both bind to loopback. Nothing is exposed to your network unless you change the ports.

## When you outgrow it

- more than one user or machine → auth, per-key budgets, TLS;
- anything with an SLA → monitoring, alerts, backups, upgrade rollback;
- vLLM/SGLang throughput and FP8 → the Pro compose stack.

→ <https://inferencekit.dev>

## License

MIT, see `LICENSE`.