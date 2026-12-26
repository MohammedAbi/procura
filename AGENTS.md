# PROCURA

## Internal Procurement, Customer Quotations and Shipment Management

Version: 1.8
Application type: Fullstack Enterprise Web Application
Architecture: Modular Monolith
Development approach: Incremental, feature-based development

---

## Current implementation through Phase 14.5

Phase 12.2A–H and the local Phase 13 functional, permissions and registration reviews are complete.
Phase 14.1 added user administration. Phase 14.2 added password changes and
administrator-assisted recovery. Phase 14.3 added per-user roles and additional permissions.
Phase 14.4 moved company-wide routing to Administration → Departments → PO Approvers.
Import PO_GENERAL_APPROVERS only on first startup after migration. The database
is authoritative from then on, including when department routing is restored.
Preserve independent review, shared returns and all pending assignments.
Phase 14.5 adds individual per-order approval limits in NOK.
Next is Phase 14.6, last login and account activity. See section 48.

Keep Employee as the baseline. Require roles.manage and reauthentication to
change another account’s access. Derive effective permissions from role and
individual grants on each request. Never grant approval or administrative
authority through individual grants. Audit before and after values, invalidate
sessions and recovery codes, and reject changes that strand pending reviews.
Test denied actions and revocation as well as successful assignments.
Preserve the Employee default, self-management safeguards and pending approval coverage.
Require administrator reauthentication for resets and independent identity verification
before sharing a single-use code. Keep codes out of logs, URLs and email.
Changing credentials must invalidate sessions. Test expiry, replay, concurrent
redemption and inactive accounts against the isolated test database.
Keep the application in development
mode. Do not enable production uploads, external email or deployment as part of QA.

The following decisions supersede conflicting requirements in the original
specification and roadmap.

- Keep the launcher and module navigation compact. Omit redundant links
  and retired product and price list actions.
- Use manual purchase and quotation lines. Retain historical catalogue
  records. Do not require catalogue entries or maintain supplier price lists.
  Calculate authoritative totals on the server. Preserve order exchange rate
  snapshots when monthly rates change.
- Keep supplier quotation references and PDFs separate from optional internal
  links to accepted customer quotation revisions on rechargeable orders.
  Keep customer links, costs of internal purchases and internal notes off
  customer quotations. Never include internal recharge data in supplier PDFs.
- Shipments track outgoing samples and items independently. An accessible
  approved or received purchase order is optional. No quotation is required.
- Use English UI labels. Offer English and Norwegian Bokmål for documents
  through Document Language. Do not automatically translate user-entered text.
  Preserve generated versions and keep email previews local.
- Keep production PDF uploads disabled until malware scanning is available.
  Run integration tests only against the isolated local test database.
  Never commit local credentials, generated documents or database exports.

## Git workflow for every change

Use `main` as the default branch and the integration point for verified work.

1. Before editing, check the current branch and working tree. Preserve any
   unfinished work. Fetch `origin` and fast-forward local `main` to `origin/main`.
   If the histories diverge, resolve that safely before starting new work.
2. Always create a fresh branch from the latest `origin/main` for each new
   feature. Use `feature/<short-description>` for features, `fix/<short-description>`
   for fixes and `docs/<short-description>` for documentation. Never start a
   feature from another feature branch or reuse a completed branch.
3. Keep related work on its own branch through testing and review. Never
   commit feature work directly to `main`. An unfinished change stays on its
   branch, even if it has already been committed or pushed.
4. Before merging, fetch `origin/main` again, integrate any intervening changes
   and verify the combined result. Run the applicable checks in section 50.
   For documentation-only changes, review the diff and validate affected links,
   instructions and formatting. Fix failures before merging.
5. Once the work is verified and approved, merge the branch into `main`,
   respecting repository protections. Push the result, verify the remote
   commit and synchronize local `main`. Never force-push `main`.
6. Start the next feature on a new branch from the updated `origin/main`.

# 1. PROJECT OVERVIEW

Build a professional fullstack enterprise web application
called Procura.

Procura is an internal business management application
designed for laboratory, industrial and technical service
companies.

The application will manage internal purchase orders,
supplier information, customer quotations, shipments,
manual line items and approval workflows.

The application consists of three main business modules:

1. Purchase Orders
2. Customer Quotations
3. Shipments

The application must support daily operational activities
performed by laboratory personnel, department managers,
purchasing personnel, customer service employees and
logistics coordinators.

The application must provide a compact, efficient and
professional user experience suitable for enterprise use.

All functional and visual requirements are described
in this document.

No external reference images are required.

---

# 2. CORE DEVELOPMENT PRINCIPLES

Follow these principles throughout the project:

- Security first.
- Maintainability.
- Simplicity.
- Consistency.
- Accessibility.
- Data integrity.
- Reusable components.
- Separation of concerns.
- Minimal external dependencies.
- Strict TypeScript.
- Modular architecture.
- Testable business logic.
- Scalable database design.
- Predictable application behaviour.

Avoid unnecessary complexity and premature abstractions.

Business rules must always be enforced by the backend.

The frontend must never be considered a trusted source
of business-critical information.

Build the application as a modular monolith with clearly
separated business modules.

Do not introduce microservices unless explicitly requested.

---

# 3. TECHNOLOGY STACK

## 3.1 Frontend

Use:

- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- TanStack Query
- TanStack Table
- React Hook Form
- Zod
- Lucide React
- date-fns
- React Resizable Panels

## 3.2 Selective UI Components

Use shadcn/ui selectively for complex interactive
components that benefit from established accessibility
and keyboard interaction patterns.

Approved components include:

- Dialog
- AlertDialog
- DropdownMenu
- Popover
- Combobox
- DatePicker when necessary

Do not install the complete shadcn/ui collection.

Install individual components only when required.

Review generated component source code and dependencies.

Use Tailwind CSS as the primary styling framework.

Build application-specific UI components internally.

## 3.3 Backend

Use:

- Node.js
- Express
- TypeScript
- Prisma ORM
- MySQL
- Zod
- REST API
- Helmet
- Express Rate Limit

Use established authentication and session management
libraries where appropriate.

Do not implement custom cryptographic algorithms.

## 3.4 Testing

Use:

- Vitest
- React Testing Library
- Supertest
- Playwright

## 3.5 Development Tools

Use:

- ESLint
- Prettier
- Git
- GitHub
- npm
- GitHub Actions
- Dependabot

Use compatible stable package versions.

Do not introduce additional dependencies without
a clear technical reason.

---

# 4. LANGUAGE AND LOCALIZATION

Use English as the primary language throughout
the application.

Use English for:

- User interface
- Navigation
- Buttons
- Form labels
- Validation messages
- Notifications
- Database models
- Variables
- Functions
- Components
- API endpoints
- Documentation
- Comments
- Test descriptions

Prepare the application for future internationalization.

Norwegian Bokmål should be supported as a future
additional interface language.

Avoid scattering hardcoded interface strings
throughout business logic.

Default regional settings:

- Date format: dd.MM.yyyy
- Date and time: dd.MM.yyyy HH:mm
- Default currency: NOK
- Default timezone: Europe/Oslo
- Default number formatting: Norwegian conventions

Store timestamps consistently in UTC.

Support the following currencies initially:

- NOK
- EUR
- USD
- GBP
- SEK
- DKK

External documents should support English
and Norwegian templates.

---

# 5. VISUAL DESIGN SYSTEM

## 5.1 Design Philosophy

Create a professional Silver and Slate enterprise
application with a compact desktop-oriented layout.

The application should provide the information density
and efficiency of traditional enterprise software
with modern web usability.

Prioritize:

- Clear information hierarchy
- Compact layouts
- Efficient use of screen space
- Fast navigation
- Readable tables
- Consistent forms
- Minimal visual distractions
- Keyboard accessibility
- Predictable interactions

The application should be comfortable to use
throughout a full working day.

## 5.2 Strict Design Restrictions

Do not implement:

- Dashboard
- KPI cards
- Statistics cards
- Charts
- Graphs
- Analytics widgets
- Activity feeds
- Kanban boards
- Permanent sidebar
- Large decorative illustrations
- Gradients
- Excessive shadows
- Excessive whitespace
- Oversized typography
- Large rounded cards
- Marketing-style layouts
- Coloured table rows
- Coloured table cells
- Coloured status badges
- Decorative animations
- Unnecessary visual elements

The homepage must be a simple application launcher.

## 5.3 Colour Palette

Use a neutral Silver and Slate colour palette.

Define centralized design tokens.

Application background: #F1F3F5
Main surface: #FFFFFF
Navigation background: #DEE2E6
Toolbar background: #E9ECEF
Table header: #E2E5E9
Primary text: #212529
Secondary text: #495057
Border: #CED4DA
Strong border: #ADB5BD
Hover background: #F1F3F5
Selected row: #DDE2E7
Input background: #FFFFFF
Disabled background: #E9ECEF
Focus outline: #343A40

All standard action buttons must be neutral.

All icons must be monochrome.

Only the five main purchase order status navigation
buttons may use status-specific colours.

Validation errors must remain clearly identifiable
using text, icons and accessible field descriptions.

## 5.4 Typography

Font family:

- Inter
- System UI fallback

Font sizes:

- Application title: 18px
- Page title: 18-20px
- Section title: 14px
- Standard text: 14px
- Form labels: 13px
- Table content: 13px
- Supporting text: 12px

Font weights:

- Regular: 400
- Medium: 500
- Semibold: 600

## 5.5 Component Dimensions

Standard button height: 32-36px
Input height: 32-36px
Table row height: 32-36px
Table header height: 36px
Main toolbar height: 48-56px
Border radius: 4-6px

Spacing scale:

- 4px
- 8px
- 12px
- 16px
- 24px

Use consistent spacing throughout the application.

## 5.6 Responsive Behaviour

Desktop-first design.

Optimize for:

- 1366 x 768
- 1440 x 900
- 1920 x 1080
- 2560 x 1440

Use the full available browser width and height for workspaces. Keep the launcher compact at the top with secondary actions at the bottom.

Avoid unnecessary document-level scrolling.

Allow independent scrolling within:

- Data tables
- Workspace panels
- Dialog content
- Attachment lists

Support smaller screens using collapsible panels
and responsive layouts.

Maintain usability at browser zoom levels up to 200%.

---

# 6. APPLICATION SHELL

Create a reusable application shell called AppShell.

The application shell must contain:

- Application logo
- Application name
- Company name
- Current module
- Logged-in user
- Department
- Application version
- User menu
- Settings
- Help
- Sign out

Use compact horizontal navigation.

Main navigation:

- Home
- Purchase Orders
- Quotations
- Shipments
- Administration
- Help

Do not implement a permanent sidebar.

Indicate the active navigation item using a neutral
underline, border or stronger font weight.

Keep the application shell consistent across
all business modules.

---

# 7. HOMEPAGE

Route: /

Create a simple homepage that acts as an
application launcher.

The homepage must contain three main module buttons.

## 7.1 Company Information

Display company information in the upper-left area.

Include:

- Company logo
- Company name
- Address
- Postal code
- City
- Country

Company information must be configurable
through administration settings.

## 7.2 Main Module Buttons

Display three equally sized module buttons
horizontally across the central area.

The buttons must appear in this order:

1. Purchase Orders
2. Quotations
3. Shipments

Each button must contain:

- Monochrome icon
- Module title
- Short description

Purchase Orders:

Icon: ShoppingCart

Description:
Create and manage internal purchase orders.

Quotations:

Icon: FileText

Description:
Create and manage customer quotations.

Shipments:

Icon: Package

Description:
Register and manage outgoing shipments.

All three buttons must use the same neutral
silver-grey appearance.

Provide subtle hover states and visible
keyboard focus indicators.

The entire module button must be clickable.

Do not display:

- Statistics
- Record counts
- Charts
- Recent activity
- Status summaries
- Notifications inside module cards

## 7.3 Homepage Footer

Provide secondary actions:

- About
- User Manual
- Sign Out

---

# 8. PURCHASE ORDER MODULE

Route: /purchase-orders

The Purchase Order module is the primary business
module of the application.

It must support the complete purchasing workflow
from initial creation to approval and receipt
of goods or services.

The workspace must contain:

1. Application header
2. Menu bar
3. Action toolbar
4. Status navigation buttons
5. Search filters
6. Purchase order table
7. Selected purchase order summary
8. Order line table
9. Receiving actions
10. Attachment panel

Use the entire available workspace.

---

# 9. PURCHASE ORDER MENU BAR

Create a compact horizontal menu bar.

Menu items:

- Order
- Actions
- Print
- Options
- Help

## Order

- New Order
- Open Order
- Copy to New
- Save
- Close

## Actions

- Submit for Approval
- Approve
- Return for Correction
- Cancel Order
- Reactivate
- Receive Entire Order
- Receive Item
- Reverse Receipt

## Print

- Print Purchase Order
- Preview PDF

## Options

- Show Details
- Hide Details
- Select Columns
- Reset Table Layout
- Preferences

## Help

- User Manual
- Keyboard Shortcuts
- About

---

# 10. PURCHASE ORDER ACTION TOOLBAR

Place a compact horizontal toolbar directly
below the menu bar.

Display the following actions from left to right:

- Close
- New Order
- Copy to New
- Refresh
- Submit for Approval
- Approve
- Cancel
- Reactivate
- Show Details
- Hide Details
- Print
- Preview Email

Use monochrome Lucide icons with short text labels.

Group related actions using subtle vertical separators.

Toolbar actions must remain in consistent positions.

Enable or disable actions according to:

- Selected purchase order
- Current purchase order status
- User permissions
- Available business actions

Disabled buttons must remain visible.

Provide accessible tooltips explaining unavailable actions.

Do not apply status-specific colours to toolbar actions.

---

# 11. PURCHASE ORDER STATUS NAVIGATION

CRITICAL DESIGN AND FUNCTIONAL REQUIREMENT

Directly below the action toolbar and immediately
above the purchase order table, display five
rectangular status navigation buttons.

Place the heading PURCHASE ORDERS to the left
of the five buttons.

The buttons must appear in this exact order:

1. My New
2. Pending
3. Approved
4. Received
5. Cancelled

These five buttons control which purchase orders
are displayed in the workspace.

## 11.1 Status Button Colours

My New:

- Background: #CBD5E1
- Text: #1E293B
- Database status: DRAFT

Pending:

- Background: #FDE68A
- Text: #422006
- Database status: PENDING_APPROVAL

Approved:

- Background: #86EFAC
- Text: #14532D
- Database status: APPROVED

Received:

- Background: #93C5FD
- Text: #1E3A8A
- Database status: RECEIVED

Cancelled:

- Background: #FCA5A5
- Text: #7F1D1D
- Database status: CANCELLED

All five buttons must remain visible at all times.

All five buttons must retain their assigned
background colours.

Only one status button can be active at a time.

The active button must have:

- A dark 2px border
- Semibold text
- Clearly identifiable selected state
- Appropriate accessibility attributes

Do not display counters inside the status buttons.

## 11.2 Strict Colour Rules

The five status navigation buttons are the only
elements using status-specific colours.

Never apply status colours to:

- Purchase order table rows
- Order line rows
- Table cells
- Table text
- Status badges
- Order summaries
- Form fields
- Dialog headers
- Toolbar actions
- Icons
- Attachment panels

All data table rows must have white backgrounds.

Selected rows must use neutral grey highlighting.

Hovered rows must use subtle neutral grey highlighting.

Display status values as plain text.

## 11.3 Status Functionality

MY NEW

Display purchase orders that:

- Have DRAFT status.
- Were created by the logged-in user.

Allow authorized users to:

- Create orders.
- Edit drafts.
- Add order lines.
- Remove order lines.
- Save drafts.
- Submit orders for approval.
- Cancel drafts.

PENDING

Display orders with PENDING_APPROVAL status
that the current user is authorized to view.

Allow authorized users to:

- Review purchase orders.
- Approve purchase orders.
- Return orders for correction.
- Cancel eligible orders.

APPROVED

Display orders with APPROVED status.

Allow authorized users to:

- Receive entire orders.
- Receive individual items.
- Register partial receipts.
- Print purchase orders.
- Send purchase orders by email.
- Add supporting documents.

RECEIVED

Display orders with RECEIVED status.

Show completed receiving information.

Orders must be read-only by default.

Authorized users may reverse receipts.

CANCELLED

Display orders with CANCELLED status.

Display cancellation information.

Authorized users may reactivate eligible orders.

## 11.4 Status Navigation Behaviour

Clicking a status navigation button must immediately
filter the displayed purchase orders.

Clicking a status navigation button must never
modify the stored status of a purchase order.

Order statuses may only change through
authorized business actions.

Persist the selected status in the URL.

Examples:

/purchase-orders?status=DRAFT

/purchase-orders?status=PENDING_APPROVAL

/purchase-orders?status=APPROVED

/purchase-orders?status=RECEIVED

/purchase-orders?status=CANCELLED

Default status when opening the module:

My New

## 11.5 Shared Workspace

All five status views must use the same component.

Component name:

PurchaseOrdersWorkspace

All status views must have identical:

- Navigation
- Menu bar
- Toolbar
- Search filters
- Table columns
- Table dimensions
- Summary panels
- Order line tables
- Attachment panels
- Order details dialogs
- Layout dimensions
- Spacing
- Visual hierarchy

Only the following may change:

- Displayed records
- Active status button
- Available actions
- Editing permissions
- Receiving permissions

Do not create separate workspace components
for each status.

Do not duplicate business logic.

Changing status must never cause the workspace
layout to shift.

---

# 12. PURCHASE ORDER FILTERS

Position search filters on the same horizontal
area as the status buttons where space permits.

Allow filters to wrap onto a second compact row
when necessary.

Provide the following filters:

- Created After
- Created Before
- Supplier
- Description
- Created By
- Order Number
- Department
- Product Category
- LIMS Job Number
- My Orders

Search descriptions across both:

- Purchase order descriptions
- Purchase order line descriptions

Supplier selection must support searchable lookup.

Include:

- Search
- Reset Filters
- Refresh
- Direct Print checkbox

Support:

- Combined filters
- Debounced text search
- Date range filtering
- Server-side pagination
- Server-side sorting
- Server-side filtering

Preserve filters when:

- Opening an order.
- Closing an order.
- Saving an order.
- Refreshing the workspace.
- Switching status buttons.

Resetting filters must preserve the selected status.

---

# 13. PURCHASE ORDER WORKSPACE LAYOUT

Create a four-panel workspace.

The workspace must fill the remaining browser height.

## Upper Section

Approximately 55% of available workspace height.

Upper-left panel:

- Main purchase order table
- Approximately 75-80% of workspace width

Upper-right panel:

- Selected purchase order summary
- Approximately 20-25% of workspace width

## Lower Section

Approximately 45% of available workspace height.

Lower-left panel:

- Purchase order lines
- Receiving toolbar
- Approximately 75-80% of workspace width

Lower-right panel:

- Attachments
- Generated documents
- Approximately 20-25% of workspace width

## Workspace Behaviour

Support:

- Resizable horizontal panels
- Resizable vertical panels
- Collapsible detail panels
- Independent scrolling
- Sticky table headers
- Persistent layout preferences
- Reset layout functionality

Use thin grey dividers between panels.

Avoid large gaps and individual decorative cards.

Selecting an order must update:

- Order summary
- Order lines
- Receiving information
- Attachments

Clear all related panels when no order is selected.

Prevent stale information from a previous order
appearing while another order is loading.

---

# 14. PURCHASE ORDER TABLE

Use TanStack Table.

Create a compact reusable data table.

Display the following columns:

1. ID
2. Our Reference
3. Supplier
4. Supplier Reference
5. Product Category
6. Short Description
7. Department
8. Created By
9. Created Date
10. Expected Delivery
11. Total Price
12. Currency
13. Commented
14. Rechargeable
15. Previously Ordered
16. Investment
17. Recurring
18. Status

Our Reference represents the purchase order number.

Example fictional record:

ID: 32307
Our Reference: PO31348
Supplier: Nordic Analytical Services
Supplier Reference: Erik Hansen
Product Category: Consulting Services
Description: ICP in lube oil, 2026-07956
Department: Petroleum
Created By: DEMO01
Created Date: 01.12.2026
Expected Delivery: 04.12.2026
Total Price: 17 573,00
Currency: NOK
Rechargeable: No
Previously Ordered: Yes
Investment: No
Status: Approved

## Table Functionality

- Single-click row selection
- Double-click to open order details
- Clickable purchase order number
- Sortable columns
- Resizable columns
- Configurable column visibility
- Horizontal scrolling
- Sticky headers
- Keyboard navigation
- Pagination
- Adjustable page size
- Copy cell value
- Persistent column preferences

Use white table rows.

Use neutral grey selection highlighting.

Display boolean values as Yes or No.

Right-align numeric values.

Left-align text values.

Maintain consistent monetary formatting.

Automatically select the first available purchase
order when opening a status view unless a valid
selection already exists.

---

# 15. PURCHASE ORDER SUMMARY PANEL

Display the selected purchase order information
in the upper-right workspace panel.

Use a compact two-column label/value layout.

Display:

- Order Number
- Supplier
- Supplier Reference
- Contact Person
- Expected Delivery Date
- Department
- Cost Centre
- Product Category
- Order Value
- Currency
- Description
- LIMS Job Numbers
- Internal Justification
- Created By
- Approved By
- Approval Date

Use semibold labels and regular values.

Allow long descriptions to wrap.

Update the panel immediately when another
purchase order is selected.

---

# 16. PURCHASE ORDER LINES

Display order lines in the lower-left workspace panel.

## 16.1 Receiving Toolbar

Include:

- Receive Entire Order
- Receive Item
- Reverse Receipt
- Comment on Item
- Cancel Item

Keep all buttons visible.

Enable actions according to status and permissions.

## 16.2 Order Line Columns

1. Line Number
2. Internal Number
3. Product Code
4. Description
5. Ordered Quantity
6. Received Quantity
7. Remaining Quantity
8. Unit
9. Unit Price
10. Currency
11. Total Price
12. Received
13. Received Date
14. Received By
15. Comment
16. Package Number

Example order lines:

Line 1:

Description: ICP in lube oil, SOP 15
Quantity: 6
Unit price: 25 GBP
Total: 150 GBP

Line 2:

Description: Viscosity at 40°C ASTM D445
Quantity: 6
Unit price: 104 GBP
Total: 624 GBP

Line 3:

Description: Urgent analysis
Quantity: 6
Unit price: 100 GBP
Total: 600 GBP

Total order value: 1 374 GBP

## 16.3 Receiving Functionality

Support receiving:

- Entire purchase orders
- Individual order lines
- Multiple selected order lines
- Partial quantities
- Physical products
- Completed services

The receiving dialog must contain:

- Product description
- Ordered quantity
- Previously received quantity
- Remaining quantity
- Quantity to receive
- Receipt date
- Received by
- Comment

Prevent receiving:

- Negative quantities
- Zero quantities
- Quantities above the remaining amount
- Cancelled order lines
- Orders awaiting approval
- Draft orders

Partially received orders remain APPROVED.

Automatically change the order status to RECEIVED
when all active order lines are fully received.

Do not introduce an additional status navigation
button for partially received orders.

Display partial receiving progress as plain text.

Example:

4 of 6 received

## 16.4 Receipt Reversal

Authorized users may reverse receipts.

Require:

- Reason
- User
- Timestamp
- Reversed quantity

Preserve the original receiving transaction.

Create a separate reversal record.

Update received quantities and order status
within a database transaction.

---

# 17. ATTACHMENT PANEL

Display an attachment panel in the lower-right
workspace area.

Section title:

Attachments

Support:

- Purchase order PDF
- Supplier quotation
- Order confirmation
- Delivery note
- Invoice
- Packing list
- Supporting documentation

Display:

- File name
- File type
- File size
- Uploaded by
- Upload date

Actions:

- Upload
- Open
- Download
- Preview
- Delete

Support multiple attachments per order.

Associate generated purchase order PDFs
with the corresponding purchase order.

Require confirmation before deletion.

Enforce access permissions in the backend.

---

# 18. PURCHASE ORDER DETAILS DIALOG

Create a large modal dialog called:

PurchaseOrderDialog

Use the same component for:

- Creating purchase orders
- Editing purchase orders
- Viewing purchase orders
- Copying purchase orders

Open the dialog when:

- Clicking New Order.
- Clicking a purchase order number.
- Double-clicking a purchase order row.

## 18.1 Dialog Dimensions

Width: 90-95% of available viewport width.

Maximum width: 1600px.

Maximum height: 95vh.

Use:

- Sticky header
- Two-column information area
- Full-width editable order line table
- Sticky footer

The underlying workspace must remain visible
behind a subtle neutral overlay.

Preserve the workspace selection and filters
when closing the dialog.

## 18.2 Dialog Header

Display one of the following titles:

New Purchase Order

Edit Purchase Order – PO31348

View Purchase Order – PO31348

Display:

- Purchase order owner
- Current status as plain text
- Close button

Do not use coloured status badges.

---

# 19. SUPPLIER INFORMATION

Position this section in the upper-left area
of the purchase order dialog.

Section title:

Supplier Information

Use a compact fieldset with a thin grey border.

Fields:

- Company
- Delivery Location
- Delivery Address
- Shipping Method
- Supplier Reference
- Contact Person
- Expected Delivery Date
- Email
- Currency

The Company field must use a searchable combobox.

Include a small supplier lookup button.

Support searching by:

- Supplier name
- Supplier number
- Organization number

Include a secondary action:

Cannot find the supplier?

Allow authorized users to register new suppliers.

Automatically populate available supplier information.

Allow selection of saved delivery addresses.

Email is optional when saving a draft.

Require a valid recipient email before sending
an external purchase order email.

---

# 20. INTERNAL INFORMATION

Position this section below Supplier Information.

Section title:

Internal Information

Fields:

- Department
- Cost Centre
- Product Category
- LIMS Job Numbers
- Project Number
- Requested By
- Order Description

Department must be a searchable dropdown.

Example departments:

- Petroleum
- Troubleshooting
- Environmental
- Administration
- Logistics
- Instrumentation

Example product categories:

- Consulting Services
- External Laboratory Analysis
- Chemicals
- Laboratory Equipment
- Consumables
- Calibration
- Maintenance
- Transportation
- IT Equipment
- Other

Support multiple LIMS job references per order.

Example:

2026-07956

Allow users to add and remove job references.

Prepare a service interface for future LIMS integration.

Do not require a live LIMS connection during
the initial development phases.

The order description must appear on supplier-facing
purchase order documents.

---

# 21. SUPPLIER MESSAGE

Position this section in the upper-right area
of the purchase order dialog.

Section title:

Message to Supplier (External)

Provide a multiline text area.

Example:

Urgent samples.
Please confirm receipt and expected turnaround time.

This information must appear on the external
purchase order document.

Support reusable message templates.

Support English and Norwegian templates.

Clearly indicate which information will be visible
to the supplier.

---

# 22. INTERNAL JUSTIFICATION

Position this section below the supplier message.

Section title:

Justification (Internal)

Provide a multiline text area.

Use this field to explain:

- Reason for purchasing
- Urgency
- Special requirements
- Budget justification
- Exceptions to purchasing procedures

This information must remain internal.

Never expose internal justification in:

- Supplier documents
- Supplier emails
- Shipping labels
- Customer quotations
- External PDF exports

Use explicit external document data models that
only contain approved external fields.

---

# 23. CONTROL FLAGS

Place control flags beside the internal justification.

Section title:

Control Flags

Include the following checkboxes:

- Recharge to Customer
- Ordered Before Approval
- Recurring Order
- Investment (Requires CAR)
- Direct Print

## Conditional Fields

When Recharge to Customer is selected:

Display:

- Customer
- Customer Reference
- Project Number

When Ordered Before Approval is selected:

Require internal justification.

When Recurring Order is selected:

Display:

- Frequency
- Start Date
- End Date

Do not automatically submit future purchase orders
without explicit authorization.

Use Document Language to select English or Norwegian Bokmål templates.

When Investment is selected:

Require a CAR reference before submission.

When Direct Print is selected:

Open the browser print dialog after document generation.

Additional actions:

- Create Shipment for authorized logistics users. Print labels and packing lists in Shipments.

---

# 24. EDITABLE PURCHASE ORDER LINES

Place a full-width editable table below the
purchase order information sections.

## 24.1 Order Line Toolbar

Include:

- Delete Line
- Delete All
- Add Line
- Duplicate Line

Display the total purchase order value on the
right side of the toolbar.

## 24.2 Table Columns

1. Internal ID
2. Product Code
3. Quantity
4. Unit
5. Product Description
6. Purchase Price
7. Currency
8. Discount
9. Line Total
10. Package Number

Support:

- Inline editing
- Adding rows
- Deleting rows
- Duplicating rows
- Multiple row selection
- Keyboard navigation
- Tab navigation
- Manual product descriptions

Enter item number, description, whole quantity, unit and unit price manually.
Use whole units for receipts, reversals, quotation quantities and shipment counts.
Keep decimals for money, weights, dimensions, discounts and exchange rates.

Allow authorized manual price adjustments.

Store a snapshot of the product description,
unit and price on each order line.

Historical records must remain unchanged when
product information is updated.

## 24.3 Financial Calculations

Calculate:

Line total =
Quantity × Unit price × (1 - Discount / 100)

Calculate automatically:

- Subtotal
- Total discount
- Total in original currency
- Exchange rate
- Total in NOK

Use one purchase currency per order during the MVP.

Store:

- Original currency
- Original amount
- Exchange rate
- Exchange rate date
- Converted NOK amount

Use decimal arithmetic for monetary calculations.

Do not use JavaScript floating-point arithmetic
for authoritative monetary calculations.

Use Prisma Decimal and appropriate fixed-precision
database columns.

The backend must calculate and validate all totals.

Never trust monetary totals submitted by the client.

---

# 25. PURCHASE ORDER DIALOG FOOTER

Display audit information in the lower-left area:

- Created By
- Created Date
- Last Modified By
- Last Modified Date

Display action buttons in the lower-right area:

- Submit for Approval
- Save
- Save and Close
- Close

Save:

Persist the order without closing the dialog.

Save and Close:

Persist the order and return to the workspace.

Close:

Close the dialog.

Submit for Approval:

Validate the order and initiate the approval workflow.

Display a confirmation dialog when closing
with unsaved changes.

Support Ctrl+S and Escape.

---

# 26. PURCHASE ORDER BUSINESS WORKFLOW

Implement the following database statuses:

DRAFT
PENDING_APPROVAL
APPROVED
RECEIVED
CANCELLED

## Allowed Transitions

DRAFT -> PENDING_APPROVAL

PENDING_APPROVAL -> APPROVED

PENDING_APPROVAL -> DRAFT
when returned for correction.

APPROVED -> RECEIVED
when all active order lines are fully received.

DRAFT -> CANCELLED

PENDING_APPROVAL -> CANCELLED

APPROVED -> CANCELLED
when no active receipts exist.

CANCELLED -> DRAFT
through authorized reactivation.

RECEIVED -> APPROVED
when a receipt reversal creates remaining quantities.

## Business Rules

- New purchase orders start as DRAFT.
- Drafts may contain incomplete information.
- Submission requires a valid supplier.
- Submission requires a department.
- Submission requires a product category.
- Submission requires an order description.
- Submission requires at least one valid order line.
- Purchase quantities must be greater than zero.
- Unit prices cannot be negative.
- Discounts must be between 0 and 100.
- Users cannot approve their own orders. Block submission without another eligible approver.
- Use the PO net NOK total after discounts and before VAT at the saved conversion rate, rounded to two decimal places. Limits are inclusive. Null means unlimited. Check authority at submission and again at approval. Never bypass a named assignment or permit self-approval. Block changes that strand pending reviews. A reviewer above their limit can still return an order for correction.
- With All departments selected in PO Approvers, three existing active approvers cover all departments. A blank selection allows any one eligible reviewer. A named assignment restricts approval to that reviewer. All eligible general approvers except the creator can return a pending order with a reason. Keep the actual approver separate. Never allow self-approval.
- In department mode, active department policies replace default department approvers. Primary and alternate can act immediately. Delegation ends after the selected Oslo date.
- Approval requires appropriate authorization.
- Pending orders are locked for normal editing.
- Approved orders are locked for normal editing.
- Received orders are read-only by default.
- Cancelled orders are read-only.
- Cancellation requires a reason.
- Returning an order requires a reason.
- Receipt reversal requires a reason.
- Important actions must be audit logged.

All status transitions must be validated
by the backend.

Do not allow generic update endpoints to modify
protected workflow statuses.

---

# 27. COPY PURCHASE ORDER

Allow users to create a new purchase order
from an existing purchase order.

Copy:

- Supplier
- Supplier reference
- Delivery information
- Department
- Product category
- Order description
- Order lines
- Relevant control flags

Reset:

- Database ID
- Purchase order number
- Approval information
- Receiving information
- Creation timestamps
- Modification timestamps
- Cancellation information
- Document references
- Shipment references
- Previous LIMS job references

The copied purchase order must start as DRAFT.

Require the user to review delivery dates and prices.

---

# 28. CUSTOMER QUOTATION MODULE

Route: /quotations

Build a quotation management module using the shared
enterprise design and workspace components.

Use neutral navigation buttons in this module.

## Status Navigation

- My New
- Sent
- Under Review
- Accepted
- Rejected
- Expired
- Cancelled

## Toolbar

- New Quotation
- Copy to New
- Refresh
- New Revision
- Send Quotation
- Register Acceptance
- Register Rejection
- Cancel
- Print
- Preview Email

## Quotation Table

- Quotation Number
- Revision
- Customer
- Contact Person
- Customer Reference
- Description
- Department
- Created By
- Quotation Date
- Valid Until
- Total Value
- Currency
- Status

## Quotation Details

- Customer
- Contact Person
- Email
- Address
- Customer Reference
- Department
- Quotation Number
- Revision
- Quotation Date
- Valid Until
- Turnaround Time
- Payment Terms
- Currency
- External Description
- Internal Comments

## Quotation Lines

- Product Code
- Analysis
- Analysis Method
- Description
- Quantity
- Unit
- Unit Price
- Discount
- Line Total

Example laboratory services:

- ICP-OES elemental analysis
- Kinematic viscosity ASTM D445
- Water content ASTM D6304
- FTIR oil analysis
- Particle counting ISO 4406
- Mercury analysis in natural gas
- External laboratory services

## Functionality

- Create quotations.
- Edit draft quotations.
- Add manual quotation lines.
- Calculate prices and discounts.
- Generate professional quotation PDFs.
- Send quotations by email.
- Register customer responses.
- Create revisions.
- Preserve previous revisions.
- Track quotation validity.
- Record acceptance and rejection reasons.

Maintain separate supplier purchase prices
and customer sales prices.

Never expose internal purchase costs or internal
comments in customer-facing documents.

---

# 29. SHIPMENT MODULE

Route: /shipments

Create a shipment management module using
the shared workspace components.

Use neutral navigation buttons in this module.

## Status Navigation

- My New
- Ready to Ship
- Shipped
- Delivered
- Cancelled

## Toolbar

- New Shipment
- Copy to New
- Refresh
- Register Shipment
- Confirm Delivery
- Cancel
- Print Shipping Label
- Print Packing List
- Track Shipment

## Shipment Table

- Shipment Number
- Recipient
- Company
- Country
- Description
- Carrier
- Tracking Number
- Number of Packages
- Total Weight
- Created By
- Shipping Date
- Expected Delivery
- Status

## Shipment Details

- Shipment Number
- Sender
- Sender Address
- Recipient
- Company
- Contact Person
- Address
- Postal Code
- City
- Country
- Telephone
- Email
- Carrier
- Shipping Method
- Tracking Number
- Shipping Date
- Expected Delivery Date
- Purchase Order Number
- LIMS Job Number
- Content Description
- Shipping Cost
- Currency
- Internal Comment

## Package Information

Support multiple packages per shipment.

Each package must contain:

- Package Number
- Description
- Quantity
- Length
- Width
- Height
- Weight
- Weight Unit
- Reference

## Functionality

- Create independent shipments.
- Create shipments from purchase orders.
- Link shipments to LIMS job references.
- Register multiple packages.
- Generate address labels.
- Generate packing lists.
- Register tracking numbers.
- Open carrier tracking links.
- Upload shipment documents.
- Confirm delivery.
- Identify overdue shipments using plain text.
- Preserve shipment history.

Do not simulate live carrier tracking when
no carrier integration is configured.

---

# 30. MASTER DATA MANAGEMENT

Open master data in Administration. The legacy /registers route redirects.

Create a shared master data management module.

Include:

- Suppliers
- Customers
- Contacts
- Product Categories
- Departments
- Cost Centres
- Currencies
- Exchange Rates
- Carriers
- Delivery Addresses
- Document Templates
- Message Templates

Each register must support:

- Search
- Filtering
- Sorting
- Creating records
- Editing records
- Deactivation
- Reactivation

Prevent permanent deletion of master data
referenced by historical business records.

Use active and inactive records.

---

# 31. SUPPLIER REGISTER

Supplier fields:

- Supplier Number
- Company Name
- Organization Number
- Address
- Postal Code
- City
- Country
- Telephone
- Email
- Website
- Default Currency
- Payment Terms
- Default Delivery Time
- Contacts
- Delivery Addresses
- Comments
- Active

Support multiple contacts per supplier.

Store supplier offers on individual purchase orders.

---

# 32. CUSTOMER REGISTER

Customer fields:

- Customer Number
- Company Name
- Organization Number
- Address
- Postal Code
- City
- Country
- Telephone
- Email
- Invoice Address
- Invoice Email
- Default Currency
- Payment Terms
- Purchase Order Required
- Contacts
- Comments
- Active

Support multiple contacts and addresses.

Prepare for future financial system and LIMS integration.

---

# 33. HISTORICAL CATALOGUE

Retain existing product and price data for compatibility. Keep catalogue
maintenance out of navigation and use independent manual line snapshots.

---

# 34. AUTHENTICATION AND AUTHORIZATION

Implement secure authentication and role-based
access control.

Use established authentication libraries.

Prefer secure server-side sessions with appropriate
cookie protection for the internal web application.

Prepare the architecture for future Microsoft Entra ID
integration through OpenID Connect.

Do not store authentication tokens in localStorage.

## User Roles

- EMPLOYEE
- APPROVER
- PURCHASING_MANAGER
- LOGISTICS
- SALES
- ADMINISTRATOR

## Employee

- Create purchase orders.
- Edit own drafts.
- Submit purchase orders.
- View authorized records.
- Register receipts when authorized.

## Approver

- Review pending orders.
- Approve eligible orders.
- Return orders for correction.
- View authorized department purchases.

## Purchasing Manager

- Manage suppliers.
- Manage purchase orders.
- Manage authorized cancellations.
- Manage receipt reversals.

## Logistics

- Manage shipments.
- Print shipment documents.
- Register deliveries.
- Register authorized receipts.

## Sales

- Manage customers.
- Manage quotations.
- Manage quotation revisions.

## Administrator

- Manage users.
- Manage roles.
- Manage permissions.
- Manage company settings.
- Manage master data.
- View audit history.

Support department-based access restrictions.

Prepare the architecture for configurable
purchase approval limits.

Enforce authorization on every relevant endpoint.

Validate access to individual records and attachments.

Never rely exclusively on frontend permission checks.

Use least-privilege access by default.

---

# 35. APPLICATION SECURITY

Implement security as a continuous requirement
throughout all development phases.

## Backend Security

- Validate request bodies using Zod.
- Validate route parameters.
- Validate query parameters.
- Restrict request body sizes.
- Configure appropriate security headers.
- Configure explicit CORS origins.
- Apply appropriate rate limits.
- Implement CSRF protection for cookie-based sessions.
- Use secure cookie settings.
- Use established password hashing libraries.
- Use secure session expiration.
- Prevent unauthorized record access.
- Prevent mass assignment.
- Avoid exposing internal stack traces.
- Never expose database credentials.

## Database Security

- Use Prisma parameterized queries.
- Avoid unsafe raw SQL.
- Use least-privilege database credentials.
- Validate database relationships.
- Use transactions for critical operations.
- Protect historical business records.
- Prevent unauthorized status changes.

## File Upload Security

- Validate allowed file types.
- Validate file size.
- Validate actual file content where appropriate.
- Generate server-side storage names.
- Store files outside public application directories.
- Prevent path traversal.
- Require authorization before downloading files.
- Support malware scanning before production use.

## Frontend Security

- Avoid unsafe HTML rendering.
- Avoid dangerouslySetInnerHTML.
- Never expose application secrets.
- Never trust client-side permission checks.
- Avoid storing sensitive business data
  in browser storage.
- Do not expose internal notes in external documents.

## Dependency Security

- Minimize external dependencies.
- Prefer trusted official packages.
- Avoid duplicate libraries.
- Review dependencies before installation.
- Commit package-lock.json.
- Use npm ci for reproducible installations.
- Run npm audit regularly.
- Enable Dependabot.
- Review security advisories.
- Track updates for copied shadcn/ui components.
- Do not automatically apply breaking dependency updates.
- Do not run npm audit fix --force without reviewing
  the proposed changes.

Never commit:

- Environment files containing secrets
- Passwords
- API keys
- Database credentials
- Authentication secrets
- Confidential company records

Maintain a documented .env.example file.

---

# 36. DATABASE ARCHITECTURE

Use MySQL with Prisma ORM.

Create a normalized relational database.

Suggested models:

- Company
- User
- Role
- Permission
- UserRole
- RolePermission
- Department
- CostCenter
- Supplier
- Customer
- Contact
- Address
- Product
- ProductCategory
- SupplierPrice
- CustomerPrice
- PriceList
- Currency
- ExchangeRate
- PurchaseOrder
- PurchaseOrderLine
- PurchaseOrderApproval
- PurchaseOrderReceipt
- PurchaseOrderReceiptLine
- PurchaseOrderReceiptReversal
- PurchaseOrderJobReference
- PurchaseOrderStatusHistory
- Quotation
- QuotationRevision
- QuotationLine
- QuotationStatusHistory
- Shipment
- ShipmentPackage
- ShipmentStatusHistory
- Carrier
- Attachment
- Document
- DocumentTemplate
- MessageTemplate
- DocumentSequence
- AuditLog
- ApplicationSettings

Database requirements:

- Primary keys
- Foreign keys
- Unique constraints
- Appropriate indexes
- Decimal monetary values
- CreatedAt timestamps
- UpdatedAt timestamps
- CreatedBy references
- UpdatedBy references
- Transaction-safe operations
- Historical data preservation
- Optimistic concurrency control

Use database transactions for:

- Document numbering
- Document creation
- Approval
- Receiving
- Receipt reversal
- Cancellation
- Quotation revisions
- Workflow transitions
- Related audit entries

Prevent duplicate submissions and concurrent updates
from corrupting business data.

Use database migrations.

Never reset or delete an existing database without
explicit authorization.

---

# 37. AUTOMATIC DOCUMENT NUMBERING

## 37.1 Purchase Order Number

Every purchase order must receive a unique,
automatically generated purchase order number.

Format:

PO + five-digit sequential number

Examples:

PO00001
PO00002
PO00003
PO00004
PO00005

The numbering must continue sequentially:

PO00099
PO00100
PO00101

PO30455
PO30456
PO30457

## 37.2 Numbering Rules

- The first purchase order must be PO00001.
- Automatically increment the number by one.
- Generate the number on the backend.
- Assign the number when the order is first saved,
  including when saved as a draft.
- Purchase order numbers must be globally unique.
- Purchase order numbers must be read-only.
- Users must never manually enter, select or modify
  purchase order numbers.
- Administrators must not manually modify assigned
  purchase order numbers.
- Numbers must never reset at the beginning of
  a new year.
- Cancelled orders retain their original number.
- Reactivated orders retain their original number.
- Editing an order must not generate a new number.
- Copying an existing order must generate a new number.
- Previously assigned numbers must never be reused.
- Opening and closing an unsaved order must not
  consume a purchase order number.
- After PO99999, continue with PO100000.

## 37.3 User Interface Behaviour

When creating a new purchase order, display:

Purchase Order Number: Auto-generated

After the first successful save, display the
assigned purchase order number.

Example:

Purchase Order Number: PO00001

The purchase order number must always be displayed
as a read-only field.

Display the assigned number in:

- Purchase order table
- Purchase order details dialog
- Purchase order summary
- Generated PDF documents
- Email subject
- Audit history
- Related shipments
- Attachment references

## 37.4 Database Implementation

Use a dedicated, transaction-safe document sequence.

Store the numeric sequence separately from the
formatted purchase order number.

The purchase order model must contain:

- id: Internal database primary key
- orderNumber: Unique business document number

Example:

id: 1
orderNumber: PO00001

Use an atomic database increment or appropriate
database locking inside a transaction.

Generate and assign the purchase order number
within the same transaction as order creation.

Enforce a unique database constraint on orderNumber.

Never generate purchase order numbers using:

- The frontend
- JavaScript localStorage
- The number of existing records
- COUNT(\*) + 1
- MAX(id) + 1 without concurrency protection
- User-submitted values

Prevent duplicate purchase order numbers when
multiple users create orders simultaneously.

Reject client requests attempting to manually
provide or modify the purchase order number.

## 37.5 Other Document Numbers

Use independent automatic sequences for quotations
and shipments.

Purchase Orders:

PO00001
PO00002
PO00003

Quotations:

QT00001
QT00002
QT00003

Shipments:

SH00001
SH00002
SH00003

Each document type must maintain its own
independent sequence.

## 37.6 Required Tests

Verify that:

- The first generated purchase order is PO00001.
- The second generated purchase order is PO00002.
- Concurrent creation produces unique numbers.
- Editing an order preserves its number.
- Cancelling an order preserves its number.
- Copying an order generates a new number.
- Users cannot override generated numbers.
- Numbering continues across calendar years.
- Failed creation transactions do not advance
  the committed sequence.

# 38. BACKEND ARCHITECTURE

Use feature-based modules.

Each business module should contain:

- Routes
- Controllers
- Services
- Repositories where appropriate
- Validation schemas
- Types
- Tests

Controllers handle HTTP requests and responses.

Services contain business logic and workflow rules.

Repositories handle database access when
a separate data access layer is beneficial.

Use centralized error handling.

Create consistent API response structures.

Provide meaningful application errors.

Use appropriate HTTP status codes.

Do not expose Prisma errors or internal stack traces
to end users.

---

# 39. REST API

Base URL:

/api/v1

## Purchase Orders

GET /purchase-orders
GET /purchase-orders/:id
POST /purchase-orders
PATCH /purchase-orders/:id

POST /purchase-orders/:id/copy
POST /purchase-orders/:id/submit
POST /purchase-orders/:id/approve
POST /purchase-orders/:id/return
POST /purchase-orders/:id/cancel
POST /purchase-orders/:id/reactivate

## Purchase Order Lines

POST /purchase-orders/:id/lines
PATCH /purchase-orders/:id/lines/:lineId
DELETE /purchase-orders/:id/lines/:lineId

## Receiving

GET /purchase-orders/:id/receipts
POST /purchase-orders/:id/receipts
POST /purchase-orders/:id/receive-all
POST /receipts/:id/reverse

## Purchase Order Documents

GET /purchase-orders/:id/pdf
POST /purchase-orders/:id/send-email
GET /purchase-orders/:id/attachments
POST /purchase-orders/:id/attachments

## Additional Resources

/suppliers
/customers
/products
/product-categories
/price-lists
/departments
/quotations
/shipments
/carriers
/users
/roles
/permissions
/audit-logs
/settings

Use dedicated business action endpoints
for protected workflow transitions.

Implement pagination, sorting and filtering
on relevant collection endpoints.

Document API contracts using OpenAPI.

---

# 40. PROJECT STRUCTURE

Use the following initial project structure:

procura/
frontend/
src/
app/
router/
providers/
config/

      assets/

      components/
        ui/
        layout/
        forms/
        tables/
        dialogs/
        workspace/

      features/
        home/
        purchase-orders/
        quotations/
        shipments/
        suppliers/
        customers/
        products/
        price-lists/
        registers/
        administration/
        authentication/

      hooks/
      services/
      types/
      utils/
      mocks/
      styles/

    package.json
    tsconfig.json
    vite.config.ts

backend/
prisma/
schema.prisma
migrations/
seed.ts

    src/
      config/

      modules/
        purchase-orders/
        quotations/
        shipments/
        suppliers/
        customers/
        products/
        authentication/
        users/
        documents/

      middleware/
      errors/
      lib/
      utils/

      app.ts
      server.ts

    package.json
    tsconfig.json

docs/
architecture.md
database.md
api.md
business-rules.md
security.md
development-roadmap.md

AGENTS.md
README.md
.gitignore
.env.example

Create folders when required by implemented features.

Avoid creating unnecessary empty files.

---

# 41. REUSABLE FRONTEND COMPONENTS

Create reusable components where appropriate.

## Application Components

- AppShell
- TopNavigation
- ApplicationMenu
- ActionToolbar
- ModuleButton
- WorkspaceLayout
- ResizableWorkspace
- WorkspacePanel
- StatusNavigation
- StatusButton
- FilterBar
- DataTable
- SummaryPanel
- AttachmentPanel

## Form Components

- FormField
- SearchableCombobox
- SupplierSelector
- CustomerSelector
- CurrencyInput
- DatePicker
- EditableLineTable
- CheckboxField
- TextAreaField

## Dialog Components

- ConfirmationDialog
- PurchaseOrderDialog
- QuotationDialog
- ShipmentDialog
- ReceivingDialog
- SupplierLookupDialog
- AttachmentDialog

## Feedback Components

- LoadingState
- EmptyState
- ErrorState
- UnsavedChangesDialog

Avoid unnecessary abstractions.

Keep business-specific logic outside generic
UI components.

---

# 42. STATE MANAGEMENT

Use TanStack Query for server state.

Use React component state for temporary UI state.

Use React Hook Form for form state.

Use URL parameters for:

- Selected status
- Search filters
- Pagination
- Sorting

Use browser storage only for non-sensitive
user preferences such as:

- Column widths
- Column visibility
- Panel dimensions
- Table page size
- Interface preferences

Do not introduce Redux or another global state
library unless a demonstrated requirement exists.

Invalidate and refresh relevant queries after
successful mutations.

Handle loading, empty and error states consistently.

---

# 43. KEYBOARD SHORTCUTS

Support keyboard-based workflows.

Ctrl+S:
Save the current document.

Escape:
Close a dialog safely.

Enter:
Open a selected record when a table has focus.

Arrow Up and Arrow Down:
Navigate table records.

Tab and Shift+Tab:
Navigate form fields.

Delete:
Request deletion of an editable selected line.

Ctrl+Click:
Select multiple order lines.

Do not override essential browser shortcuts
outside relevant application contexts.

Support accessible focus management inside dialogs.

Restore focus to the previous element when
closing a dialog.

---

# 44. AUDIT HISTORY

Provide View History in each module. Authorized users can filter the Audit Log by PO, QT or SH number, module, action, username, current user department and inclusive Oslo dates.

- Sort by event timestamp before pagination, newest first by default. Break ties by event ID in the same direction.
- Keep filters and direction in the URL. Reset to page one when changing direction.
- Show compact single-line entries with Oslo time in `dd.MM.yyyy HH:mm:ss` format. Emphasize the first date on each page and each change of day.
- Allow one expanded event at a time. Show the event ID, action code, UTC timestamp and available status code. Keep raw audit payloads private.

Record important business actions.

Include:

- Entity type
- Entity ID
- Document number
- Action
- Previous status
- New status
- Previous values where relevant
- New values where relevant
- User
- Timestamp
- Reason

Track:

- Creation
- Modification
- Submission
- Approval
- Return for correction
- Cancellation
- Reactivation
- Receiving
- Receipt reversal
- Document generation
- Email sending
- Attachment changes

Provide a read-only history dialog for
authorized users.

Do not allow ordinary users to modify audit records.

Never include passwords, authentication credentials
or sensitive secrets in audit logs.

---

# 45. PDF AND EMAIL FUNCTIONALITY

Support generating:

- Purchase Orders
- Customer Quotations
- Packing Lists
- Shipping Labels

Documents must support:

- Company logo
- Company information
- Document number
- Document date
- Supplier or customer information
- Product lines
- Prices where appropriate
- Currency
- Totals
- External messages
- Contact information
- Page numbering

Support English and Norwegian documents.

Allow users to preview documents before sending.

Keep internal comments and internal justifications
out of external documents.

Preserve generated document versions.

Record document generation and email sending.

Use a development email preview or test adapter.

Do not send real emails during development unless
explicitly configured and authorized.

---

# 46. MOCK DATA

Begin frontend development with realistic fictional
laboratory and procurement data.

Create at least:

- 40 purchase orders
- 20 quotations
- 15 shipments
- 15 suppliers
- 15 customers
- 40 products and services
- 6 departments
- 10 fictional users

Distribute purchase orders across all five statuses.

Include:

- Draft orders
- Pending orders
- Approved orders
- Partially received orders
- Fully received orders
- Cancelled orders
- Orders with multiple lines
- Orders with attachments
- Orders using different currencies
- Orders linked to LIMS job references
- External laboratory analysis orders
- Laboratory equipment orders
- Calibration services
- Consumable purchases

Use fictional company names and personnel.

Never use confidential production data.

Keep mock data behind typed service interfaces.

During prototyping, allow local persistence
of fictional demonstration data.

Make it possible to replace mock services with
REST API services without rebuilding the UI.

Clearly separate mock mode from production mode.

---

# 47. TESTING REQUIREMENTS

## Unit Tests

Test:

- Purchase order creation
- Mandatory field validation
- Status transitions
- Approval permissions
- Prevention of self-approval
- Purchase order calculations
- Currency conversion
- Partial receiving
- Complete receiving
- Receipt reversal
- Cancellation
- Document numbering
- Quotation revisions
- Access restrictions

## Frontend Tests

Test:

- Status button navigation
- Correct status button colours
- Neutral purchase order rows
- Table filtering
- Row selection
- Updating summary panels
- Opening purchase order dialogs
- Editing order lines
- Unsaved changes
- Disabled actions
- Keyboard interaction

## Integration Tests

Test:

- Database transactions
- API validation
- Authentication
- Authorization
- Concurrent updates
- Duplicate submissions
- Receiving transactions
- Document generation
- File access restrictions
- Audit history creation

Use a separate test database.

Never run destructive integration tests against
production data.

## End-to-End Tests

Test the complete workflow:

1. Create a purchase order.
2. Save it as a draft.
3. Submit it for approval.
4. Approve it as another authorized user.
5. Register a partial receipt.
6. Receive the remaining quantities.
7. Verify the order appears under Received.
8. Create a customer quotation.
9. Register a shipment.
10. Verify saved information after refreshing.

---

# 48. DEVELOPMENT ROADMAP

Implement the application incrementally.

Each phase must produce a working and testable result.

## Phase 1 – Project Foundation

- Initialize React and TypeScript.
- Configure Vite.
- Configure Tailwind CSS.
- Configure ESLint and Prettier.
- Configure routing.
- Establish design tokens.
- Create application shell.
- Create reusable base components.

## Phase 2 – Homepage

- Company information.
- Three main module buttons.
- Horizontal navigation.
- Homepage footer.
- Responsive layout.

## Phase 3 – Purchase Order Workspace

- Menu bar.
- Action toolbar.
- Five coloured status buttons.
- Search filters.
- Main purchase order table.
- Summary panel.
- Order line table.
- Attachment panel.
- Resizable workspace.
- Realistic mock records.

## Phase 4 – Purchase Order Details

- Purchase order details dialog.
- Supplier lookup.
- Internal information.
- Supplier messages.
- Internal justification.
- Control flags.
- Editable order lines.
- Price calculations.
- Save and close functionality.

## Phase 5 – Purchase Order Workflow Prototype

- Draft creation.
- Submission for approval.
- Approval.
- Return for correction.
- Cancellation.
- Reactivation.
- Partial receiving.
- Complete receiving.
- Receipt reversal.

Use fictional data and simulated user roles.

## Phase 6 – Backend Foundation

- Node.js.
- Express.
- TypeScript.
- MySQL.
- Prisma.
- Database configuration.
- Database schema.
- Migrations.
- Seed data.
- Centralized error handling.
- Authentication.
- Authorization.

## Phase 7 – Purchase Order Backend

- Purchase order API.
- Purchase order services.
- Business rule validation.
- Approval workflow.
- Receiving services.
- Database transactions.
- Audit logging.
- Automated backend tests.

## Phase 8 – Frontend and Backend Integration

- TanStack Query integration.
- Replace mock purchase order services.
- Database persistence.
- API error handling.
- Loading states.
- Authentication integration.
- Permission-based actions.

## Phase 9 – Master Data

- Suppliers.
- Customers.
- Departments and cost centres.
- Company and document settings.
- Monthly currency rates and VAT settings.

## Phase 10 – Customer Quotations

- Quotation workspace.
- Quotation details.
- Pricing.
- Revisions.
- Customer acceptance.
- PDF generation.

## Phase 11 – Shipments

- Shipment workspace.
- Shipment details.
- Package registration.
- Shipping labels.
- Packing lists.
- Tracking references.

## Phase 12 – Documents and Communication

- File storage.
- PDF generation.
- Email integration.
- Document templates.
- External document languages.

## Phase 12.1 – Connected workflows

- A. Maintain current requirements, README and API documentation.
- B. Manage approval coverage in Administration → Departments → PO Approvers.
- C. Link accepted quotation revisions to rechargeable POs and POs to shipments within access rights.
- D. Allow standalone shipments or editable supplier prefill from approved or received POs. Capture purpose. Block PO cancellation while linked shipments are draft, ready or shipped.
- E. Keep categorized supporting PDFs internal, separate from supplier quotes and generated documents. Confirm and audit removal.
- F. Provide document history and cross-module audit search.
- G. Explain restricted modules and use in-app confirmations for ordinary actions.
- H. Provide contextual Help and a practical User Manual.

## Phase 12.2 – API performance and resume checkpoint

Resume after any interruption from the first unfinished item. Check Git status
and preserve work in progress. Baseline commit 3e3dde5. Use only the isolated
local test database for benchmarks. Keep authorization and financial checks live.

- [x] A. Paginate and filter quotations on the server, including Oslo expiry and revision access.
- [x] B. Reduce repeated database work without caching permissions between requests.
- [x] C. Reduce lookup work on workspace load and refresh.
- [x] D. Check query plans and add targeted indexes where justified.
- [x] E. Reduce list response sizes.
- [x] F. Tune frontend caching and background refresh.
- [x] G. Optimize audit searches.
- [x] H. Add performance monitoring and run representative load tests.

### Phase 12.2 checkpoint

Deploy the API and frontend together. The audit migration is applied to local
development and test databases. It indexes quotation numbers and preserves the
original audit details. Use authorized detail requests for individual documents.
Preserve Oslo quotation expiry, revision access, live permission checks, manual
refresh and clearing protected caches on logout.

See README for the isolated 20-session benchmark and its limits. During QA,
check larger editor directories and PO sorts that still fetch multiple pages.
The sampled shipment query used the primary index. Recheck plans as data grows.

## Phase 13 – Quality Assurance

### Local review completed 26 December 2026

- Both production builds, TypeScript checks, 42 backend and 49 frontend unit
  tests, isolated MySQL integration, ESLint and dependency audits passed.
  Two React Compiler warnings remain for TanStack Table.
- Preserve the concurrent approval regression test. Only one review of the
  same version may succeed. One approval event must identify the actual reviewer.
  Recheck live grants even when a username remains in the general reviewer list.
- Preserve line rounding, separate reverse VAT, rate snapshots and separate
  receipt reversals. A delivered shipment must never receive PO lines or
  change an accepted customer quotation.
- Use explicit external document fields. Internal comments, internal job
  numbers, recharge links and shipment costs stay out of external outputs.
  User-entered supplier and customer text requires human review.
- Clear protected queries on logout, expiry and changes of identity or access.
  Keep accessible status labels on the shared spinner and respect reduced motion.
- Chromium smoke checks covered linked navigation, cache refresh, keyboard
  entry and Escape, dialog bounds at four desktop sizes, and sign-out.

### Accepted registration improvements

- Keep optional fields expandable and reveal saved values when reopening drafts.
  Description shortcuts fill blank fields only, using text already visible on the
  same external document. Keep internal notes and job numbers private.
- Save pasted PO job numbers directly. Keep the supplier-facing LIMS field
  separate. Choosing an accepted quotation can fill the customer and reference.
- Preserve manually chosen quotation expiry dates. Default new offers to 30
  calendar days from issue. Duplicated lines remain independently editable.
- Keep standalone customer shipments available. Only prefill an empty recipient
  when linking a PO. Duplicate packages without sample IDs or package references.
- The follow-up passed 54 frontend tests, the production frontend build, isolated
  MySQL integration and Chromium draft and keyboard checks at four desktop sizes.

### Remaining release checks

Review deployment configuration, backup restoration and migration rollback
in staging. Keep production upload restrictions until scanner integration
is validated. Complete cross-browser, screen-reader and zoom checks before
claiming accessibility conformance. See README for the local verification scope.

---

## Expanded roadmap after Phase 13

Follow the branch workflow above for each phase. The unchecked items are planned.
After verification, record checks, limitations and the next unfinished item.

Prioritize user access, master data, essential daily workflows and communication,
then security, release testing and deployment. Schedule reports and optional
integrations according to business needs. The roadmap alone does not authorize
sending messages, enabling production uploads or deploying the application.

## Phase 14 – User and access management

Use **Administration → Users & Permissions** for accounts and access.
Enforce permissions on the server and audit administrative changes.

- [x] 14.1 Create and edit users, assign departments, and deactivate or reactivate accounts. Preserve historical ownership and prevent administrator lockout.
- [x] 14.2 Support password changes, resets and account recovery. Verify that deactivated accounts lose access.
- [x] 14.3 Assign roles and manage permissions. Show effective access for each user and test denied actions.
- [x] 14.4 Move the three company-wide approver assignments from `PO_GENERAL_APPROVERS` into Administration. Preserve department routing and existing pending assignments during migration.
- [x] 14.5 Set individual approval limits in NOK and guard pending approval coverage.
- [ ] 14.6 Show last login and account activity to authorized administrators.

Retain exclusive named approval, shared approval when no name is selected,
returns by any eligible independent reviewer and the prohibition on self-review.
Verify that a change of approvers cannot leave pending orders without a reviewer.

### Phase 14.4–14.5 verification and remaining gaps

- Verify routing changes with existing sessions, an ineligible reviewer, duplicate
  choices, stale edits, named pending orders and a switch back to department rules.
  The MySQL suite and Chromium checks cover these cases across the two test paths.
- Test one øre above the maximum, equality, saved FX rates, shared and named
  orders, delegates, access changes and returns for correction.
- The audit log records authentication
  events but the user directory still lacks a last-login field and activity view.
- Keep purchase categories separate from retired catalogue data. Carrier names,
  services and units are still manual. Address these under Phase 15.
- Browser checks during development are local. A committed Playwright suite,
  GitHub Actions checks, staging recovery and production scanning remain open.

## Phase 15 – Master data management

Extend existing registers and settings. Keep historical documents unchanged
when defaults change. Retain manual lines and the retired catalogue decision.

- [ ] 15.1 Manage purchase categories.
- [ ] 15.2 Manage carriers and shipping services.
- [ ] 15.3 Manage units of measurement while retaining whole item quantities.
- [ ] 15.4 Manage reusable delivery and return addresses.
- [ ] 15.5 Manage payment terms and customer defaults.
- [ ] 15.6 Extend reusable supplier and customer message templates in both document languages.
- [ ] 15.7 Manage application defaults and document how personal settings override them.

## Phase 16 – Everyday workflows

- [ ] 16.1 Add personal preferences and default values.
- [ ] 16.2 Save and reuse searches and filters.
- [ ] 16.3 Mark favourite suppliers and customers.
- [ ] 16.4 Create reusable order and quotation templates. Clear transaction identifiers and review copied dates and prices.
- [ ] 16.5 Recover unsaved drafts without exposing them to another user or overwriting newer versions.
- [ ] 16.6 Complete keyboard shortcuts and focus handling from section 43.
- [ ] 16.7 Warn about potential duplicate orders while allowing legitimate repeat purchases.
- [ ] 16.8 Support appropriate batch actions with authorization and clear results for each record.

## Phase 17 – Notifications and communication

Keep notifications discreet and preserve the compact homepage.

- [ ] 17.1 Notify eligible reviewers about approval requests and creators about returns and approvals.
- [ ] 17.2 Add reminders for overdue POs, expiring quotations and outstanding shipment deliveries.
- [ ] 17.3 Integrate explicitly authorized outbound email and delivery history. Preserve local previews during development and prevent duplicate sends.

## Phase 18 – Search, reporting and export

Use dedicated filterable tables. Apply the same record and field permissions
to searches, reports and exports as to the source modules.

- [ ] 18.1 Search across PO, QT and SH numbers.
- [ ] 18.2 Export authorized results to Excel and CSV.
- [ ] 18.3 Report purchases by department, supplier and period, outstanding deliveries and rechargeable expenditure.
- [ ] 18.4 Report quotation acceptance by revision and shipment costs by currency and period.

## Phase 19 – Security and data protection

- [ ] 19.1 Integrate attachment malware scanning and verify that unsafe or unscanned production uploads remain blocked.
- [ ] 19.2 Implement database and document backups and demonstrate restoration in isolation.
- [ ] 19.3 Agree and implement retention policies for records, documents and logs.
- [ ] 19.4 Add session administration and revocation.
- [ ] 19.5 Review security logging, monitoring and audit integrity.
- [ ] 19.6 Review production secrets, access and rotation procedures.
- [ ] 19.7 Evaluate Microsoft Entra ID through OpenID Connect if required.

## Phase 20 – Testing and release readiness

- [ ] 20.1 Commit a repeatable Playwright suite covering section 47 and the linked quotation, PO and shipment workflow.
- [ ] 20.2 Run builds, type checks, linting and automated tests through GitHub Actions.
- [ ] 20.3 Verify supported browsers, keyboard navigation, screen readers and zoom through 200%.
- [ ] 20.4 Repeat the Phase 12.2 benchmark with larger datasets and representative reads and writes.
- [ ] 20.5 Rehearse migrations, rollback and recovery in staging.
- [ ] 20.6 Complete user acceptance testing by role and record outstanding release risks.

## Phase 21 – Production deployment

- [ ] 21.1 Prepare staging and a separate production database without demo accounts or fictional data.
- [ ] 21.2 Configure the domain, HTTPS, proxy, cookies and application origins.
- [ ] 21.3 Automate deployment and document release verification and rollback.
- [ ] 21.4 Configure monitoring, alerts, scheduled backups and periodic restore checks.
- [ ] 21.5 Finish administrator documentation and the employee user manual.
- [ ] 21.6 Obtain release approval, deploy and verify the core workflows.

### Optional future integrations

Consider LIMS, accounting or ERP, electronic invoicing (EHF), Microsoft 365,
carrier APIs and barcode or QR code support after evaluating operational needs.
The core workflows must remain usable without these integrations.

---

# 49. DEFINITION OF DONE

The application is complete when an authorized user
can perform the following workflow:

1. Sign in.
2. Open the simple homepage.
3. Select Purchase Orders.
4. Navigate using the five coloured status buttons.
5. Search and filter purchase orders.
6. Select an order.
7. View related information and purchase order lines.
8. Open the detailed purchase order dialog.
9. Create a new purchase order.
10. Enter manual lines for goods or services.
11. Calculate totals automatically.
12. Save a draft.
13. Submit an order for approval.
14. Approve an order as another authorized user.
15. Generate a purchase order PDF.
16. Save a local supplier email preview.
17. Register partial receiving.
18. Register complete receiving.
19. Review historical purchase orders.
20. Create and manage customer quotations.
21. Create and manage shipments.
22. Upload and retrieve attachments.
23. Review audit history.
24. Refresh the application without losing saved data.
25. Sign out securely.

---

# 50. MANDATORY CODING AGENT INSTRUCTIONS

Before implementing any feature:

1. Read AGENTS.md.
2. Inspect the existing project structure.
3. Understand existing functionality.
4. Follow established architectural conventions.
5. Preserve existing working functionality.
6. Reuse existing components where appropriate.
7. Keep business logic separate from presentation.
8. Use strict TypeScript.
9. Maintain consistent naming.
10. Avoid unnecessary dependencies.
11. Avoid unrelated refactoring.
12. Validate security-sensitive operations.
13. Never silently remove existing functionality.
14. Never overwrite existing user data.

## Non-Negotiable Design Requirements

- No dashboard.
- No KPI cards.
- No permanent sidebar.
- No coloured table rows.
- No coloured status badges.
- No coloured order lines.
- No unnecessary decorative elements.
- English user interface.
- Neutral Silver and Slate design.
- Five coloured purchase order status buttons.
- Yellow Pending button.
- Green Approved button.
- Blue Received button.
- Red Cancelled button.
- Silver-grey My New button.
- Identical workspace layout for every order status.
- Large purchase order details dialog.
- Compact enterprise data tables.
- Horizontal navigation.
- Efficient desktop workspace.

## Code Quality

- Prefer small, focused components.
- Avoid excessively large components.
- Avoid unnecessary useEffect hooks.
- Avoid duplicated business logic.
- Avoid unnecessary global state.
- Use meaningful variable names.
- Use explicit return types where beneficial.
- Avoid TypeScript assertions that bypass validation.
- Do not disable TypeScript or ESLint rules
  to hide implementation problems.
- Do not introduce unused dependencies.
- Remove unused imports.
- Keep API contracts consistent.
- Write tests for important business rules.

## Verification After Each Phase

After completing each development phase:

1. Run TypeScript checks.
2. Run relevant automated tests.
3. Run linting.
4. Run the production build.
5. Fix introduced errors.
6. Verify the visual layout.
7. Verify responsive behaviour.
8. Verify accessibility and keyboard navigation.
9. Summarize implemented functionality.
10. List created and modified files.
11. Explain remaining limitations.
12. Recommend the next development phase.

Do not claim that a feature is complete unless
it has been implemented and verified.

Do not implement future phases prematurely.

Do not introduce functionality outside the agreed
scope of the current development phase.

Maintain the project as a professional, secure,
scalable and maintainable enterprise application.
