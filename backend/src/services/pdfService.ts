import PDFDocument from 'pdfkit';
import type { BillDoc } from '../models/Bill.js';
import type { PaymentDoc } from '../models/Payment.js';
import type { BusinessSettingsDoc } from '../models/Settings.js';
import { formatINR } from '../utils/istDate.js';

function collectPdfBuffer(build: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    build(doc);
    doc.end();
  });
}

export async function generateReceiptPdf(
  payment: PaymentDoc,
  settings: BusinessSettingsDoc | null,
  remainingCustomerDues: number
): Promise<Buffer> {
  return collectPdfBuffer((doc) => {
    const bizName = settings?.businessName || 'New Amar Cable and Internet Services';
    const bizAddr = settings?.address || 'Shop 4, Paud Road, Kothrud, Pune 411038';
    const bizPhone = settings?.contactPhone || '+91 98230 00101';

    doc.fontSize(18).fillColor('#00543D').text(bizName);
    doc.fontSize(10).fillColor('#3F4944').text(`${bizAddr} | ${bizPhone}`);
    doc.moveDown(0.5);
    doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#00543D').stroke();
    doc.moveDown(0.8);

    doc.fontSize(15).fillColor('#181D1A').text(`PAYMENT RECEIPT: ${payment.receiptNo}`);
    if (payment.reversed) {
      doc
        .fontSize(12)
        .fillColor('#93000A')
        .text(
          `STATUS: REVERSED (${payment.reversedAt || ''}) — Reason: ${payment.reversalReason || 'N/A'}`
        );
    } else {
      doc.fontSize(11).fillColor('#00543D').text('STATUS: VALID RECEIPT');
    }
    doc.moveDown(0.8);

    doc.fontSize(11).fillColor('#181D1A');
    doc.text(`Customer: ${payment.customerName} (${payment.customerId})`);
    doc.text(`Area: ${payment.areaName}`);
    doc.text(`Payment Date: ${payment.paymentDate}`);
    doc.text(`Payment Mode: ${payment.mode}${payment.reference ? ` (Ref: ${payment.reference})` : ''}`);
    doc.text(`Collected By: ${payment.collectedBy}`);
    doc.moveDown(0.5);

    doc.fontSize(14).fillColor('#00543D').text(`Amount Received: ${formatINR(payment.amount)}`);
    doc.fontSize(11).fillColor('#181D1A').text(`Remaining Customer Dues: ${formatINR(remainingCustomerDues)}`);
    if (payment.creditAdded > 0) {
      doc.text(`Advance Credit Added: ${formatINR(payment.creditAdded)}`);
    }

    doc.moveDown(0.8);
    doc.fontSize(12).text('Bill Allocations:');
    if (payment.allocations.length === 0) {
      doc.fontSize(10).fillColor('#3F4944').text('Stored as Advance Credit for future billing cycle.');
    } else {
      for (const a of payment.allocations) {
        doc.fontSize(10).fillColor('#181D1A').text(`- ${a.billId} (${a.cycle}): ${formatINR(a.allocatedAmount)}`);
      }
    }

    if (settings?.upiId) {
      doc.moveDown(1);
      doc.fontSize(10).fillColor('#3F4944').text(`Business UPI ID: ${settings.upiId}`);
    }
  });
}

export async function generateBillPdf(
  bill: BillDoc,
  settings: BusinessSettingsDoc | null
): Promise<Buffer> {
  return collectPdfBuffer((doc) => {
    const bizName = settings?.businessName || 'New Amar Cable and Internet Services';
    const bizAddr = settings?.address || 'Shop 4, Paud Road, Kothrud, Pune 411038';
    const bizPhone = settings?.contactPhone || '+91 98230 00101';

    doc.fontSize(18).fillColor('#00543D').text(bizName);
    doc.fontSize(10).fillColor('#3F4944').text(`${bizAddr} | ${bizPhone}`);
    doc.moveDown(0.5);
    doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#00543D').stroke();
    doc.moveDown(0.8);

    doc.fontSize(15).fillColor('#181D1A').text(`BILL / STATEMENT: ${bill.id}`);
    doc.fontSize(11).fillColor('#3F4944').text(`Cycle: ${bill.cycle} | Status: ${bill.status}`);
    if (bill.status === 'Void') {
      doc.fillColor('#93000A').text(`VOID REASON: ${bill.voidReason || 'N/A'}`);
    }
    doc.moveDown(0.6);

    doc.fillColor('#181D1A');
    doc.text(`Customer: ${bill.customerName} (${bill.customerId})`);
    doc.text(`Area: ${bill.areaName}`);
    doc.text(`Issue Date: ${bill.issueDate} | Due Date: ${bill.dueDate}`);
    doc.moveDown(0.8);

    doc.fontSize(12).text('Line Items:');
    for (const item of bill.breakdown) {
      doc.fontSize(10).text(`- ${item.label}: ${formatINR(item.amount)}`);
    }

    doc.moveDown(0.8);
    doc.fontSize(11).text(`Current Cycle Charges: ${formatINR(bill.planAmount)}`);
    doc.text(`Carried-Forward Prior Dues: ${formatINR(bill.carriedForward)}`);
    doc.text(`Paid Against This Bill: ${formatINR(bill.paidAmount)}`);
    const balance = Math.max(0, bill.planAmount - bill.paidAmount);
    doc.fontSize(14).fillColor('#00543D').text(`Balance Due (This Cycle): ${formatINR(balance)}`);

    if (settings?.upiId) {
      doc.moveDown(1);
      doc.fontSize(10).fillColor('#3F4944').text(`Pay via UPI ID: ${settings.upiId}`);
    }
  });
}
