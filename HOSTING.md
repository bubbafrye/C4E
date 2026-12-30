# Hosting C4E at hurstfrye.com/c4e

This document describes how to move C4E off GitHub Pages, keep GitHub as the only version-control and commit path, and support login plus per-artist search data.

Target URL: [https://hurstfrye.com/c4e](https://hurstfrye.com/c4e)

## What you asked for

- Keep GitHub history and a single commit process.
- Do not upload files by hand over FTP.
- Host the app on personal webspace at `https://hurstfrye.com/c4e`.
- Sign in with email, Google, or Apple, following the Figma SUSI flow.
- Give each artist private results and search settings.
- Start each account from a boilerplate catalog cloned from the current CSV, then let that artist append to their own copy.

## Current system

C4E is still a single-artist app tuned to Melinda Hurst Frye.

| Piece | Where it lives now | Limit |
|---|---|---|
| Dashboard | GitHub Pages from `docs/` | Static files only. No login, no private writes. |
| Search catalog | `search.csv` and `docs/search.csv` | One shared file. An edit changes the only catalog. |
| Scan | GitHub Actions twice daily, plus local `python3 -m c4e.serve` | Pages cannot start a scan or save Sources/Keywords. |
| Status, follow-up dates | Browser `localStorage` | Tied to one browser, not an account. |
| Scoring | `c4e/score.py` plus catalog keywords | Soil, photography, and Pacific Northwest terms are baked in. |
| Collection | `c4e/sources.py` | Fetches are driven by Melinda’s keywords and fixed photography pages. |

GitHub Pages can keep serving a public snapshot during the move. It cannot become the multi-user app.

## What hurstfrye.com can host

`hurstfrye.com` currently resolves to Newfold Digital shared hosting (`eigbox.net`, iPower nameservers). `/c4e` currently falls through to the portfolio homepage, so that folder does not exist yet.

Shared hosting of this kind is a good place for the **website files**. It is a poor place for the **scanner and accounts**.

Typical limits on this class of host:

- Static files, PHP, and MySQL are supported.
- SSH/SFTP can be enabled and used by GitHub Actions.
- Python, if present, is usually CGI-only. Long-running processes are not supported.
- Cron is coarse, often no more often than every 15 minutes, with short CPU windows.
- Headless Chrome, which the current scanner uses for blocked sites, is generally unavailable.

So the personal host should serve `https://hurstfrye.com/c4e`. GitHub should keep the code, history, and scheduled scan. Accounts and per-user catalogs should live in a hosted backend, not in the shared `search.csv`.

## Recommended shape

Keep one repository and one commit. Split runtime into three jobs.

```text
You commit and push to GitHub main
        |
        +--> GitHub Action deploys docs/ to hurstfrye.com/c4e
        |
        +--> GitHub Action runs the broad crawl and targeted searches
                    |
                    v
              shared opportunity corpus (database)
                    |
        server matches corpus against each user's catalog
                    |
                    v
        signed-in browser loads that user's matches
```

### 1. GitHub remains the source of truth

All code, the default catalog template, Figma-matched UI, and the scanner stay in `bubbafrye/C4E`.

The daily working loop stays:

1. Edit locally.
2. Commit.
3. Push `main`.

That push is the only publish step. A GitHub Action copies the built site to the host. No second FTP upload.

### 2. hurstfrye.com/c4e serves the front end

Create `public_html/c4e/` (or the equivalent document-root folder) and point the deploy Action at that directory only. Do not deploy into the portfolio root.

The current dashboard already uses relative paths (`styles.css`, `app.js`, `assets/`, `opportunities.json`, `search.csv`), so it can live in a subdirectory without a rewrite rule, as long as the folder is the site root for `/c4e`.

GitHub Pages can remain as a staging URL until the new path is confirmed, then it can be turned off or left as a redirect.

### 3. A hosted backend holds accounts and private data

Use a hosted auth and database service rather than building password storage on shared hosting. Supabase is a good default: email/password, Google, Apple, Postgres, and row-level security in one place. Clerk, Auth0, or Firebase Auth plus a database also work.

The browser talks to that service directly. The shared host only needs to serve HTML, CSS, and JS. Opportunities and per-user matches come from the backend.

Do not store passwords, OAuth secrets, or user catalogs in the GitHub repo.

## Single commit, automatic deploy

### One-time host setup

1. In the hosting panel, enable SSH/SFTP.
2. Create `c4e/` under the site document root.
3. Create a deploy-only SSH key. Put the public key on the host. Put the private key in GitHub Actions secrets.
4. Confirm the remote path, host name, and account username from the panel. Do not guess these from the public IP alone.

Suggested GitHub secrets:

- `DEPLOY_HOST`
- `DEPLOY_USER`
- `DEPLOY_KEY`
- `DEPLOY_PATH` (for example `/home/USER/public_html/c4e`)

### Deploy Action

Add a workflow that runs on every push to `main` and on demand:

1. Check out the repo.
2. Upload `docs/` to `DEPLOY_PATH` over SSH/rsync or SFTP.
3. Leave the rest of `public_html` untouched.

Use `--delete` only inside the `c4e` folder, so removed dashboard files disappear from the host without touching the portfolio.

While the static dashboard is being tested, the existing scan workflow can stay. After it writes `docs/opportunities.json`, it should also deploy that file to `/c4e`. Commits pushed by a workflow’s default token do not start another workflow, so the scan job should run the deploy step itself.

Once the backend is live, the scan writes to the database and stops committing `docs/opportunities.json`. This also ends the merge conflicts caused by scheduled scan commits.

### What not to do

- Do not keep a second copy of the site that you upload by hand.
- Do not commit user catalogs, passwords, or session data.
- Do not give the deploy key write access to the whole hosting account if a narrower key or path is available.

## Login

The Figma SUSI set already defines the flow:

1. Default: email, Continue, Google, Apple.
2. Existing account: email + password.
3. Unknown email: account-not-found error, with a path to create an account.
4. Sign up: username, email, password, Google, Apple.
5. Guest: view generalized results without personalizing them.

Implement that against the auth provider. Do not invent a second login UI.

Required provider setup:

- Email confirmation and password reset.
- Google OAuth client, with authorized origin `https://hurstfrye.com` and redirect URLs for `/c4e`.
- Apple Sign In, which needs an Apple Developer account, Services ID, and the same return URLs.
- Session cookies or tokens scoped to `hurstfrye.com`.

Guests can read the default catalog and the results matched to it. They cannot add sources, keywords, or exclusions.

Melinda’s current dashboard should become her signed-in account, not a public writeable page.

## Personalized results

Collect each source once. Match the results separately for each artist.

1. Crawl the broad sources in full, and run each unique targeted search once.
2. Store the raw opportunities in one shared corpus: title, URL, deadline, type, source, summary. Do not apply any artist’s exclusions at this stage.
3. On the server, match the corpus against each artist’s catalog, applying their keywords, exclusions, and fit terms.
4. Store the matches per artist. Recompute them after a crawl and whenever that artist edits their catalog.
5. The dashboard loads only that artist’s matches.
6. Keep status, mute, and follow-up dates on the account, not in `localStorage` alone.

This keeps Melinda’s results stable when another artist adds a keyword or exclusion. It also avoids running a full Chrome scan once per user.

If an artist adds a new source URL, show it in their list immediately. If that URL is already in the corpus, match its results right away. Otherwise queue it ahead of routine refreshes. An on-demand “Scan now” can stay admin-only at first, or become a limited per-user refresh of that artist’s own searches.

Guest results use the default catalog and the broad sources only.

## Scaling the crawl

As artists with other mediums and themes join, a crawl shaped like today’s would miss opportunities and get slower. Separate per-user scans would cost more, because they repeat the same fetches. The plan is to keep one shared corpus and split collection into a broad crawl and budgeted targeted searches.

### Limits of the current scanner

- **Each keyword triggers a fetch.** The scanner runs one Creative West / CaFE search in headless Chrome per keyword. With 40 keywords, a scan takes about 3.5 minutes. Twenty artists with 40 distinct keywords each would mean 800 searches, roughly an hour per run if time grows in proportion.
- **Several sources are fixed on photography and nature.** CallForEntries reads only photography pages, ArtConnect reads only photography and nature pages, and three of the five Artwork Archive pages use one category filter.
- **Custom sources return very little.** Each user-added URL produces at most one opportunity, so a listing page becomes a single card.
- **Web search is not contributing.** Queries go to DuckDuckGo’s HTML page, and none of the 983 opportunities stored on December 30, 2026 came from web search. More queries would make blocking more likely.
- **Exclusions run too early.** `c4e/run.py` and `c4e/digest.py` drop excluded items before they are stored or exported.

### 1. Collect broad sources in full

Crawl all open listings on the large aggregators, such as CaFE, Artwork Archive, and Artist Communities Alliance. Match keywords against the stored listings. Crawl cost then follows the number of listings, and adding a keyword costs almost nothing.

CaFE supplied 629 of the 983 stored opportunities, so this is the largest gain. First confirm that each site’s full listing can be paged through. Where it cannot, fall back to a small set of searches per medium or theme.

Store enough description text for matching to work across themes. Several parsers currently keep only a title or the first 400 characters.

### 2. Offer starter packs by medium and region

Keep only general sources in the boilerplate template. During onboarding, an artist picks packs such as ceramics, film, or the Midwest. Each pack adds curated sources, queries, and keywords, and fills in the `media` column, which is empty today.

Artists who pick the same pack share the same fetches. Melinda’s photography, ecology, and Pacific Northwest sources become the first packs.

### 3. Budget targeted searches

Custom queries and sources cover niche interests. Keep their cost bounded:

- Normalize and deduplicate queries and URLs, so each one is fetched once for all artists who use it.
- Start with a cap of about 5 custom queries and 10 custom sources per artist.
- Refresh niche searches every few days or weekly.
- Pause searches for artists who have been inactive for a while, and resume them when they return.
- Replace DuckDuckGo scraping with a paid search API.
- Improve custom-source parsing so a listing page can yield several opportunities.

### 4. Spread the work across the day

When the twice-daily run gets too long, replace it with a queue of small jobs, one per source or query. Each job records its next due time. A worker runs about once an hour and handles a fixed batch, taking new jobs first and then the most overdue. Fetch different sites in parallel and keep a polite pace within each site.

GitHub Actions can run this worker at first. Its scheduled runs are often delayed, so move the worker to a small hosted service if timing or volume starts to matter.

### 5. Match on the server

Apply exclusions and scoring per artist after collection. Use Postgres full-text search to narrow candidates before scoring, so each artist’s matching does not scan the whole corpus.

### Safeguards

- Reject custom URLs that point to private or internal network addresses, and recheck redirects.
- Keep artists’ queries and custom URLs out of Actions logs. `bubbafrye/C4E` is a public repo.
- Show results found only through a private query or source only to the artists who use it.
- Record run time, failures, and new listings per source, so slow or unproductive sources are easy to spot.

### When to build what

For the first handful of artists, build the broad crawl and a few starter packs, deduplicate fetches, and apply exclusions per artist. Keep the twice-daily schedule. Add the queue once runs get long or new sources take too long to appear.

## Data-driven catalogs

Keep a CSV in git as the **boilerplate template**, using the current columns:

```text
media, keywords, exclusion, sources, queries
```

That file is the starter set, not the live database. It holds only general sources. Medium- and region-specific entries live in starter packs, also kept in git.

On first sign-in:

1. Create a user profile.
2. Clone the template rows into that user’s catalog.
3. Optionally run onboarding questions for medium, themes, location, and opportunity types.
4. Append the chosen starter packs and any entries derived from those answers to the cloned catalog.

After that, Sources / Queries / Keywords / Exclude read and write only that user’s rows.

Melinda’s current `search.csv` should be copied onto her account so her sources and terms survive the move. Later template changes should not overwrite an existing user’s catalog unless they choose to import new defaults.

CSV can remain an export format. Live add and remove should go to the database so two people cannot overwrite each other.

Suggested tables:

| Table | Purpose |
|---|---|
| `profiles` | Account id, display name, onboarding answers |
| `catalog_items` | One row per user value: `user_id`, `kind` (`media` / `keywords` / `exclusion` / `sources` / `queries`), `value` |
| `opportunity_status` | Per-user card status and follow-up date |
| `opportunities` | Shared scan corpus |
| `crawl_jobs` | One row per unique source or query, with its refresh interval, next due time, and last result |
| `crawl_job_results` | Which opportunities each job found, used to decide who can see them |
| `user_matches` | Per-user matched opportunities with score and reasons |

Row-level security: a signed-in user can read and write only their own `catalog_items` and `opportunity_status`, and can read only their own `user_matches` and the opportunities behind them. Only the server writes to `opportunities`, `crawl_jobs`, `crawl_job_results`, and `user_matches`. Guests can read the guest results and cannot write.

## What has to change in this repo

These are the code moves the host plan depends on. They are not done yet.

1. Split `search.csv` into a general template, starter packs, and Melinda’s own catalog.
2. Move Melinda-specific scoring terms out of `score.py` and `config.json` onto a profile.
3. Replace local `serve.py` writes with authenticated API/database writes.
4. Point Scan Now at the shared scan job, or hide it for non-admin users.
5. Add the SUSI login screens and a guest path.
6. Add the deploy workflow and host secrets.
7. Serve the dashboard from `/c4e` with the same relative asset paths.
8. Replace per-keyword CaFE searches and fixed photography pages in `c4e/sources.py` with broad and pack-driven collection.
9. Move exclusions out of `c4e/run.py` and `c4e/digest.py` into per-user matching.
10. Have the scan write to the database and stop committing scan results.

The local Python server can remain the development scan tool.

## Rollout order

1. Confirm host SSH/SFTP, document root, and that `public_html/c4e/` can be created without changing the portfolio.
2. Add the deploy Action and publish the current static dashboard to `https://hurstfrye.com/c4e`. This proves the single-commit path before auth exists.
3. Test whether the large aggregators can be crawled in full, since that decides how collection is built.
4. Stand up auth and the empty user tables.
5. Build the Figma login flow, including guest.
6. Clone the template catalog on signup and point the Sources modal at the signed-in user.
7. Move statuses and follow-up dates onto the account.
8. Change the twice-daily scan to collect broadly, deduplicate fetches, write to the database, and match per catalog on the server.
9. Create Melinda’s account from the current catalog and confirm her results still match.
10. Add starter packs for the first few mediums and regions, plus caps and safeguards for custom searches.
11. Open signup to a small group of other artists.
12. Add the crawl queue when run times or wait times call for it.

## Decisions to confirm before building

- Which mediums and regions should get starter packs first?
- Are caps of about 5 custom queries and 10 custom sources per artist reasonable?
- Is a paid search API acceptable, and what monthly budget should it have?
- Should guests see the broad feed recommended here, or Melinda’s current default results?
- Should GitHub Pages stay up as a public snapshot after `/c4e` is live?
- Which auth provider do you want? Supabase is the recommended default.
- Do you have, or want, an Apple Developer account for Sign in with Apple?

## What this plan does not require

- Manual FTP after each commit.
- Running the Chrome scanner on shared hosting.
- A separate full scan for every artist.
- A separate repository for the personal site.
- Putting private user data in GitHub Pages or in the public CSV.
