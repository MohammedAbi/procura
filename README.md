# Procura

Procura is an internal application for laboratory and technical service teams to manage purchase orders, customer quotations and shipments.

## Find your workflow

| I want to | Start here |
| --- | --- |
| Send a customer an offer | [Customer quotations](#customer-quotations) and [acceptance evidence](#acceptance-and-supporting-documents) |
| Buy goods or outsource a service | [Purchase order workspace](#purchase-order-workspace), [approvals](#company-wide-po-approval) and [receipts](#working-with-selected-items) |
| Send samples or return items | [Shipments](#shipments) and [documents](#documents-and-communication) |
| Manage the application | [Administration](#administration-and-navigation), [suppliers](#supplier-register), [customers](#customer-register), [exchange rates](#monthly-exchange-rates) and [audit log](#reviewing-the-audit-log) |
| Install or maintain Procura | [Backend](#backend-installation), [frontend](#frontend-installation), [tests](#backend-checks), [API](docs/openapi.yaml) and [performance](#api-performance) |

A quotation records what the customer pays. A purchase order records what the supplier charges. A shipment tracks a physical delivery. Each can stand alone. For outsourced work, follow the [connected workflow](#connected-workflows). Confirming delivery leaves the PO open until someone records receipt of the goods or service.

## Project status

The Phase 13 functional and permissions review and the everyday registration improvements are complete locally. Phase 14.3 adds role and permission management. Phase 14.4 moves company-wide PO approvers into Administration. Phase 14.5 adds individual NOK limits. Last login and account activity are next. This is a development build. Email stays local and production PDF uploads remain disabled pending malware scanning.

For an existing local installation, start the API with `npm run dev` in `backend/` and the web app with `npm run dev` in `frontend/` in a second terminal. Open [Procura](http://localhost:5173). Use **Help** in each module for step-by-step instructions.

For a new installation, follow [Backend installation](#backend-installation) and [Frontend installation](#frontend-installation). See [AGENTS.md](AGENTS.md) for the current scope and [OpenAPI](docs/openapi.yaml) for the API contract.

### Everyday registration

Fields share row heights to keep neighboring controls aligned when hints wrap. In **Sender and Transport**, choose **Show tracking and shipping date** to enter dispatch details early. Use **Tab** to move down each group and **Escape** to close a form.

Start with the recipient and the work or goods. The description shortcuts fill empty fields once. Review the result after changing any lines. They only use text already intended for that document.

| Task | Shortcut |
| --- | --- |
| Quote similar analyses | Enter one line, choose **Duplicate Last Line**, then adjust the method and price. **Use lines as description** uses the description or analysis from each line. On new quotations the expiry follows the issue date by 30 days until you edit it. |
| Register a purchase | Paste internal LIMS numbers separated by commas or new lines. Saving captures them directly. **Use my name** enters your name as the person the supplier should contact. **Use lines as order description** copies visible line descriptions. |
| Recharge a customer | Tick **Recharge to Customer** and select the accepted quotation first. Check the automatically filled customer and reference. Expand **Supplier quotation number, date and PDF** separately for the supplier’s offer. |
| Send samples | Use **Recipient lookup** for a customer or supplier. A PO is optional and fills only an empty recipient. **Duplicate Last Package** keeps measurements and quantity. Check the packed weight and enter new IDs and references. **Use packages as contents** copies distinct descriptions. |
| Record dispatch | Leave tracking and shipping date until **Register Shipment** if you do not have them yet. Expand the internal section for shipping cost, job numbers or staff notes. |

When you reopen a draft, sections containing saved supplier offers, internal notes or tracking details open automatically. Check the visible description and any copied prices or weights before submitting.

The registration update passed 54 frontend unit tests and the isolated MySQL integration suite. Chromium checks covered saving and reopening drafts, keyboard access and layouts from 1366×768 to 2560×1440.

### Local workflow checks

| Module | Demo account | What to verify |
| --- | --- | --- |
| Purchase Orders | DEMO01 → DEMO02 → DEMO03 | Submit a draft, approve with a different user, then review the PDF and save a local email preview. |
| Quotations | DEMO07 | Create a draft, preview the PDF, record it as sent and register customer acceptance. |
| Shipments | DEMO08 | Register outgoing samples, mark ready, preview labels and reopen the archived packing list after dispatch. |
| Administration | DEMO10 | Review document templates and search audit history by PO, QT or SH number. |

Demo passwords come from the local seed configuration. Record numbers vary by database. A customer quotation can be linked to a rechargeable purchase order after acceptance. Shipments can be created independently.

## Connected workflows

For an existing development installation, run `npm run migrate` and `npm run generate` in `backend` and restart the API. Leave existing users and records in place.

1. Open **Administration → Departments → PO Approvers**. Check the active reviewers. In department mode, choose a primary and optionally an alternate or a delegate with an inclusive Oslo end date. In company-wide mode, administrators select three reviewers for all departments. Submission requires an approver other than the creator.
2. Open an accepted customer quotation in **Quotations**. In **Purchase Orders → New Order**, enable **Recharge to Customer** and select that revision. Enter supplier prices separately. Save, submit and have another eligible user approve. Follow the linked numbers with an account authorized for the destination.
3. Select the approved PO and open **Supporting Documents** in Attachments. Upload a test PDF under the appropriate category. Supporting documents stay internal. Check **View History** after upload or removal.
4. As Logistics, select an approved or received PO and click **Create Shipment**. Check the prefilled recipient, choose **External Analysis** and save a draft. Follow its PO link back. Draft, ready and shipped records prevent PO cancellation. Use **New Shipment** for independent deliveries.
5. Open **Administration → Audit Log** and search by PO, QT or SH number. Dates use Oslo time and department refers to the actor’s current department. Use **Help** inside a module for its walkthrough.

## Customer quotations

Open [Quotations](http://localhost:5173/quotations) with the Sales account DEMO07. The API requires `quotations.manage`. For existing local installations with demo customers, run `npm run migrate` and `npm run seed -- --quotations-only` in `backend`. Seeding adds 20 fictional quotations across the seven views only when there are no quotations.

1. Choose **New Quotation** and an active customer. Review the contact, address, department, payment terms, currency and dates. The default validity is 30 days.
2. Enter manual analysis or service lines. Prices exclude VAT. The server rounds each discounted line to two decimals before summing. Save with Ctrl+S. **Copy to New** resets dates, reference and internal comments and assigns a new number on save.
3. Select a row and choose **Preview PDF** or **Print**. The document includes external information only. Choose **Preview Email** and then **Save Preview and Mark Sent** to record a local preview. No outbound mail is delivered. Expand the saved preview below the lines to review it.
4. Mark a sent quotation Under Review or register acceptance or rejection. Decisions and cancellations require a reason. Sent and under-review quotations expire after the valid-until day in Oslo.
5. **New Revision** keeps the QT number, increments the revision and creates a draft with fresh dates. Select a previous revision below the table to inspect its locked contents, PDF and local email preview.

## Acceptance and supporting documents

Run `npm run migrate` and `npm run generate` from `backend` before starting an existing local installation. Use `npm run migrate:test` for the separate test database.

1. In Quotations, select a Sent or Under Review revision. Choose **Register Acceptance** and enter the customer's acceptance date and a reason. The date must be within the validity period and no later than today in Oslo. An optional customer confirmation or PO number is searchable separately from the original customer reference.
2. Attach supporting PDFs during acceptance or use **Attach PDF** on the current Sent, Under Review or Accepted revision. Save email confirmations as PDF. The limit is five files and 5 MiB combined per revision. Check the file and revision first. Evidence is retained without an edit or delete action.
3. Open **View Details** to download files and see the revision history, including who recorded acceptance and when. The customer acceptance date and the audit timestamp are separate. Older acceptances with no date or confirmation show “Not recorded”.

The evidence, decision details and history are internal to authorized quotation users. They are excluded from external documents and are never carried over to another revision. Uploads require a malware scanning integration before production use and are blocked in production until then. Acceptance without a file remains available.

## Optional links between quotations and purchase orders

Sales can enter internal LIMS job numbers on a draft quotation or open an accepted quotation and use **Save LIMS Numbers**. Enter up to 100 distinct numbers separated by commas. Search quotations by job number. Revisions retain these references and copies clear them. Updating accepted job references preserves the issued PDF and email preview. The references are stored locally without a live LIMS connection.

Multiple purchase orders can reference the same accepted revision. Changing customers clears the link. Linking a quotation leaves supplier pricing and LIMS fields unchanged. Only the supplier-facing LIMS field appears on the supplier PDF.

## Purchase order workspace

If you have a supplier offer, expand **Supplier quotation number, date and PDF** under Supplier Information to record it. For rechargeable purchases, enable **Recharge to Customer**. Select an accepted quotation to fill the customer and customer reference, or choose a customer first to filter quotations. Clearing the customer resets the link. The project number remains editable. Recharge details are internal.

Open an accepted quotation to see linked PO numbers and statuses for that revision. Draft visibility, supplier names and net costs follow PO read permissions. These internal links stay off customer documents.

Review supplier-facing text before submitting or approving. Procura warns when the registered customer name appears in checked text, including line descriptions. It cannot detect aliases or guarantee confidentiality. Review missing supplier address fields in the supplier register and confirm the order currency. Our Reference and supplier LIMS remain optional. Generating a new PDF preserves earlier versions.

Open `/purchase-orders` after signing in. My New shows your drafts. Status and filters are stored in the URL. The API filters and pages orders in ascending PO number by default. Click a heading to sort. For supplier reference, comment and control flags, the browser sorts the complete filtered result fetched in batches of 100.

Use the arrow keys on a selected row to move between orders. Enter opens the order dialog. Drag panel dividers or column edges to resize them. With a column header focused, use Alt and Left or Right to resize. Options provides column visibility and layout reset. Layout preferences are stored in this browser. Open Attachments to review archived PDFs and saved local email previews.

### Drafts and pricing

Use New Order, Copy to New or an order number to open the dialog. Only My New drafts can be edited. Save with Ctrl+S or use Save and Close. Escape closes the dialog with a prompt for unsaved changes. Copies start in My New after the first save and require delivery date and price review.

Legacy demo orders remain untouched in browser storage and are excluded from the live workspace. The application stores only layout preferences locally.

React Hook Form manages fields and order lines. Changing the supplier or currency preserves existing numeric prices and discounts, so review them before saving. Decimal.js rounds each discounted line to two places before summing. The NOK preview uses the saved exchange rate when available and the current monthly rate for a new conversion. The backend calculates authoritative amounts and assigns permanent references for API-created orders.

### Local workflow test

Use the local seed password and sign out between accounts. Keep the Order Number filter set to the new reference to follow it across accounts.

1. Approve a supplier in Administration → Suppliers as DEMO03. Sign in as DEMO01. Create a Petroleum order with a listed supplier, category, description and at least one valid line. Save the draft, then submit it for approval. Investments need a CAR reference.
2. Sign in as DEMO02 to approve a Petroleum order from DEMO01. To test a correction first, choose Actions → Return for Correction, enter a reason and have DEMO01 resubmit before approval.
3. Sign in as DEMO08 (Logistics). Check one or more lines and choose Receive Item. Adjust the quantities before confirming. The order stays Approved until the final outstanding quantity is received. Receive Entire Order includes all outstanding lines.
4. Switch to DEMO03 (Purchasing Manager) to reverse all or part of an original receipt with a reason. The order returns to Approved. This role may also cancel pending or approved orders without active receipts and reactivate cancelled orders.
5. Expand Order history in the summary to inspect actions, quantities and reasons. Filters remain active across transitions. Clear My Orders when reviewing another user's orders.

The server checks permissions, department access and order versions. If another user changes an order, refresh and reopen it before retrying.

### Working with selected items

Check one or more rows in Order Lines, then choose the action. The dialog lists eligible items and identifies how many selected rows were excluded. Review the checked entries before confirming. Closing the dialog leaves the table selection intact.

- **Reverse Receipt** lets DEMO03 select received lines on Approved and Received orders. Each original receipt for a selected line starts checked. Clear any receipts to keep, adjust the quantities and enter a reason. The batch succeeds or fails together.
- **Comment on Item** appends a shared comment to selected outstanding approved lines for the owner, Logistics or Purchasing Manager.
- **Cancel Item** lets a Purchasing Manager cancel approved lines without active receipts. Enter a reason and keep at least one active line. Cancelled lines stay visible and are excluded from totals and subsequent receipts.

## Manual purchase orders and supplier quotations

Open Purchase Orders → New Order. Select a supplier, department and product category. Enter an order description and, if available, the supplier quotation reference and date. Check Document Language for the supplier. Keep internal notes in Justification.

Use positive whole numbers for PO and quotation quantities, receipts, reversals and shipment item counts. Prices, discounts, weights and dimensions accept decimal commas or points.

Use Add Line for each item or service. Enter a description, quantity, unit and unit price. Supplier item numbers and discounts are optional. For example, three analyses at NOK 500 with a 10% discount total NOK 1 350,00. The API recalculates totals in the order currency and NOK. Review prices if you change currency. See the monthly register for applicable rates.

Attach up to five quotation PDFs per order (5 MiB combined). Save the draft to persist additions or removals. Authorized reviewers can use View Quotation from the order, attachment panel or approval dialog. Copy to New clears quotation details and files. Apply the backend migration before testing. MySQL stores file bytes with the order and access follows order permissions. PDF checks cover format markers only. Production uploads are blocked pending malware scanning.

The React workspace uses TanStack Query to load authorized purchase orders and submit changes to the Express API. MySQL stores orders, receipts, reversals and audit history.

## Company-wide PO approval

In **Purchase Orders → New Order → Internal Information**, leave **Approver (optional)** at **Any general approver** for a shared queue. One independent reviewer with a sufficient limit can approve it. Any eligible independent reviewer can return it. Select a name to reserve approval for that person. All eligible general approvers can view pending orders and return them for correction with a reason. The selection stays in place on resubmission unless the creator changes it. Creators cannot review their own orders. A copied order starts with an open selection. The summary distinguishes the requested reviewer from the actual approver.

### Configure PO approvers (Phase 14.4)

1. Under **Administration → Users & Permissions**, ensure three active users in active departments have the Approver role. The standard seed has only two approvers.
2. Open **Administration → Departments → PO Approvers**. Choose **All departments** under **Approval routing** and select three distinct reviewers. An unavailable reviewer must be replaced before saving a company-wide list.
3. Enter your own administrator password, click **Save Routing** and confirm. Review the change in **Audit Log** by expanding the company approvers event. Changes apply on the next API request. Refresh any open workspace to see the current choices.
4. Choose **By department** to restore the saved primary, alternate, delegate and default department assignments. Check the coverage warning and confirm the switch.

Changing the list affects shared pending orders immediately. A pending named reviewer cannot be removed. Switching back is blocked if any named review is pending or a shared order would have no independent reviewer. Resolve those orders first. For drafts with an unavailable reviewer, clear or replace the selection before submission.

**Upgrade**. Run `npm run migrate` and `npm run generate` in `backend`, then start the API with the existing environment. On first startup only, Procura imports the three legacy `PO_GENERAL_APPROVERS` usernames in order. A blank setting starts in department mode. Verify the assignments in Administration before retiring the old setting. Later restarts read MySQL, including a saved switch to department mode. No reseeding or restart is needed for future routing edits.

### PO approval limits (Phase 14.5)

1. Go to **Administration → Users & Permissions → Manage permissions** for another user with the Approver role.
2. Under **PO approval limit**, keep **Unlimited** or choose **Set a maximum**. Enter a positive amount in NOK with at most two decimals, for example `50000,00`. Enter your own administrator password and confirm **Save Access → Update Access**. Standard access-change sign-out and recovery-code cancellation apply.
3. Check the limit in **Departments → PO Approvers**. Limits also appear beside company-wide reviewer names when creating a PO. Changes are recorded in the access audit history.

The maximum applies to one PO after discounts and before VAT. The server uses the saved exchange rate and rounds the net NOK amount to two decimals. A limit of 50 000,00 NOK permits 50 000,00 and blocks 50 000,01. Previously approved orders stay unchanged. Existing users start unlimited. Removing a role preserves its limit if the role is restored.

Company-wide and department approval use the same rule. A named reviewer must qualify. Clear the choice before submission to use shared approval. If nobody qualifies, save the draft and contact Administration. There is no automatic reassignment or self-approval. Reviewers can still return an order above their limit. A change that would remove the last eligible reviewer from a pending order is rejected.

## Purchase order VAT

Open Administration → Financial Settings as an administrator and save a default of 25%, 15%, 12% or 0%. The initial rate is 25%. This applies only to new lines. Copied and duplicated lines retain any saved VAT selection. Check each line against the supplier quotation. Country and currency never select the VAT treatment automatically.

Enter unit prices excluding VAT. Each discounted line is rounded to two decimal places, then VAT is calculated and rounded per line. Zero-rated and exempt purchases are separate choices. Reverse charge 25% records buyer-assessed VAT separately and adds nothing to the supplier payment. This option covers the 25% case only. Procura does not determine tax eligibility or file returns.

The order list, existing total and NOK conversion remain net of VAT. The editor, summary, approval dialog and supplier PDF show VAT and the payable total. VAT registration numbers appear when available. Existing orders without VAT retain their values and show Not recorded. Select VAT on any older draft lines before submission. Previously generated PDFs remain available.

System labels are English. New installations and installations with untouched document settings default to English. Administration → Documents preserves an explicitly configured language and offers Norwegian templates.

## Order and quotation review

Rechargeable drafts may be incomplete. Submission and approval require an active customer. Linking a quotation remains optional. **Already Ordered** records a purchase made before approval and requires a justification. Review supplier quote details and attachments after changing suppliers. Confidentiality warnings are advisory and apply to the application’s preview, print and download controls.

Changing a quotation currency keeps numeric unit prices unchanged. Confirm and review those prices before issuing. Sent and under-review quotations show expiry reminders for their final seven days, using the Oslo date.

## Shipments

Sign in as **DEMO08** (Logistics) and open [Shipments](http://localhost:5173/shipments). The module requires `shipments.manage`. Shipment numbering starts at SH00001 independently of orders and quotations.

For an existing installation, run `npm run migrate` and `npm run generate` from `backend`, then restart the API. Optional local demo data is available with `npm run seed -- --shipments-only`. This creates 15 fictional examples only if the shipment table is empty. For the separate local test database, use `npm run migrate:test` and `npm run test:integration`.

1. Choose **New Shipment**. Fill the recipient from Customers or Suppliers, or type a one-off address. A lookup copies contact details into the shipment. Editing the shipment leaves the register unchanged.
2. Optionally select an accessible approved or received PO and use its supplier as recipient. LIMS job numbers are optional. Shipments have no quotation dependency.
3. Enter the carrier, shipping method, contents and package details. Each row represents one physical package. Quantity counts items inside it. Enter dimensions in cm and packed weight in kg or g. Multiple packages may use different weight units. **Save Draft** keeps the record in your private **My New** view.
4. Choose **Mark Ready** to validate the address and packages and share the shipment with Logistics. Edit if necessary before dispatch. Reprint after changes. **Shipping Label** previews one A5 address label per package. **Packing List** previews an A4 contents list. The packing list includes sample IDs and package references. Both documents include handling instructions. Internal PO and LIMS fields, comments and shipping cost stay off both documents.
5. **Register Shipment** records actual dispatch. Enter the tracking number then or update it in **Shipped**. **Track Shipment** opens a carrier website for Bring, Posten, DHL, UPS or FedEx. No carrier booking, postage purchase or automatic status updates occur. Overdue shipments use the Oslo calendar date.
6. **Confirm Delivery** records the actual delivery date. Draft and ready shipments can instead be cancelled with a reason. **Copy to New** resets dates, tracking, internal references, sample IDs, cost and attachments. Review the copied address, handling instructions and contents.
7. **Attach PDF** retains internal shipment documents (up to five PDFs and 5 MiB combined). Production uploads remain disabled pending malware scanning. The history records changes, document generation and who performed each action.

## Documents and communication

Run `npm run migrate` and `npm run generate` in `backend` before restarting an existing API. The migration adds document storage and language fields. Generated files and saved previews are stored in MySQL. Include them in database backups.

Choose **Document Language** when editing a purchase order, quotation or shipment. This controls fixed headings and template text in English or Norwegian Bokmål. Check manual descriptions, addresses and messages separately. The application does not translate free text. Existing POs without an explicit document language retain English headings.

- **Purchase Orders** — As the creator or a purchasing manager (DEMO03), select an approved or received order and choose **Preview Email**. Review the address, template and attached PDF. **Save Local Preview** records a snapshot under the matching PDF in Attachments and creates an audit event. Editing the preview recipient leaves the supplier register unchanged.
- **Quotations** — As Sales (DEMO07), preview a draft PDF and review the email before recording the quotation as sent. New revisions inherit the language.
- **Shipments** — As Logistics (DEMO08), open a ready, shipped or delivered shipment. Preview **Shipping Label** or **Packing List**. The first preview archives that version. Reopen it under **Generated Documents** even after dispatch. Earlier unarchived versions cannot be reconstructed.

Email previews are local. No message is delivered and no SMTP credentials are needed.

## PDF filenames

New purchase order PDFs use the supplier and document date, for example `PO12334_Shell_121226.pdf`. Quotation downloads use the customer and quotation date, for example `QT00002_R2_Nordfjord_Marine_251226.pdf`. Dates use DDMMYY. The R2 suffix on the quotation number identifies revision 2. New draft previews carry a DRAFT watermark on every page. Issuing creates a separate PDF. Use Download for the suggested filename if the browser print dialog chooses another name.

## Purchase order PDF generation and preview

Under Order References, enter Our Reference Name (up to 150 characters) and an optional LIMS Number (up to 80 characters). Each appears separately on the supplier PDF when filled. Internal LIMS entries stay private. Copying clears both fields.

Install dependencies in both applications and run the backend generation and migration commands below. The server uses PDFKit with embedded DejaVu Sans fonts. PDF.js loads when the preview opens.

1. Select an approved or received order. Choose **Print → Preview PDF** to generate and archive the supplier document. The toolbar Print button opens the preview unless Direct Print is selected. **Print → Print Purchase Order** always requests printing.
2. Use the arrows to change pages, select zoom, or use Download. Escape closes the preview. Ctrl+P or Cmd+P requests the browser print dialog. If the browser blocks embedded printing, use Open PDF and print there.
3. Open **Attachments** to preview or download a specific saved revision. Order access controls apply to every request. A new revision is saved and audited only when the latest generation inputs change. Generating a document does not advance the order workflow.

The order’s Document Language field selects English or Norwegian Bokmål. The PDF uses the current company profile, uploaded logo, document title, footer and supplier address, together with the saved order description, delivery details, quotation reference, active lines, discounts, original currency totals and external supplier message. Review these fields before sharing. Internal justification, job references, cost centres, comments, NOK conversions and receipt history are excluded. Previous PDFs remain unchanged when settings or order lines change. Shipping labels and packing lists are available in Shipments.

## Administration and navigation

Use Administration in the header to access company information, departments, suppliers, financial settings and documents. Company details and supplier message templates display the same configuration used on Home and in purchase orders. Users and Permissions requires users.read and shows role assignments and permissions with roles.read. Audit Log requires audit.read and shows a chronological summary of events, newest first. Audit entries are read-only.

### User management (Phase 14.1)

Run `npm run migrate` and `npm run generate` in `backend` before starting an existing installation. The migration grants `users.manage` to the Administrator role. Existing accounts and passwords are preserved.

1. Open **Administration → Users & Permissions**. Search by username, display name or department and filter by status.
2. Choose **New User**. Enter a unique username, display name, active department and matching password of at least 16 characters. Click **Create User**. The account starts active as an Employee. Share the password privately.
3. Click a username to change the display name, department or status. Choose **Save Changes** and confirm any status change. A department or status change invalidates existing sessions. Reactivation preserves roles and the password.
4. Check **Audit Log** for the actor and affected username. Deactivation preserves record ownership. Resolve pending assignments first if the change would leave a named order or review queue without an eligible approver.

Only an administrator with management access can change accounts. Another administrator must change your own department or status. Usernames are permanent.

### Roles and permissions (Phase 14.3)

Apply migrations and regenerate Prisma before restarting the backend. The migration adds individual grants and gives Administrators `roles.manage`. It preserves existing role assignments.

1. Open **Administration → Users & Permissions**, find the user and click **Manage permissions**. Your own row has **View permissions**. Only another administrator can change your access.
2. Choose roles. Employee is required. Approver, Purchasing Manager, Logistics, Sales and Administrator add their existing permissions. Approval also requires an eligible department or company-wide assignment.
3. For a narrower task, select an additional permission. For example, **Manage customers** gives an Employee access to Customers without granting Quotations. Permissions included in a role are checked and locked. Saving removes overlapping individual grants. After removing a role, select any tasks that should remain.
4. Check **Access after saving**, enter your administrator password, click **Save Access** and confirm **Update Access**. The user must sign in again. Outstanding recovery codes are invalidated.
5. In **Audit Log**, search for **USER ACCESS CHANGED** and expand the event to compare assignments. Resolve any named or otherwise uncovered pending approvals before removing a required Approver.

Individual grants cover customers, quotations, shipments, supplier management, exchange rates, receipt registration and reversal. Receipt permissions also expose approved and received orders across departments. Disabled accounts and inactive departments block sign-in regardless of assignments.

### Password changes and account recovery (Phase 14.2)

Apply the database migration and regenerate Prisma as above before restarting the backend. No reseeding is needed.

- **Home → Change Password** requires your current password. Choose a different password with 16–256 characters. Save and sign in again on each device.
- **Administrator**. Verify the requester’s identity independently. Open **Administration → Users & Permissions**, click the active username and choose **Reset Password** before editing any profile fields. Confirm with your own password and click **Issue Recovery Code**. This immediately disables the old password and signs the user out everywhere. Give the code directly to the verified user through a private channel. It appears once. Closing the dialog does not undo the reset.
- **User**. Choose **Forgot Password?** at sign-in. Paste the code within 15 minutes, enter your new password twice and click **Save Password**. Sign in using your existing username.
- A lost or expired code requires a fresh reset. A replacement code, department transfer or deactivation invalidates an outstanding code. Reactivating an account after an interrupted reset requires a new code. Administrators need another administrator to recover a forgotten password. Maintain a second active administrator for coverage.

Recovery does not send email. Only code digests and expiration times are stored. The audit log records changes, resets and completed recovery without credentials.

Select a department’s active cost centre count to open its centres, or use All Cost Centres. On a draft PO, select a supplier and choose Supplier Details to view or edit their record without replacing custom order contact fields. Authorized buyers can also choose Cannot find the supplier? → New Supplier.

Previous register links redirect to the relevant Administration tab. Links to retired catalogue pages open Company.

## Company settings and purchase order documents

Run the backend installation and migration steps below. The migration initializes the existing company and templates without rewriting purchase orders. Sign in as DEMO10 to edit settings. Other signed-in users can view them. Only administrators have `settings.manage` by default.

- **Administration → Company** manages company name, address, organization and VAT numbers, contact information, logo and up to 20 additional delivery locations. Main laboratory follows the company address. Other addresses are independent. Upload a PNG or JPEG up to 1 MiB and 4096 × 4096 pixels. Sharp decodes the image and stores a PNG no larger than 640 × 240. Use default logo restores the flask icon.
- **Administration → Documents** sets the default document language on new orders. Choose English or Norwegian Bokmål under Template language to edit the title, supplier message, footer and email text independently. Supplier messages are inserted on demand in the order editor. Copies keep their original language and message. Saved addresses and messages remain unchanged.
- Save with Ctrl+S, Cmd+S or Save settings. The sections have separate versions. An outdated save returns a conflict. Reload and review the other changes before retrying. Audit events identify the editor, section and version.
- The text preview displays supplier-facing content. Use the purchase order workspace to generate the PDF.

## Departments and cost centres

Use Administration → [Departments](http://localhost:5173/administration?view=departments) or [Cost Centres](http://localhost:5173/administration?view=cost-centres). Signed-in staff can browse, search, filter and sort. DEMO10 has the `departments.manage` administrator permission. Select a name to edit, Ctrl+S to save or Escape to close. Changes are versioned and audited. Records can be deactivated and reactivated. Departments with active users or active cost centres cannot be deactivated.

Each cost centre has a code unique within its department. Once referenced by an order, its code and department are fixed. Its descriptive name can still change. The migration links existing order codes to their departments while preserving the original text. Run the local seed after migration for one default cost centre per demo department.

Purchase orders use the active cost centres of the selected department. Selecting a different department clears the cost centre. A blank selection is permitted. The API validates the department and centre on save, submission and approval. The full register is visible independently of permission to purchase for a department.

## Supplier register

Open Administration → Suppliers at `/administration?view=suppliers`. Search by supplier number, company, organization number, contact, email, telephone, city or country. Choose Active, Inactive or All and click column headings to sort. The browser filters and sorts the full list.

Signed-in staff can inspect records. DEMO03 has `suppliers.manage` and can create, edit, deactivate and reactivate suppliers. Select a company to open it. Ctrl+S saves and Escape closes. Supplier numbers are assigned from the permanent database ID, starting with S1001. The API checks the record version on changes, rejects duplicate company names and nonblank organization numbers, and records each change in the audit log. Deactivation preserves existing order links.

New and migrated suppliers start with **Pending Approval** and **Unknown** VAT registration. Sign in as DEMO03 and select a supplier’s approval status to record a decision. Rejection and suspension require a reason. The register shows the latest decision, user and time. The audit log retains previous decisions. Approval is independent of activation. Active suppliers can be saved on drafts, but both submission and purchase order approval require an active, approved supplier. Existing approved orders and receipts keep their workflow state.

Set VAT Registered to Yes and specify the country. For Norway the server formats the nine organization digits as `NO#########MVA`. For other countries enter the registration number manually. No or Unknown clears the stored VAT number. Procura does not verify registration with external tax authorities.

The Invoicing section stores PDF or electronic invoice preferences, a separate PDF email, electronic address, invoice reference and PO number requirement. These are instructions for staff. No invoices are sent and electronic addresses are not verified against a network. Filter the register by format to find missing preferences. Last Updated displays Oslo time and the user who created, edited or changed the status of the record. Earlier records without matching audit evidence show “Not recorded”.

In a purchase order, enter an active company name, supplier number or organization number. The first contact supplies the initial contact and email. Choose another contact or delivery location as needed. Currency defaults only before lines are added. Delivery time in calendar days fills a blank expected date. Managers can open New Supplier under Cannot find the supplier? without leaving the draft.

Run `npm run migrate` in backend before starting an existing installation. Local demo installations can use `npm run seed` to fill missing fictional contact defaults. Use the corresponding test commands for the isolated test database.

## Customer register

Open [Administration → Customers](http://localhost:5173/administration?view=customers) as Sales (DEMO07) or Administrator (DEMO10). Both roles have `customers.manage`. Search by number, name, organization, VAT number, city, email, contact or LIMS reference. Select the customer number to edit. Use Ctrl+S to save or Escape to close. The status filter includes inactive records for reactivation.

The register supports multiple contacts and delivery addresses, a separate invoice address, PDF or electronic invoicing, currency, payment terms and a PO requirement. The optional customer LIMS reference is a stored identifier. There is no live LIMS connection. Changes record the editor, timestamp and audit event. Refresh before editing again after a version conflict.

On a purchase order, enable **Recharge to Customer** and select an active customer. The order stores the ID and a copy of the name. Previously saved names remain on historical orders. This selection does not expose customer contacts, billing details or internal comments to the supplier.

For an existing local demo installation with seeded users, run `npm run migrate` and `npm run seed -- --customers-only` in `backend` to add the 15 fictional customers. A full seed also includes these customers.

## Monthly exchange rates

Open Administration → Financial Settings → Exchange Rates. Purchasing managers and administrators (DEMO03 and DEMO10 locally) can select Next, copy the previous month, review the figures from Finance and save. Enter NOK per one foreign currency unit with up to six decimal places. A comma or period works in the register. NOK always equals one.

You can revise current and future months. Past months are read-only. The register shows the latest editor and time. The audit log records each change. The original December 2026 seed values are fictional and have no recorded editor.

New purchases and copies use the current Oslo monthly rate when first saved. Existing orders, including saved drafts, keep their recorded rate across corrections, edits, month changes, submission and reactivation. Changing the purchase currency selects a new rate. Drafts without a rate can preview a newly available rate and capture it on the next save or submission. Missing rates block submission. No external rate service is used.

## Product and price data

The product catalogue and purchase price pages are retired. Existing products, supplier links and price history remain in MySQL. Purchase orders use manually entered lines.

Purchase orders and customer quotations use manual entry for item numbers, descriptions, quantities, units and prices. Calculate totals automatically. Skip standard and customer-specific price lists. Neither workflow requires a product record.

## Administrator purchase order access

Administrators (DEMO10) have `orders.read.all`. Select the current status and clear **My Orders** to inspect orders across departments. Under **My New**, check **Include other drafts** to see other users’ drafts. Open **View History** to review receipts and reversals. The attachments panel exposes existing supplier files and saved PDFs. For orders visible only through this permission, Print and Preview use the latest saved PDF and are unavailable until one exists.

The permission grants no editing, copying, document generation, approval, cancellation, receiving or reversal rights. Existing rights on personal orders and independently assigned business roles still apply.

## Reviewing the audit log

Open **Administration → Audit Log** with `audit.read`. Enter a PO, QT or SH number and press **Search**. For purchase orders, `13` and `PO00013` are equivalent. Combine filters to narrow the results. Both date boundaries include the full day in Oslo. **Clear** removes the filters.

- Events appear newest first. Click **Date and time (Oslo)** for oldest first to follow a workflow from the beginning. Sorting covers all matching pages and returns you to page one. Bookmark the URL to keep the filters and sort order.
- Each row shows local time down to the second, for example `25.12.2026 21:45:32`. Bold dates mark the start of a page or a new day.
- Select **+** to inspect the event ID, action code, precise UTC timestamp and status code when available. Select **−** to collapse it. Opening another event closes the previous one.

## Backend installation

Use Node.js 24.14 or newer within 24.x, npm 11 and MySQL. Commands below run in `backend/`. The browser requires a running API.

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

The local development seed creates DEMO01 through DEMO10. Each uses the local SEED_PASSWORD with a separate Argon2id hash. DEMO01 has employee access and DEMO10 can manage user accounts. Re-running the seed preserves existing users and passwords. Never use demo accounts or seed credentials in production. Authentication events are recorded without passwords or session tokens.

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

The integration script uses Supertest and the isolated local test database. It creates sessions, fictional purchase orders, receipts and audit events without resetting records. Runs can advance multiple record sequences in the test database. Run `npm audit` when changing packages. The npm overrides for effect and mysql2 keep Prisma 7 tooling on patched transitive releases.

## Frontend installation

Use Node.js 24 LTS and npm 11. From the repository root, run

```sh
cd frontend
npm ci
npm run dev
```

Start the backend as described below, then open http://localhost:5173 and sign in with a seeded user. The Vite server forwards /api to http://127.0.0.1:3001 by default. Set PROCURA_API_TARGET to override the upstream address. The browser origin must match FRONTEND_ORIGIN in the backend. A production host must proxy /api to Express on the same origin.

## Commands

Run these from `frontend/`.

| Command | Purpose |
| --- | --- |
| npm run dev | Start the development server |
| npm run typecheck | Check TypeScript without emitting files |
| npm test | Run the frontend unit tests |
| npm run lint | Run ESLint |
| npm audit | Check the locked dependency tree for known vulnerabilities |
| npm run format:check | Check formatting |
| npm run format | Apply Prettier |
| npm run build | Check types and build into dist/ |
| npm run preview | Serve the existing production build locally |

## Structure

- `AGENTS.md` contains the specification and roadmap.
- `frontend/src/app/` contains route definitions and navigation configuration.
- `frontend/src/components/` contains the shared shell and reusable controls.
- `frontend/src/styles/` contains theme tokens and base styles.
- `frontend/src/features/` contains the launcher, purchase orders, quotations, shipments, registers and administration. Session handling and the shared API client live in `src/app/providers/` and `src/services/`.
- `backend/` contains the Node API, Prisma schema, migrations and automated tests.
- `docs/openapi.yaml` describes the HTTP endpoints.

Git omits empty directories. Create them as needed after cloning. A production host must serve index.html for direct requests to client routes.

Procura follows a modular monolith architecture. The current frontend shares one navigation configuration between the shell and router. Keep module-specific UI in its feature folder and reusable UI in components. The backend separates HTTP routes, middleware, configuration and authentication services.

The launcher reads company information from Administration → Company.

## Technology stack

The backend uses Node.js, Express and strict TypeScript with Prisma and MySQL. Zod validates requests. The API enforces permissions and calculates financial totals. Express sessions keep authentication state on the server.

React and strict TypeScript run with Vite. React Router handles navigation. Tailwind CSS uses Silver and Slate tokens in `src/styles/theme.css`. Icons come from Lucide React. ESLint and Prettier handle code quality and formatting.

## Purchase order API

The [OpenAPI contract](docs/openapi.yaml) lists the authenticated endpoints. Use [Workbench test queries](docs/workbench-test.sql) with the test account to inspect the saved orders, item balances, original receipts, reversals and audit trail. Development and test databases have independent document sequences. Browser demo records have no connection to those sequences.

- POST /api/v1/purchase-orders/save saves the complete form and optionally submits it in one transaction. Include existing line IDs on edits. Omitting an editable line deletes it. Send both id and version for updates and a fresh requestId for each new order or copy.
- Sign in and call GET /api/v1/purchase-orders/lookups for valid supplier and department IDs. The local seed includes 15 fictional suppliers and six sample exchange rates. These rates are for development only.
- POST /api/v1/purchase-orders with a fresh UUID in requestId. An incomplete draft can be saved. Send a new UUID and reviewed set to true when copying. A duplicate UUID returns HTTP 409 and leaves the sequence unchanged.
- Use the latest version on every subsequent mutation, including line deletion. Refresh after a 409. Order numbers, ownership, workflow status, totals, balances and approval fields are server-managed.
- Use positive whole numbers for quantities. Unit prices and discounts accept up to two decimal places. The API accepts numbers or numeric strings with a decimal point. Monetary outputs are decimal strings. Each line rounds to two places before summation. The order stores an exchange-rate snapshot. Changing currency keeps numeric unit prices, so review them before submission.
- DEMO01 can submit its own draft to Petroleum. DEMO02 can review other users' Petroleum orders. DEMO08 can register deliveries and DEMO03 can manage cancellations and reversals. Use the original receipt IDs to reverse selected amounts. The same actor cannot approve their own purchase.
- List results use ascending numeric order by default. Creation date filters include both boundary dates in UTC. Receipt dates are calendar dates validated against Europe/Oslo. Use ISO YYYY-MM-DD dates.
- Submit line comments or line cancellations with a list of lineIds and a message. Cancellation requires a reason in message. Existing receipts must be reversed before cancelling that line. At least one active line must remain.

Each mutation writes its audit event in the same MySQL transaction. Approval history is recorded in AuditLog. Each receipt row belongs to one order line, with batchId grouping a single delivery.

## Functional and permissions review

The local review on 26 December 2026 covered the following controls.

| Area | Verified behavior |
| --- | --- |
| Department and company-wide approval | Named approval is exclusive. Another eligible reviewer can return with a reason. Creators cannot approve or return their own order. Removing a grant takes effect on the next request. |
| Concurrent decisions | Two reviewers submitted the same PO version. One succeeded, one received HTTP 409 and the audit log recorded one approval. |
| Money and quantities | Whole quantities, discounted line rounding, VAT, separate reverse charge, cancelled lines, NOK conversion and saved monthly rates. Partial receipts and reversals preserve history. |
| External documents | Checks on PDF input fields and email previews cover internal notes, internal LIMS references, shipment costs and customer recharge details. Always review visible free text, including item descriptions and messages, before sharing. |
| Connected records | An accepted quotation linked to a rechargeable PO. Active shipments blocked cancellation. Delivery left PO quantities at zero. Receiving the service separately completed the PO and preserved the quotation version and total. |
| Sessions | Sign-out, expiry and changes to user access clear protected query data, including administration and exchange rates. |

### Repeat the checks

Run `npm run typecheck`, `npm test`, `npm run lint`, `npm run build` and `npm audit` in each application directory. In `backend`, use the isolated test setup below and run `npm run test:integration`. The suite writes fictional records and temporarily grants a third test reviewer approval access. It removes that grant in a cleanup block. Keep the test role assignments at their seeded defaults.

The original review passed 42 backend and 49 frontend unit tests and the MySQL integration suite. Both builds passed. npm reported zero known vulnerabilities. ESLint reported two existing React Compiler warnings for TanStack Table and no errors.

Chromium smoke checks covered navigation, quotation revisions, shipment links, audit filtering, refresh, and signing out followed by Back. To repeat the keyboard check at 1366×768, 1440×900, 1920×1080 and 2560×1440, focus **New Order**, press **Enter**, then **Tab**. Check that focus stays inside the visible dialog. Press **Escape** to close the untouched draft. Loading spinners retain screen-reader labels and respect reduced motion.

Before deployment, verify staging migrations and recovery from backup, review deployment secrets and session settings, and repeat browser checks with assistive technology and zoom. The local review does not establish production readiness or accessibility conformance.

## API performance

Update the frontend and backend together. In an existing development installation, run `npm run migrate` and `npm run generate` in `backend`, restart the API and reload the frontend. No reseeding is required.

- **Quotations** shows 25 current records per page. Search covers all pages of the selected status. Use **Previous** and **Next** or bookmark the filtered URL. After saving, **Clear search** returns to the full status list.
- Select a quotation to load its details, then choose a revision to inspect it. The list API now returns `data.rows`, `data.count`, `data.page` and `data.pageSize`. Use `GET /api/v1/quotations/{id}` for a single accessible revision.
- Quotation and shipment editors request lookup data when opened. Ordinary PO saves skip reloading the supplier directory. **Refresh** still reloads the PO lookup data.
- Account status, session version, department and role permissions are checked on every authenticated request. The API reads these together and checks live assignments for approvers.

- PO and shipment lists return summaries. Load the selected record with `GET /api/v1/purchase-orders/{id}` or `GET /api/v1/shipments/{id}`.
- Workspace results stay fresh for 10 seconds. Visible lists normally refresh every minute and on window focus. PO sorts that load all pages skip interval refresh. Use **Refresh** for immediate updates.
- Exact quotation searches use an indexed audit column backfilled from event details. Slow API requests log method, route template, status and elapsed milliseconds. Set `SLOW_API_MS` to a positive integer to override the 500 ms threshold.

### Concurrent local reads, phases E–H

A disposable MySQL instance held 10,000 POs, 10,020 quotations, 5,015 shipments and over 100,000 audit events. Twenty signed-in sessions ran one warm-up wave and five measured waves, five requests per endpoint per wave. Each row covers 25 measured requests per run.

| Request | Median ms before → after | p95 ms before → after | Response bytes before → after |
| --- | ---: | ---: | ---: |
| Approved POs | 303 → 45 | 344 → 52 | 40,123 → 10,473 |
| Accepted quotations | 292 → 36 | 339 → 43 | 8,810 → 8,810 |
| Shipped parcels | 314 → 34 | 347 → 45 | 39,287 → 8,069 |
| Audit search for QT95000 | 1,073 → 35 | 1,122 → 45 | 728 → 728 |

The requests share a connection pool, so faster audit searches can improve other timings. This short mixed workload excludes detail retrieval, writes, browser rendering and production network latency.

To repeat from `backend`, use a fresh disposable MySQL server at `127.0.0.1:33479` with user `bench` and database `procura_test`. In a separate shell export `NODE_ENV=test`, both database URLs pointing only to this instance, `FRONTEND_ORIGIN`, a temporary `SESSION_SECRET` and `SEED_PASSWORD`. Run `npx prisma migrate deploy`, then `node --import tsx prisma/seed.ts`, then `npm run test:performance -- --prepare` once. Repeat with `npm run test:performance` without preparing again.

### Earlier sequential measurements, phases A–D

Seven warm sequential requests per endpoint on the small isolated MySQL database gave the following medians. Data volume varied slightly between runs. These are API timings without browser rendering or concurrent traffic.

| Request | Before | After | SQL statements before → after |
| --- | ---: | ---: | ---: |
| Quotation list | 20 ms for all 80 revisions | 6 ms for 25 accepted summaries | 19 → 12 |
| Approved PO list | 9 ms | 10 ms | 20 → 15 |
| Draft shipment list | 7 ms | 6 ms | 25 → 20 |
| Current user | 3 ms | 2 ms | 12 → 7 |

The quotation response fell from 138 KiB to 9 KiB. The selected revision required a separate 2 KiB request taking 6 ms. The quotation index removed a separate sorting step in the sampled plans. Shipment plans varied with the data and optimizer statistics. No consistent shipment index speedup has been established.
