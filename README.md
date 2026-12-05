# Smart Campus visitor portal

## Run locally on Windows

1. Install Node.js 20 or newer.
2. Open this project folder in VS Code.
3. In File Explorer or VS Code, run `run-local.cmd`, or in a PowerShell terminal in this folder run `./run-local.ps1`.
4. The first time only, choose an administrator username and a strong password of at least 14 characters. The launcher saves the username and a salted password hash in the Git-ignored `data/admin-auth.json`; later starts reuse that login and do not prompt again. Keep the password somewhere safe.
5. Open the visitor page printed in the terminal. Staff workspace is at `http://127.0.0.1:<port>/staff-login.html` (admin page: `/admin.html`). The script chooses an available port from 8080 to 8090.

## Separate accounts

- **Visitors:** Open `/visitor.html`, create an account with an email and password, then sign in to request a pass. Visitors choose an active employee host or the administrator. Their host receives an in-app approval notice. Approved passes display a QR code.
- **Administrator:** Sign in at `/staff-login.html` with the username and password chosen during first-time setup. The browser still asks for the password when you sign in; it is not re-entered in the terminal at each server start.
- **Security and employee accounts:** An administrator creates them in Staff accounts. Employees and security staff can approve requests addressed to them. Security staff can also use the scanner and manage entry/exit. Visitors cannot sign in to staff pages.

The QR camera scanner needs camera permission and a secure browser context. `localhost`/`127.0.0.1` is treated as a secure local context by modern browsers. If camera scanning is unavailable, use the scanner's manual pass-code field.

## Features

Visitor registration and sign-in; host selection and approval; time-bound, zone-scoped QR passes; role-restricted staff workspace; gate entry/exit; an equipment inventory with QR tags, holder, zone, expected return, and return ledger; live visitor, asset, and security dashboard; alerts and audit history; reports and CSV export. Host and visitor notifications appear inside the website. Email and SMS delivery are not configured.

## Data and deployment limits

Passes, user accounts, notifications, alerts, and audit events are stored in `data/passes.json`, outside the public web folder. That folder is ignored by Git; keep secure backups and do not share the file. Sessions, login rate limits, and repeated-scan tracking are held in memory and reset on restart. This is a local/demo setup, not ready to expose directly to the internet. A real deployment needs a managed database, shared session/rate-limit storage, HTTPS through a trusted reverse proxy, monitored backups, email/SMS integration if required, and an independent security review. See [SECURITY.md](SECURITY.md).

## Accounts, devices, and pass codes

- Each visitor pass receives a separate cryptographically random 256-bit QR token. A pass QR is stable for that visit and cannot be used before approval or outside its valid time. During the valid visit window, staff can record repeated exit and re-entry cycles with the same pass; the audit history records each scan.
- The same account can have up to five concurrent device sessions. Sessions are independent, so signing out one device does not sign out the others. Sessions expire after 30 minutes without activity. A session cookie can remain in the browser for up to one day, but the server invalidates an idle session after 30 minutes.
- Sign-in and sign-out times are recorded in audit events; sign-out entries include the session duration. The page also shows the current session start time.
- Sign-in attempts are rate limited by IP and a hashed account identifier (eight attempts per five minutes). Visitor registration is limited to 20 attempts per IP per hour and five per email per hour, pass requests to ten per visitor per hour, and staff API traffic to 240 requests per user per minute.

### Access from another device on your private network

Loopback is the default. For a temporary demo on a trusted private Wi-Fi network, open PowerShell in this folder and run:

```powershell
$env:LAN_ACCESS = '1'
.\run-local.ps1
```

Use the Trusted-LAN URL printed by the script on the other device. This demo LAN mode uses unencrypted HTTP; use it only on a trusted network and do not enter a password you also use elsewhere. Mobile camera scanning requires HTTPS, so use manual pass-code entry in LAN mode unless you configure a trusted HTTPS setup. Clear the setting with `$env:LAN_ACCESS = '0'` to return to loopback-only access.


If you reach the network registration limit while testing, use the existing account's sign-in tab if it was already created. The limit is in memory and resets when the server restarts. Use a different email only when creating a genuinely separate visitor account.

Visitor requests now offer campus employees and security staff as hosts, plus the administrator. Additional host options appear when an administrator creates active staff accounts. Purpose choices cover meetings, interviews, campus tours, academic and admissions visits, parent meetings, events, deliveries, maintenance, and vendors. Visit lengths start at 30 minutes and can be selected in 30-minute increments up to 12 hours.




## Visitor zones and lab equipment demo

An administrator can add access zones and tagged equipment in the **Equipment & labs** page. Each asset receives a private QR tag that can be printed from its inventory row. Assets begin at their registered zone. Visitor requests can include multiple zones; host approval grants the Main Gate and every requested zone. Security checkpoint scans record the visitor's last verified zone and add a timestamped location event to the audit history. The optional visitor GPS monitor is separate and requires visitor permission; it is not a substitute for an installed access-control checkpoint.

For a visitor equipment checkout, security scans the visitor pass using **Verify visitor for equipment**, switches to **Equipment checkout**, then scans the asset QR and sets the expected return time. An employee can scan an asset QR to check equipment out to their own staff account. Returns require a scan at the asset's registered zone. Scanning an asset at the Main Gate denies removal unless it has a valid checkout, a good condition, and a current linked visitor pass where applicable; successful exit scans are recorded. Security and administrators can mark equipment damaged, lost, or in maintenance; those states block checkout and create alerts. The ledger highlights available equipment unused for at least 30 days. Overdue items and wrong-zone equipment attempts also appear in the alert feed and movement ledger. These controls rely on scanning the tag at each lab exit and zone checkpoint; without a scanner there, the website cannot observe an unscanned physical movement. NFC reading is available in browsers with Web NFC support when the NFC tag stores the same text token; QR and manual-code simulation remain the portable demo options.

## Visitor pass codes

Each request receives a readable reference code in the form `PASS-YYYY-XXXX-XXXX-XXXX-XXXX` (older `SC-...` codes remain accepted). Visitors can copy this code and staff can find it in the visitor register search. Staff can enter the pass code manually at a checkpoint; the QR retains a separate random 256-bit token. A pending request QR is issued for identification and tracking only; gate scanners still deny entry until approval and check-in.

## GPS lab path and component monitor

The staff workspace includes **Live GPS path & component monitor**. Visitors can choose optional location consent while booking; only then will the page attempt GPS automatically during the booked slot. Sharing is foreground-only; leaving the page or pressing Stop ends it. Staff GPS can only be shared for the signed-in staff account. The browser submits points while sharing is active, and the server compares each point to the selected lab geofence using Haversine distance. The map and step list show coordinates, accuracy, source, and time. GPS updates are limited to 30 per user per minute and at most 50,000 trail points are kept in the JSON store. A denied or unavailable GPS signal does not create fake live points; clearly marked simulation controls are available.

The monitor has simulated inside/outside steps and component detections for a demo. Seed components include sensors, microcontrollers, test instruments, a thermal camera, soldering station, 3D printer, and robotics equipment. Visit purposes also include research, lab demonstrations, equipment installation, training, student projects, IT support, and inspections. When a component assigned to a tracked person is reported outside its lab geofence, the server marks it `EXITED_LAB`, records an audit event and critical alert, and sends an in-app notification to administrators. This is detection and alerting; software cannot physically stop someone. Real component detection requires connected RFID/NFC/BLE or other suitable sensors, and physical access control must be integrated separately. Browser geolocation depends on device permission and a secure browser context such as localhost/HTTPS.

The seeded geofence uses sample coordinates. An administrator must add a geofence using the actual approved lab coordinates and radius before using live GPS. Geofence and component records, trails, events, notifications, and alerts live in the existing private JSON store; this feature does not add a relational database. `POST /api/tracking/gps`, `GET /api/tracking/path/:passToken`, `POST /api/components/detect`, `GET /api/tracking/zones`, `POST /api/tracking/zones`, and `GET /api/components` are authenticated API routes. Visitor sessions can only read their own pass trail and send GPS from their own account; staff access follows their roles and host permissions.
