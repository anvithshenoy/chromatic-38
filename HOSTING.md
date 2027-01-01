# Hosting the scanner

The website runs on Vercel. The scanner needs its own home, because it opens real web pages in a real browser. These steps put it on Google Cloud Run. No experience is needed, and nothing has to be installed on your computer.

Until this is done, the rest of the site works and the Scanner page says scanning is not switched on.

## Before you start

You need:

- a Google account
- a payment card, which Google asks for even if you only use the free allowance
- this project on GitHub, including `scripts/deploy-scanner.sh`

**What it costs.** There is no subscription. Google gives a free allowance every month, which covers about 25 hours of actual scanning. Stored builds and data sent outside North America may add a small charge. Check the [current prices](https://cloud.google.com/run/pricing).

**What limits the cost.** One copy runs at most, none runs while nobody is scanning, and all visitors together get 200 scans or previews a day. The count is kept in memory, so it starts again when the scanner restarts. Non-stop abuse could still cost about $4.60 a day.

**Downtime.** A new version takes over only when it is ready. The scanner sleeps when unused, so the first scan after a quiet spell is slower.

## 1. Create a Google Cloud project

1. Open <https://console.cloud.google.com> and sign in.
2. Start the free trial and add your card. You are not charged during the trial.
3. Open the project menu at the top, choose **New project**, name it and create it.
4. Copy the **project ID**. It can differ from the name, for example `my-scanner-471203`.

## 2. Set a budget

Open **Billing**, then **Budgets & alerts**, then **Create budget**. Google offers two kinds:

- **Alerts only** sends you an email and never stops anything.
- **Spend cap enforcement** pauses the scanner when the amount is reached, until the next month or until you lift it. It is not instant, so the bill can go a little over.

For a spend cap, choose this project and Cloud Run, and set the amount to about **10 US dollars** in your account's currency. **Never set it to 0.** Google counts the cap at list price, before credits, so even free use can reach it. The whole free allowance is worth about 5 dollars at list price.

See Google's page on [spend caps](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps).

## 3. Publish the scanner

1. Press **Activate Cloud Shell** (`>_`, top right). A terminal opens in the page.
2. Paste this, with your own project ID in the last line:

   ```bash
   git clone -b creative-workspace https://github.com/anvithshenoy/chromatic-38.git
   cd chromatic-38
   bash scripts/deploy-scanner.sh YOUR_PROJECT_ID
   ```

   Once the work is merged, leave out `-b creative-workspace`.
3. If Google asks you to authorise Cloud Shell, accept.
4. Wait a few minutes. The script finishes with a real test scan, then prints **It works** and an address ending in `.run.app`. Copy the address.

## 4. Connect the website

1. Replace everything in `vercel.json` with this, using your own address:

   ```json
   {
     "rewrites": [
       { "source": "/api/:path*", "destination": "https://YOUR-SCANNER.run.app/api/:path*" },
       { "source": "/((?!api/).*)", "destination": "/index.html" }
     ]
   }
   ```

   Keep the `/api` line first, and do not put a `/` straight after `.run.app` other than the one shown.
2. Commit and push it. The live site changes when this reaches the branch Vercel publishes, normally `main`.

## 5. Check it

Open `/scanner` on your site and scan `example.com`. Colours should appear. Then open a preview of a site and try changing a colour.

## Later

**Publish a new version.** In Cloud Shell:

```bash
cd ~/chromatic-38
git pull
bash scripts/deploy-scanner.sh YOUR_PROJECT_ID
```

**When the trial ends.** The trial lasts 90 days or until its credit runs out. Google then stops the scanner unless you upgrade to a paid account. You keep the monthly free allowance after upgrading, and are charged for anything above it.

**Turn it off.** This removes the scanner and stops its running costs:

```bash
gcloud run services delete chromatic-scanner --region us-central1 --project YOUR_PROJECT_ID
```

To remove everything, including stored builds, delete the project in Google Cloud. That also deletes anything else you put in it.

## If something goes wrong

| What you see | What to do |
|---|---|
| A message about billing | Open **Billing** and link the project to your billing account, then run the script again. |
| `PERMISSION_DENIED` or "project not found" | Check that you used the project ID, not the name, and are signed in to the right account. |
| Scanning worked, then every scan fails with error 500 or 503 | Google may have paused it. Look for "Billing disabled" in the log. If a spend cap was reached, open the budget, choose **Lift spend cap**, then raise the amount. It can take up to an hour to recover. Publishing again does not help. |
| The build fails at first | New permissions can take a few minutes. The script tries twice; you can safely run it again. |
| "the test scan failed" | Run the log command the script prints, and read the last lines. |
| The site still says scanning is not switched on | Check that `vercel.json` has the `/api` line first and that Vercel has published the change. |
| "The scanner has reached its limit for today" | Wait until tomorrow (the day changes at midnight UTC), or raise `SCANS_PER_DAY` in `scripts/deploy-scanner.sh` and run it again. |
| The first scan is slow | This is normal after a quiet spell. |

Do not fix a failed scan by turning off Chromium's sandbox. It protects the scanner from the pages it opens.

## Using another host

Run **one** instance of the `Dockerfile` with 2 GB of memory. Previews live in its memory, so a second instance would lose them.

- Chromium's sandbox must stay on. It needs unprivileged user namespaces (for Docker, a seccomp profile that permits them).
- Set `TRUSTED_PROXIES` to the number of proxies that add to `X-Forwarded-For`: 2 for Vercel plus the host's own. Limits then count visitors rather than the proxy. Someone who calls the container directly can forge that header; the daily limit still holds.
- Set `SCANS_PER_DAY` if the host charges by use. The default is 1000.
