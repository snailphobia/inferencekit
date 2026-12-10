# Run transcript — 2026-12-10, 2 × H100 80 GB, shared Slurm node

Public page: https://snailphobia.github.io/inferencekit/run-2026-12-10.html

Node `dgxh100-precis-wn03` (Slurm job 323115), 2 × H100 80 GB HBM3, 64 cores, no root,
no sudo, no subuid ranges, unprivileged ports start at 1024, home on NFS, `/tmp` wiped
between `srun` steps. `apptainer` 1.5.4 available, no Docker daemon.

## Engine

Gemma 4 12B was cached but fails tokenizer load: the vLLM image has neither
`sentencepiece` nor `tiktoken`. Switched to `Qwen/Qwen3-8B`.

```
vllm serve Qwen/Qwen3-8B --served-model-name qwen3-8b \
  --host 127.0.0.1 --port 8001 --tensor-parallel-size 2 \
  --max-model-len 16384 --max-num-seqs 32 --gpu-memory-utilization 0.90 \
  --enable-prefix-caching
```

`HF_HUB_OFFLINE=1` had to be removed; the cache lookup still resolved a revision over
the network. `/health` 200 after ~3 min. Idle: 73,619 MiB used per GPU, 0 % utilisation.

## Gateway and budget enforcement

Postgres 16 + LiteLLM from SIF images, engine on `127.0.0.1:8001`, Litellm on `127.0.0.1:8081`.
Postgres ran with `-k /tmp` because `/run/postgresql` is read-only.

Tenant key capped at 0.0004 USD/day:

```
req1=200 req2=200 req3=200 req4=422
{"error":{"message":"Budget has been exceeded! Key=tenant-b (sk-...P38w)
Current cost: 0.00044399999999999995, Max budget: 0.0004",
"type":"budget_exceeded","code":"422"}}
```

Prices for Qwen3-8B are hand-written (0.5 / 1.5 USD per M input / output tokens).
The shipped template sets none, and LiteLLM charges 0 without them, so budgets are inert.
Fixed in 1.0.1 (init.sh renders prices, fails without openssl; pick-config accepts
`--params` for unknown models).

## TLS

Caddy 2.10.2 on `:8443`. `tls internal` failed the handshake (`TLS alert internal error`)
because Caddy could not install its root CA under the read-only
`/usr/local/share/ca-certificates`. Replaced with a 30-day P-256 self-signed certificate
for `llm-demo.local` + `127.0.0.1`, mounted read-only at `/certs`. Clients need
`SSL_CERT_FILE=/certs/site.crt`.

## Benchmark

48 prompts, 512 in / 128 out, rate 4 req/s, concurrency 8, `vllm bench serve` over HTTPS
through Caddy and LiteLLM. Raw JSON: `bench-48x512x128.json`.

```
completed 48   failed 0   duration 12.63 s
request throughput        3.80 req/s
total token throughput    2462.61 tok/s
mean TTFT                 49.44 ms      p99 TTFT   89.16 ms
mean TPOT                  4.56 ms      p99 ITL    11.29 ms
```

Light load on two H100s; p99s over 48 samples. Baseline, not a capacity plan.

## Backup and restore

`pg_dump` to local disk (restic/S3 needs bucket credentials that were not configured),
config and `.env` copied alongside. Restored into a fresh `litellm_restore` database:
all three keys and budgets present (`tenant-a 0.0004`, `tenant-b 0.0004`, `bench 2`).

## Rollback

Engine artifact pinned by SHA-256 (`vllm.sif.sha256`, verification OK), engine killed,
pinned copy restarted. Health: 000 for 16 polls, 200 at poll 17 (~57 s). Follow-up real
completion through the whole path returned 200 with `system_fingerprint
vllm-0.35.0-tp2-10475af5`.

The drill stops the engine instead of deploying a broken build; it proves the recovery
mechanism, not smoke-test coverage.

## Deviations from the documented path

1. apptainer + SIF instead of Docker Compose; `compose.yaml` read, not run.
2. Ports 8001 / 8081 / 8443 instead of 8000 / 4000 / 443.
3. Self-signed certificate instead of ACME, no DNS name on the node.
4. `postgres -k /tmp` instead of the default socket directory.
5. Local `pg_dump` instead of restic/S3.
6. Bench uses a second key with a 2.00 USD budget; the capped key runs dry in 3 requests.
7. Postgres data on NFS instead of a Docker volume.

## Gaps

No monitoring stack (Prometheus, Alertmanager, Grafana unstarted), no public ACME, no
multi-tenant load, no soak. Follow-up run needed before the monitoring claims are
supported by evidence.