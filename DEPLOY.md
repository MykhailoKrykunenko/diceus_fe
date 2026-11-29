# Deploying to Azure

The back end (`../diceus`) and the front end (this repository) deploy to the resources created once by
`../diceus/infra/setup-azure.ps1`:

| Resource                | What runs there                                               |
| ----------------------- | ------------------------------------------------------------- |
| App Service (B1, Linux) | the .NET 9 API, `https://<prefix>-api….azurewebsites.net`     |
| Azure SQL (Basic)       | the database; migrations are applied by the back-end pipeline |
| Storage account         | claim documents (`claim-documents` container)                 |
| Key Vault               | SQL and JWT secrets                                           |
| Static Web App (Free)   | this Angular app; its URL is already in the API's CORS list   |

## 1. Prerequisites

- Azure subscription where you are Owner (the script assigns a role), Azure CLI (`az login` done).
- GitHub CLI (`gh auth login` done) — optional; without it the script prints the values to add by hand.
- Two GitHub repositories, e.g. `<owner>/diceus-claims` (back end) and `<owner>/diceus-claims-web` (front end).

## 2. Push both repositories

```powershell
cd D:\sites\diceus
git remote add origin https://github.com/<owner>/diceus-claims.git
git push -u origin main

cd D:\sites\diceus-fe
git branch -M main
git remote add origin https://github.com/<owner>/diceus-claims-web.git
git push -u origin main
```

Pushing before the Azure setup is fine: the front-end workflow then fails at "Point the build at the API" until
step 4 is done; re-run it afterwards.

## 3. Create the Azure resources (once)

```powershell
cd D:\sites\diceus
./infra/setup-azure.ps1 -SubscriptionId <subscription-guid> -ResourceGroup rg-diceus-claims `
  -NamePrefix diceus-claims -GitHubRepo <owner>/diceus-claims
```

It deploys `infra/main.bicep`, creates the GitHub Actions identity (OIDC) and sets the back-end repository
variables and secrets. Note the printed **API URL** and **Front end URL**.

## 4. Configure the front-end repository

```powershell
$swa   = az staticwebapp list -g rg-diceus-claims --query "[0].name" -o tsv
$token = az staticwebapp secrets list --name $swa --query properties.apiKey -o tsv
$api   = "https://" + (az webapp list -g rg-diceus-claims --query "[0].defaultHostName" -o tsv)

gh secret   set AZURE_STATIC_WEB_APPS_API_TOKEN --repo <owner>/diceus-claims-web --body $token
gh variable set API_BASE_URL                    --repo <owner>/diceus-claims-web --body $api
```

Without the GitHub CLI: Settings → Secrets and variables → Actions in the front-end repository.

## 5. Deploy

1. **Back end:** in `diceus-claims` run _Deploy backend to Azure_ (Actions tab), or push to `main`
   (CI runs first, then the deploy). It applies the migrations, deploys the API and checks `/health`.
2. **Front end:** in `diceus-claims-web` run _CI and deploy front end_, or push to `main`. It runs
   `npm run check`, builds, writes `config.json` with `API_BASE_URL`, uploads to the Static Web App and
   checks the API's `/health`.

## 6. Check

- `https://<front end URL>` opens the claims list; the user menu switches roles (mock sign-in).
- `https://<API URL>/swagger` answers; `https://<API URL>/health` returns `Healthy`.
- Log a claim, upload a document and download it (the link is a SAS URL to the storage account).

## How the front end finds the API

`public/config.json` is read before the app starts (`src/main.ts`). Locally it is `{ "apiBaseUrl": "" }`, so
calls go to `/api` and the dev server proxies them to `localhost:5050`. The pipeline overwrites it with the App
Service URL, so the same build can point at any API without rebuilding. `staticwebapp.config.json` gives deep
links (`/claims/<id>?tab=audit`) the SPA fallback and keeps `config.json` / `index.html` out of caches.

## Troubleshooting

- **CORS errors in the browser:** the API allows the Static Web App's default host name
  (`Cors__Origins__0` in `main.bicep`). A custom domain must be added there as well.
- **Downloads open in place instead of saving:** the browser could not fetch the SAS link (no CORS on the
  storage account); add a CORS rule for the front-end origin on the Blob service, or leave it — the link
  fallback still works.
- **401 after redeploying the API with a new JWT key:** reload the page; the app signs in again.
