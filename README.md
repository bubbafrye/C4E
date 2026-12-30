# C4E Search

Scanner and dashboard for arts calls, grants, residencies, awards, commissions, and publication opportunities. The fit profile is tuned to Melinda Hurst Frye's practice: soil science, forest ecology, and photography.

## Dashboard

The public dashboard is served from `docs/` on GitHub Pages and at `https://hurstfrye.com/c4e/`.

`.github/workflows/deploy.yml` mirrors `docs/` to `https://hurstfrye.com/c4e/` over SFTP after every push to `main` and every successful scan. It uses the `SFTP_USERNAME` and `SFTP_PASSWORD` repository secrets.

GitHub Actions runs a background scan at 6:15 AM and 6:15 PM Pacific and publishes `docs/opportunities.json`.

## Local scan

On-demand scans run on this computer. Start the local dashboard server:

```bash
python3 -m c4e.serve
```

Then open `http://127.0.0.1:8765/` and use **Scan Now**. The same button on the public site can start a local scan if that server is running.

## Run a scan

```bash
python3 -m c4e.run
```

A scan updates `data/opportunities.json`, the text digest in `output/`, and `docs/opportunities.json` for the dashboard.

## Email

Email sending is off. The current delivery path is the online dashboard.
