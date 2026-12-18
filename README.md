# C4E Search

Scanner and dashboard for arts calls, grants, residencies, awards, commissions, and publication opportunities. The fit profile is tuned to Melinda Hurst Frye's practice: soil science, forest ecology, and photography.

## Dashboard

The public dashboard is served from `docs/` on GitHub Pages.

Local preview:

```bash
cd docs
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Run a scan

```bash
python3 -m c4e.run
```

A scan updates `data/opportunities.json`, the text digest in `output/`, and `docs/opportunities.json` for the dashboard.

## Email

Email sending is off. The current delivery path is the online dashboard.
