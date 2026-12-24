# Procura

Procura is an internal application for laboratory and technical service teams to manage purchase orders, customer quotations and shipments.

## Phase 7 — Purchase Order Backend

The frontend provides horizontal navigation, a responsive module launcher, a purchase order workspace with editable demo drafts, temporary quotation and shipment pages, a keyboard guide at `/help` and a fallback for unknown paths. The Express API provides MySQL-backed authentication, session management, purchase order processing and permission checks. The frontend continues to use the fictional purchase order service until Phase 8.

## Frontend installation

Use Node.js 24 LTS and npm 11. From the repository root, run

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. No environment variables are required.

## Frontend stack

React and strict TypeScript run with Vite. React Router handles navigation. Tailwind CSS uses Silver and Slate tokens in `src/styles/theme.css`. Icons come from Lucide React. ESLint and Prettier handle code quality and formatting.

## Commands

Run these from `frontend/`.

| Command | Purpose |
| --- | --- |
| npm run dev | Start the development server |
| npm run typecheck | Check TypeScript without emitting files |
| npm test | Run the purchase order unit tests |
| npm run lint | Run ESLint |
| npm audit | Check the locked dependency tree for known vulnerabilities |
| npm run format:check | Check formatting |
| npm run format | Apply Prettier |
| npm run build | Check types and build into dist/ |
| npm run preview | Serve the existing production build locally |

## Structure

- `AGENTS.md` contains the specification and roadmap.
- `frontend/src/app/` contains route definitions and navigation configuration.
- `frontend/src/components/` contains the shared shell and temporary page.
- `frontend/src/styles/` contains theme tokens and base styles.
- `frontend/src/features/` contains the homepage and future modules.
- `backend/` contains the Node API, Prisma schema, migrations and automated tests.
- `docs/openapi.yaml` describes the HTTP endpoints.

Git omits empty directories. Create them as needed after cloning. A production host must serve index.html for direct requests to client routes.

Procura follows a modular monolith architecture. The current frontend shares one navigation configuration between the shell and router. Keep module-specific UI in its feature folder and reusable UI in components. The backend separates HTTP routes, middleware, configuration and authentication services.

The launcher uses fictional company details from `frontend/src/app/config/company.ts`. Administration settings, the product register and authenticated sessions are pending. Product List and Sign Out remain disabled until their services are available.

## Backend installation

Use Node.js 24.14 or newer within 24.x, npm 11 and MySQL. Commands below run in `backend/`. The frontend can still be started independently.

1. Provision separate empty schemas named `procura_development` and `procura_test` on a local MySQL server. Give each schema its own migration account with schema DDL privileges and application account with SELECT, INSERT, UPDATE and DELETE on that schema. Use UTF-8 and UTC. Never point tests at development or production data.
2. For a fresh checkout, create `.env` and `.env.test` from `.env.example`. Use the corresponding database URLs, URL-encoded credentials, independent SESSION_SECRET and SEED_PASSWORD values, and NODE_ENV set to development or test respectively. Generate each secret separately with `openssl rand -hex 32`. Keep those files private. With MySQL caching SHA-2 authentication, configure TLS or supply a trusted server public key path using `?cachingRsaPublicKey=/path/to/public_key.pem` on the application URL.
3. Install, generate the Prisma client, apply committed migrations and seed fictional accounts.

```sh
npm ci
npm run generate
npm run migrate
npm run seed
npm run dev
```

The API listens on loopback port 3001 by default. Check `http://127.0.0.1:3001/api/v1/ready` for database availability. For browser requests use the same hostname for frontend and API, for example localhost on ports 5173 and 3001. The existing local setup in this workspace uses an isolated MySQL instance on port 33316. If stopped, start it from `backend/` with `/usr/local/mysql/bin/mysqld --defaults-file="$PWD/.local/server.cnf" --daemonize`. To stop just this instance use `/usr/local/mysql/bin/mysqladmin --defaults-file="$PWD/.local/admin.cnf" shutdown`. These machine-specific configuration files are ignored by Git.

### API sign-in and authorization

See [OpenAPI](docs/openapi.yaml). Use GET /api/v1/auth/csrf with cookies enabled. Send its csrfToken as X-CSRF-Token and the configured Origin on POST /api/v1/auth/login with JSON username and password. Keep the new session cookie and use the replacement token returned by login for logout. Authenticated requests reload active status, department, session version and permissions. Session cookies expire after 30 idle minutes and access ends after eight hours. Production expects HTTPS termination on a trusted loopback proxy, a secure database connection and separately managed secrets. This prototype has process-local rate limits.

The local development seed creates DEMO01 through DEMO10. Each uses the local SEED_PASSWORD with a separate Argon2id hash. DEMO01 has employee access and DEMO10 can read the user directory. Re-running the seed preserves existing users and passwords. Never use demo accounts or seed credentials in production. Authentication events are recorded without passwords or session tokens.

### Backend checks

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run migrate:test
npm run seed:test
npm run test:integration
npm run build
npm start
```

The integration script uses Supertest and the isolated local test database. It creates sessions, fictional purchase orders, receipts and audit events without resetting records. Each run advances only the test PO sequence. Run `npm audit` when changing packages. The npm overrides for effect and mysql2 keep Prisma 7 tooling on patched transitive releases.

## Purchase order demo

Open `/purchase-orders` to browse 100 fictional orders as DEMO01. My New includes only this user's drafts. The selected status and filters are stored in the URL. Orders default to ascending PO number across all pages. Order lines default to ascending line number. Click a column heading to change the sort direction. Sorting, search and pagination run locally. The typed mock service in `src/features/purchase-orders/mockOrders.ts` is the only data source. No production API or real files are connected.

Use the arrow keys on a selected row to move between orders. Enter opens the order dialog. Drag panel dividers or column edges to resize them. With a column header focused, use Alt and Left or Right to resize. Options provides column visibility and layout reset. Layout preferences are stored in this browser. File and printing controls are reserved for later phases.

### Drafts and pricing

Use New Order, Copy to New or an order number to open the dialog. Only My New drafts can be edited. Save with Ctrl+S or use Save and Close. Escape closes the dialog with a prompt for unsaved changes. Copies start in My New after the first save and require delivery date and price review.

Use fictional data only. Demo orders, including internal notes, history and receipts, persist in this browser's local storage under `procura.demo.drafts.v1`. These records and numbers are local to one browser profile. They have no production authorization, concurrency guarantees or database backing.

React Hook Form manages fields and order lines. The demonstration catalogue quotes numeric prices in the selected order currency. Changing currency relabels unit prices, so review them before saving. Decimal.js rounds each discounted line to two places before summing. The NOK preview uses fixed fictional rates dated 01.12.2026. The separate backend calculates authoritative amounts and assigns permanent references for API-created orders.

### Simulated workflow

Use the Demo user selector on the menu bar. Reloading resets the actor to DEMO01. Every simulated user has employee permissions to create orders, edit and submit their own drafts, cancel their own drafts or pending orders, reactivate their own cancelled orders and receive their own approved orders. My New always shows the selected user's drafts. Other status lists are shared across demo departments.

1. As DEMO01, open a draft and select Submit for Approval. Select a registered supplier, enter the required order information and include at least one valid line. Investments need a CAR reference.
2. Switch to DEMO02 or DEMO04 to approve another user's pending order. Use Actions → Return for Correction to send it back with a reason.
3. Switch to DEMO08 (Logistics). In Order Lines, check the items delivered and choose Receive Item. Adjust each selected quantity before confirming. Receive Entire Order always includes every outstanding line. Partial receipts leave the order approved. The last receipt moves it to Received.
4. Switch to DEMO03 (Purchasing Manager) to reverse all or part of an original receipt with a reason. The order returns to Approved. This role may also cancel pending or approved orders without active receipts and reactivate cancelled orders.
5. Expand Order history in the summary to inspect actions, quantities and reasons. Filters remain active across transitions. Clear My Orders when reviewing another user's orders.

The role selector simulates permissions for development only. All state is local and editable outside the application. Production authorization, department restrictions and transactional persistence require the backend.

### Working with selected items

Check one or more rows in Order Lines, then choose the action. The dialog lists eligible items and identifies how many selected rows were excluded. Review the checked entries before confirming. Closing the dialog leaves the table selection intact.

- **Reverse Receipt** lets DEMO03 select received lines on Approved and Received orders. Each original receipt for a selected line starts checked. Clear any receipts to keep, adjust the quantities and enter a reason. The batch succeeds or fails together.
- **Comment on Item** appends a shared comment to selected outstanding approved lines for the owner, Logistics or Purchasing Manager.
- **Cancel Item** lets a Purchasing Manager cancel approved lines without active receipts. Enter a reason and keep at least one active line. Cancelled lines stay visible and are excluded from totals and subsequent receipts.


## Purchase order API

The [OpenAPI contract](docs/openapi.yaml) lists the authenticated endpoints. Use [Workbench test queries](docs/workbench-test.sql) with the test account to inspect the saved orders, item balances, original receipts, reversals and audit trail. Development and test databases have independent document sequences. Browser demo records have no connection to those sequences.

- Sign in and call GET /api/v1/purchase-orders/lookups for valid supplier and department IDs. The local seed includes 15 fictional suppliers and six sample exchange rates. These rates are for development only.
- POST /api/v1/purchase-orders with a fresh UUID in requestId. An incomplete draft can be saved. Send a new UUID and reviewed set to true when copying. A duplicate UUID returns HTTP 409 and leaves the sequence unchanged.
- Use the latest version on every subsequent mutation, including line deletion. Refresh after a 409. Order numbers, ownership, workflow status, totals, balances and approval fields are server-managed.
- Use decimal strings for quantities (up to three places), unit prices and discounts (two places). Numeric inputs are also accepted. Monetary outputs are decimal strings. Each line rounds to two places before summation. The order stores an exchange-rate snapshot. Changing currency keeps numeric unit prices, so review them before submission.
- DEMO01 can submit its own draft to Petroleum. DEMO02 can review other users' Petroleum orders. DEMO08 can register deliveries and DEMO03 can manage cancellations and reversals. Use the original receipt IDs to reverse selected amounts. The same actor cannot approve their own purchase.
- List results use ascending numeric order by default. Creation date filters include both boundary dates in UTC. Receipt dates are calendar dates validated against Europe/Oslo. Use ISO YYYY-MM-DD dates.
- Submit line comments or line cancellations with a list of lineIds and a message. Cancellation requires a reason in message. Existing receipts must be reversed before cancelling that line. At least one active line must remain.

Each mutation writes its audit event in the same MySQL transaction. Approval history is recorded in AuditLog. Each receipt row belongs to one order line, with batchId grouping a single delivery. Phase 8 will connect the browser interface to these endpoints. PDF, email and file storage remain scheduled for Phase 12.
