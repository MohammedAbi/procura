import { Link, useSearchParams } from "react-router";
const topics = [
  [
    "purchase-orders",
    "Purchase Orders",
    [
      "Choose New Order and select an approved supplier. Expand Supplier quotation number, date and PDF to record an offer. Paste internal LIMS job numbers separated by commas. Use my name fills the supplier-facing contact.",
      "Choose the department that will pay and a product category. Enter an order description or choose Use lines as order description after adding items. Keep customer names and confidential references out of the description, item text and message. Use Internal Justification for staff notes.",
      "For customer work, tick Recharge to Customer and choose an accepted customer quotation. This internal link fills the customer and reference. Enter supplier costs separately.",
      "Add a line with description, whole quantity, unit, price and VAT. If the Approver dropdown is available, select one person or leave it open to any general approver. Save and Close keeps the draft in My New. Submit for Approval sends it to Pending. Only the selected person can approve a named order. Any general approver except the creator can return it for correction with a reason.",
      "Under Approved, select the PO and preview the PDF. Attach reports or invoices in Supporting Documents. Logistics can choose Create Shipment from the summary. Use Receive Item for a partial delivery or Receive Entire Order when all work is complete.",
      "To correct a receipt, Purchasing selects Reverse Receipt, chooses the original items and enters whole quantities and a reason. Check View History for the original receipt and reversal.",
    ],
  ],
  [
    "quotations",
    "Customer Quotations",
    [
      "Sales chooses New Quotation, selects a customer and checks the email, validity, language and terms. Enter the customer’s reference and the price you charge. Use whole quantities. Duplicate Last Line repeats a service for editing. Use lines as description fills an empty customer description. Internal comments and internal LIMS numbers stay off the PDF.",
      "Choose Save Draft, Preview PDF and Preview Email. Save Preview and Mark Sent creates a local record. No email leaves Procura.",
      "Select the sent quotation and record acceptance or rejection with the reason. For acceptance, check the date and attach evidence. Use New Revision to change eligible issued offers.",
      "Open the accepted revision for linked purchase orders. Follow an underlined number to see the order if you have access. View History shows changes to this revision.",
    ],
  ],
  [
    "shipments",
    "Shipments",
    [
      "Logistics chooses New Shipment for samples, customer deliveries or returns. Use the recipient lookup or enter a one-off address. No quotation or PO is required.",
      "An approved or received PO fills an empty recipient from the supplier. To replace existing details, choose Use PO supplier as recipient. Always check the address.",
      "Choose a purpose, carrier and service. Enter one row per physical package with whole item count, dimensions in cm and packed weight. Duplicate Last Package keeps measurements and clears the sample ID and reference. Verify the weight. Use packages as contents fills an empty description. Special handling appears on both documents.",
      "Save Draft, then Mark Ready. Check Shipping Label and Packing List before dispatch. Register Shipment records a dispatch you have already made. Enter the tracking number and later Confirm Delivery.",
      "Delivery confirms arrival of the package only. Receive the PO separately when the goods or service arrive. Unlink or cancel an unshipped shipment before cancelling its PO.",
    ],
  ],
  [
    "administration",
    "Administration",
    [
      "To change your own password, choose Home → Change Password. After saving, sign in again. If you forgot it, ask another administrator for a code and choose Forgot Password? on the sign-in screen.",
      "To reset an active account, verify the requester’s identity. Open the username and choose Reset Password. Confirm with your own password. This disables the old password and signs the user out immediately. Share the single-use code privately. It expires in 15 minutes.",
      "In Users & Permissions, search by username, name or department. Administrators can choose New User to create an Employee account. Select an active department and enter the same password twice (at least 16 characters).",
      "Use Manage permissions beside the user to select roles or add individual tasks. Employee is required. Permissions from a role are locked. Check Access after saving, enter your administrator password and confirm Update Access. This signs the user out and cancels recovery codes.",
      "Choose View permissions on your own row. Another administrator must change your access. An Approver still needs an eligible approval assignment.",
      "Click a username to change the name, department or status. A department or status change signs the user out. Deactivation keeps their records. Resolve any blocking approvals first. Another administrator must change your own status or department.",
      "Under Departments, open PO Approvers to review coverage. Choose All departments, select three active approvers, enter your administrator password and confirm Save Routing. Choose By department to restore saved assignments. Resolve pending named approvals before removing a reviewer. In department mode, choose a primary approver, an alternate and optionally a temporary delegate with an inclusive end date. Active assignments replace the normal department list.",
      "In Manage permissions, choose Set a maximum under PO approval limit or leave Unlimited. Enter a positive NOK limit per order excluding VAT. Orders at the limit qualify. You cannot change your own limit.",
      "If submission is blocked, check for an independent approver with a sufficient limit. Clear an unavailable named choice to use shared approval. Check supplier approval and the current month’s exchange rate under Financial Settings.",
      "In Audit Log, search by PO, QT or SH number, or combine filters. Dates use Oslo time. User department refers to the actor’s current department.",
      "Use Tab and Shift+Tab to move between fields. Ctrl+S saves an editable draft. Escape closes a dialog. Choose Keep Editing to preserve unsaved changes.",
    ],
  ],
] as const;
export function UserManual() {
  const [params] = useSearchParams();
  const topic = topics.find((t) => t[0] === params.get("topic")) ?? topics[0];
  return (
    <section className="mx-auto w-full max-w-5xl rounded-panel border border-strong bg-surface">
      <title>User Manual · Procura</title>
      <h1 className="p-3">User Manual</h1>
      <nav
        aria-label="Manual topics"
        className="flex flex-wrap bg-toolbar border-y border-line"
      >
        {topics.map(([key, label]) => (
          <Link
            key={key}
            className={
              "px-3 py-2 " +
              (key === topic[0]
                ? "font-semibold border-b-2 border-focus"
                : "hover:bg-navigation")
            }
            aria-current={key === topic[0] ? "page" : undefined}
            to={"?topic=" + key}
          >
            {label}
          </Link>
        ))}
      </nav>
      <ol className="list-decimal space-y-3 p-4 ps-9">
        {topic[2].map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="border-t border-line p-3 text-secondary">
        Example · Quote for two tests (QT), purchase the analysis from a lab
        (PO), then send two samples in one box (SH). Each record has its own
        status.
      </p>
    </section>
  );
}
