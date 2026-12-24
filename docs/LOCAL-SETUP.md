# Run YIDO on your own computer

For someone who has never run the project before. It takes about 30 minutes, most of it downloads.
Everything runs locally: no Azure, Stripe or email account is needed.

## 1. What to install (Windows 10 or 11)

| Program | Version | Used for |
|---|---|---|
| Git | any recent | Downloading the code |
| .NET SDK | 10.0 | The server (API) |
| Node.js | 22 LTS (20.9 is the minimum) | The website |
| SQL Server Express LocalDB | 2019 or newer | The database |

Open **PowerShell** and run these one at a time:

```powershell
winget install Git.Git
```

```powershell
winget install Microsoft.DotNet.SDK.10
```

```powershell
winget install OpenJS.NodeJS.22
```

LocalDB: download **SQL Server Express** from https://www.microsoft.com/sql-server/sql-server-downloads,
choose **Download Media**, then **LocalDB**, and run the installer. If Visual Studio is installed with
the "Data storage and processing" workload, LocalDB is already there.

Close PowerShell, open it again and check:

```powershell
git --version
```

```powershell
dotnet --list-sdks
```

```powershell
node -v
```

```powershell
sqllocaldb info
```

You should see a `10.0.x` SDK, Node `v22`, and `MSSQLLocalDB`. If `MSSQLLocalDB` is missing, create it
with `sqllocaldb create MSSQLLocalDB`.

Nice to have: Visual Studio Code, or Visual Studio 2026 for the C# code.

## 2. Get the code

```powershell
git clone https://github.com/dimitrisTriantafyllidis/yido-app.git
```

```powershell
cd yido-app
```

## 3. Start it

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1
```

Three windows open: the website, the API and a local inbox. The first start downloads packages, creates
the database (`InvitationPlatform`) and fills it with sample data, so give it a few minutes.
To stop, close the three windows.

| Address | What it is |
|---|---|
| http://localhost:3000 | Website |
| http://localhost:3000/demo | Sample invitations, no account needed |
| http://localhost:8025 | Inbox: every email the app sends lands here, nothing goes out |
| http://localhost:5000/swagger | API documentation |

### Test accounts (local only)

| Role | Email | Password |
|---|---|---|
| Customer | maria@example.com | Demo123! |
| Admin | admin@yido.gr | Admin123! |

If you sign up with a new account, open the confirmation email at http://localhost:8025 first.
Payments are simulated locally, so buying a package costs nothing.

## 4. Get the latest changes

Close the three windows, then:

```powershell
git pull
```

```powershell
npm --prefix src\InvitationPlatform.Web ci
```

Start again with the command from step 3. Database changes are applied automatically.

## 5. Working on the code

- **Never push to `master` directly**: every push to `master` deploys to the staging site. Make a branch
  (`git switch -c my-change`) and open a pull request.
- Server tests: `dotnet test`
- Website checks, from `src\InvitationPlatform.Web`: `npm run lint` and `npm run build`
- Full browser tests: `npm run test:e2e`. Stop the app first. They use Microsoft Edge and their own database.
- Project overview and rules: `CLAUDE.md`. Open work: `docs/PRODUCTION-BACKLOG.md`.

## 6. If something goes wrong

| Problem | What to do |
|---|---|
| "Port 3000 is already in use" | YIDO or another program is running. Close it, or find it with `Get-NetTCPConnection -LocalPort 3000` |
| API window: cannot connect to `(localdb)\MSSQLLocalDB` | Run `sqllocaldb start MSSQLLocalDB` and start again |
| API window: `NETSDK1045` or "does not support targeting .NET 10.0" | The .NET 10 SDK is missing. Repeat step 1 |
| Website loads, but sign-in says it cannot connect | The API is still starting or has stopped. Look at its window |
| Website build: "Cannot find module" inside `.next` | Delete the folder `src\InvitationPlatform.Web\.next` and try again |
| You want to start with fresh sample data | Stop the app, run `dotnet tool install --global dotnet-ef --version 10.*` once, then `dotnet ef database drop --project src/InvitationPlatform.Infrastructure --startup-project src/InvitationPlatform.Api`. This deletes the local database. The next start creates it again |

## Mac or Linux

LocalDB exists only on Windows. Install Git, the .NET 10 SDK, Node.js 22 and Docker, then run each block in
its own terminal, from the `yido-app` folder. This route has not been tested yet.

```bash
docker compose up sqlserver mailpit
```

```bash
export ConnectionStrings__DefaultConnection="Server=localhost,1433;Database=InvitationPlatform;User Id=sa;Password=Your_strong_Password123;TrustServerCertificate=True"
dotnet run --project src/InvitationPlatform.Api --urls http://localhost:5000
```

```bash
npm --prefix src/InvitationPlatform.Web ci
npm --prefix src/InvitationPlatform.Web run dev
```

On a Mac, port 5000 may be taken by AirPlay Receiver. Turn it off in System Settings, under AirDrop & Handoff.
