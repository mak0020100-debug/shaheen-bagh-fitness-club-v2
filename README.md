# ELEX GYM — Node.js + SQLite

Business website and gym administration prototype for:
**ELEX GYM, F-C/16 Shaheen Bagh, New Delhi, Delhi 110025**

## Requirements
- Node.js 22.5+ (uses the built-in `node:sqlite` module)
- Windows, macOS or Linux

## Run locally
```bash
npm start
```
Open http://127.0.0.1:3000

No external npm packages are required. Gallery uploads accept JPG/PNG/WEBP photos and MP4/WEBM videos; upload errors are shown in the admin workspace. The server binds to `0.0.0.0` for Render deployment and uses `process.env.PORT` when provided.

## Demo accounts
- Admin: `owner@shaheenfitness.local` / `ChangeMe123!`
- Customer: `customer@shaheenfitness.local` / `Customer123!`
Change demo credentials before using real customer information.

## Included
- ELEX GYM logo and business address branding
- Public membership, store, offers, contact and media gallery sections
- Admin product, plan, offer, order, enquiry and shift management
- Existing-member register with joining date, plan/fee, last payment, next payment date, outstanding amount and status
- Member KPIs: active managed members, due/overdue members and total outstanding dues; drill-down filters
- Payment recording and per-member payment history
- Admin photo/video gallery upload and hide controls (images up to 8 MB, videos up to 35 MB); upload form stays inside the admin workspace, and uploaded active media is served by the public gallery API
- SQLite database auto-created at `db/shaheen_fitness.sqlite`; uploaded media saved in `uploads/`

## Important deployment notes
This is an application prototype, not yet hardened for production. Render needs a persistent disk mounted at `/opt/render/project/src/db` and `/opt/render/project/src/uploads` to retain SQLite data and uploaded media across deploys/restarts. Without persistent storage, data and uploaded files on the service filesystem may be lost. Back up the SQLite database regularly.

The store checkout remains a demo pay-on-pickup flow; no live payment gateway, automated SMS/WhatsApp reminders, cloud media storage or member self-service billing is included.


## V3 management workspace updates
- Full-screen responsive admin workspace when opened with `/?admin=1`.
- Receptionist role support: owner/admin can create receptionist accounts from Staff & Roles.
- Receptionist backend access is restricted to member register/payment routes, shifts and a limited dashboard; revenue, orders, products, gallery, website settings and staff APIs are denied.
- Website & Social settings let the owner update Instagram, Facebook and YouTube URLs, homepage heading/subheading and hero image/video URL.
- Homepage hero video is muted, autoplay, looping and inline; use a publicly reachable MP4/WebM URL.
- Existing database and uploads folders must be preserved when updating an existing installation.

Note: This is an incremental prototype update, not a complete GymOS replacement. It does not yet include POS, trainer/class scheduling, or a separate attendance module. Configure persistent storage before production use.
