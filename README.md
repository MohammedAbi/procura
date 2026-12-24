# Procura

Procura is an internal application for laboratory and technical service teams to manage purchase orders, customer quotations and shipments.

## Phase 5 — Purchase Order Workflow Prototype

The frontend provides horizontal navigation, a responsive module launcher, a purchase order workspace with editable demo drafts, temporary quotation and shipment pages, a keyboard guide at `/help` and a fallback for unknown paths. Authentication, the backend and the database are planned for later phases.

## Installation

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
- `backend/` and `docs/` are reserved for later phases.

Git omits empty directories. Create them as needed after cloning. A production host must serve index.html for direct requests to client routes.

Procura follows a modular monolith architecture. The current frontend shares one navigation configuration between the shell and router. Keep module-specific UI in its feature folder and reusable UI in components. The backend is not initialized.

The launcher uses fictional company details from `frontend/src/app/config/company.ts`. Administration settings, the product register and authenticated sessions are pending. Product List and Sign Out remain disabled until their services are available.

## Purchase order demo

Open `/purchase-orders` to browse 100 fictional orders as DEMO01. My New includes only this user's drafts. The selected status and filters are stored in the URL. Orders default to ascending PO number across all pages. Order lines default to ascending line number. Click a column heading to change the sort direction. Sorting, search and pagination run locally. The typed mock service in `src/features/purchase-orders/mockOrders.ts` is the only data source. No production API or real files are connected.

Use the arrow keys on a selected row to move between orders. Enter opens the order dialog. Drag panel dividers or column edges to resize them. With a column header focused, use Alt and Left or Right to resize. Options provides column visibility and layout reset. Layout preferences are stored in this browser. File and printing controls are reserved for later phases.

### Drafts and pricing

Use New Order, Copy to New or an order number to open the dialog. Only My New drafts can be edited. Save with Ctrl+S or use Save and Close. Escape closes the dialog with a prompt for unsaved changes. Copies start in My New after the first save and require delivery date and price review.

Use fictional data only. Demo orders, including internal notes, history and receipts, persist in this browser's local storage under `procura.demo.drafts.v1`. These records and numbers are local to one browser profile. They have no production authorization, concurrency guarantees or database backing.

React Hook Form manages fields and order lines. The demonstration catalogue quotes numeric prices in the selected order currency. Changing currency relabels unit prices, so review them before saving. Decimal.js rounds each discounted line to two places before summing. The NOK preview uses fixed fictional rates dated 01.12.2026. A future backend will calculate authoritative amounts and assign permanent references.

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
