## Setting up the config files
NOTICE: config.yml and config.yaml are two different stuff that we need to fix in the future. The first ons is for the k8s deployment and the second is for the Nodejs server.

### Environement variables
Make sure to set the following environment variables:

```
PRODUCTION_AWS_ACCESS_KEY_ID=...
PRODUCTION_AWS_SECRET_ACCESS_KEY=...
```

## Caching
Cloudflare is in front of the production server. Read [CACHING.md](CACHING.md)
before you change a `Cache-Control` header or a Cloudflare rule. That document
also holds the cache purge command that each production deploy must run.

## Health checks
The pod template in `deployment/k8s/modules/container.pkl` uses these endpoints.
CI renders it over `deployment/app.yml` on each deploy, so an edit to `app.yml`
alone never reaches the cluster.

| Endpoint | Probe | What it checks |
| --- | --- | --- |
| `/api/health/live` | liveness | Only that the process answers. A failure restarts the pod. |
| `/api/health/ready` | readiness | The database and Ory Kratos, 2 s each, in parallel. A 503 takes the pod out of the load balancer. |
| `/api/health` | none (the old path) | Same as `/api/health/live`. Kept for external monitors. |

`/api/health/ready` answers one of these:

| `status` | HTTP | Meaning |
| --- | --- | --- |
| `ok` | 200 | Everything works. |
| `degraded` | 200 | Kratos does not answer. Nobody can log in, but public pages work. |
| `error` | 503 | The database does not answer. |

A Kratos outage does not fail readiness on purpose. It hits every pod at once,
so a 503 would empty the load balancer and take the site down for readers who
do not need to log in. That happened once, when a DNS outage made the session
lookup fail inside the probe. Kubernetes does not act on `degraded`: point an
external monitor at `/api/health/ready` and alert when `status` is not `ok`.

The response never says why a check failed. Look for `health check failed` in
the pod log, written once per outage.

## Troubleshooting

### Database connection error
Whenever the database connection fails and you need to change the configurations, a full re-build is needed, otherwise the config.yaml file will not be updated.