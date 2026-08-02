import React from 'react';
import { createPortal } from 'react-dom';

export default function PrintableVendorStatement({
  user,
  records = [],
  cattleFeeds = [],
  title = "Vendor Milk Collection & Settlement Statement"
}) {
  const sortedRecords = [...records].sort((a, b) => new Date(b.date) - new Date(a.date));
  const sortedFeeds = [...cattleFeeds].sort((a, b) => new Date(b.date) - new Date(a.date));

  // Compute date range
  let dateRangeStr = "N/A";
  if (sortedRecords.length > 0) {
    const dates = sortedRecords.map(r => new Date(r.date)).sort((a, b) => a - b);
    const earliest = dates[0].toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const latest = dates[dates.length - 1].toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    dateRangeStr = earliest === latest ? earliest : `${earliest} — ${latest}`;
  }

  const currentDateStr = new Date().toLocaleDateString('en-IN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });

  const totalLitres = sortedRecords.reduce((sum, r) => sum + (r.quantity || 0), 0);
  const grossEarnings = sortedRecords.reduce((sum, r) => sum + (r.totalPrice || 0), 0);
  const avgFat = sortedRecords.length
    ? (sortedRecords.reduce((sum, r) => sum + (r.fat || 0), 0) / sortedRecords.length).toFixed(2)
    : '0.00';
  const avgSnf = sortedRecords.length
    ? (sortedRecords.reduce((sum, r) => sum + (r.snf || 8.5), 0) / sortedRecords.length).toFixed(2)
    : '0.00';
  const avgRate = totalLitres > 0
    ? (grossEarnings / totalLitres).toFixed(2)
    : '0.00';

  const totalCattleFeedDeductions = sortedFeeds.reduce((sum, f) => sum + (f.totalPrice || 0), 0);
  const netPayable = grossEarnings - totalCattleFeedDeductions;

  const memberIdStr = user?.memberId || user?.userId || 'N/A';

  return createPortal(
    <div className="print-only" style={{
      padding: '10px 14px',
      background: '#ffffff',
      color: '#000000',
      fontFamily: 'Arial, sans-serif',
      fontSize: '8.5pt',
      lineHeight: '1.3',
      boxSizing: 'border-box',
    }}>
      
      {/* Header Banner */}
      <div style={{ borderBottom: '2px solid #000000', paddingBottom: '6px', marginBottom: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '15pt', fontWeight: 'bold', color: '#000000', letterSpacing: '-0.3px', textTransform: 'uppercase' }}>
              VENDOR'S DAIRY MANAGEMENT SYSTEM
            </h1>
            <div style={{ fontSize: '10pt', fontWeight: 'bold', color: '#333333', marginTop: '1px' }}>
              {title}
            </div>
          </div>
          <div style={{ textAlign: 'right', fontSize: '8pt', color: '#333333' }}>
            <div><strong>Date:</strong> {currentDateStr}</div>
            <div>Official Settlement Record</div>
          </div>
        </div>
      </div>

      {/* Metadata Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '4px 16px',
        border: '1.2px solid #000000',
        borderRadius: '4px',
        padding: '6px 10px',
        marginBottom: '10px',
        fontSize: '8.5pt',
      }}>
        <div>
          <span>Company / Dairy Name:</span>{' '}
          <strong style={{ textTransform: 'uppercase' }}>Vendor's Dairy Co.</strong>
        </div>
        <div>
          <span>Route Name:</span>{' '}
          <strong>{user?.route?.name || user?.route || 'Assigned Route'}</strong>
        </div>
        <div>
          <span>Vendor Name & Member ID:</span>{' '}
          <strong>{user?.name || 'Vendor'} (Member ID: {memberIdStr})</strong>
        </div>
        <div>
          <span>Statement Date Range:</span>{' '}
          <strong>{dateRangeStr}</strong>
        </div>
      </div>

      {/* Section 1: Daily Milk Collection Table */}
      <div style={{ fontSize: '9pt', fontWeight: 'bold', marginBottom: '4px', textTransform: 'uppercase' }}>
        1. Daily Milk Collection Records
      </div>
      <table style={{
        width: '100%',
        borderCollapse: 'collapse',
        fontSize: '8pt',
        marginBottom: '10px',
      }}>
        <thead>
          <tr style={{ background: '#f1f5f9', color: '#000000' }}>
            <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'center', width: '24px' }}>#</th>
            <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'left' }}>Date & Time</th>
            <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'center' }}>Shift</th>
            <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'right' }}>Qty (Litres)</th>
            <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'right' }}>Fat %</th>
            <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'right' }}>SNF %</th>
            <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'right' }}>Rate (₹/L)</th>
            <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'right' }}>Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          {sortedRecords.length === 0 ? (
            <tr>
              <td colSpan="8" style={{ border: '1px solid #000000', padding: '10px', textAlign: 'center' }}>
                No milk collection records found for this period.
              </td>
            </tr>
          ) : (
            sortedRecords.map((r, idx) => {
              const rowRate = (r.quantity && r.quantity > 0)
                ? (r.totalPrice || 0) / r.quantity
                : 0;
              return (
                <tr key={r.id || idx}>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'center' }}>{idx + 1}</td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px' }}>
                    {new Date(r.date).toLocaleDateString('en-IN')} {' '}
                    <span style={{ fontSize: '7.5pt' }}>
                      ({new Date(r.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                    </span>
                  </td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'center', fontWeight: 'bold' }}>
                    {r.shift === 'MORNING' ? 'Morning' : 'Evening'}
                  </td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'right', fontWeight: 'bold' }}>
                    {(r.quantity || 0).toFixed(2)} L
                  </td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'right' }}>
                    {(r.fat || 0).toFixed(2)}%
                  </td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'right' }}>
                    {(r.snf || 8.5).toFixed(2)}%
                  </td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'right', color: '#1d4ed8' }}>
                    ₹{rowRate.toFixed(2)}
                  </td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'right', fontWeight: 'bold' }}>
                    ₹{(r.totalPrice || 0).toFixed(2)}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
        <tfoot>
          <tr style={{ background: '#f8fafc', fontWeight: 'bold', fontSize: '8.5pt' }}>
            <td colSpan="3" style={{ border: '1.2px solid #000000', padding: '5px 6px', textAlign: 'right' }}>
              GRAND TOTALS:
            </td>
            <td style={{ border: '1.2px solid #000000', padding: '5px 6px', textAlign: 'right' }}>
              {totalLitres.toFixed(2)} L
            </td>
            <td style={{ border: '1.2px solid #000000', padding: '5px 6px', textAlign: 'right' }}>
              Avg {avgFat}%
            </td>
            <td style={{ border: '1.2px solid #000000', padding: '5px 6px', textAlign: 'right' }}>
              Avg {avgSnf}%
            </td>
            <td style={{ border: '1.2px solid #000000', padding: '5px 6px', textAlign: 'right', color: '#1d4ed8' }}>
              ₹{avgRate}/L
            </td>
            <td style={{ border: '1.2px solid #000000', padding: '5px 6px', textAlign: 'right', fontSize: '9.5pt' }}>
              ₹{grossEarnings.toFixed(2)}
            </td>
          </tr>
        </tfoot>
      </table>

      {/* Section 2: Cattle Feed Purchases & Deductions */}
      {sortedFeeds.length > 0 && (
        <>
          <div style={{ fontSize: '9pt', fontWeight: 'bold', marginBottom: '4px', marginTop: '8px', textTransform: 'uppercase' }}>
            2. Cattle Feed Purchases & Deductions
          </div>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '8pt',
            marginBottom: '10px',
          }}>
            <thead>
              <tr style={{ background: '#f1f5f9', color: '#000000' }}>
                <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'center', width: '24px' }}>#</th>
                <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'left' }}>Date</th>
                <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'left' }}>Feed Company / Brand</th>
                <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'right' }}>Quantity</th>
                <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'right' }}>Unit Price (₹)</th>
                <th style={{ border: '1px solid #000000', padding: '4px 6px', textAlign: 'right' }}>Deduction (₹)</th>
              </tr>
            </thead>
            <tbody>
              {sortedFeeds.map((f, idx) => (
                <tr key={f.id || idx}>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'center' }}>{idx + 1}</td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px' }}>
                    {new Date(f.date).toLocaleDateString('en-IN')}
                  </td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', fontWeight: 'bold' }}>
                    {f.company}
                  </td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'right' }}>
                    {f.quantity} Bags
                  </td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'right' }}>
                    ₹{(f.unitPrice || 0).toFixed(2)}
                  </td>
                  <td style={{ border: '1px solid #000000', padding: '3px 6px', textAlign: 'right', fontWeight: 'bold', color: '#b91c1c' }}>
                    - ₹{(f.totalPrice || 0).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ background: '#f8fafc', fontWeight: 'bold' }}>
                <td colSpan="5" style={{ border: '1.2px solid #000000', padding: '5px 6px', textAlign: 'right' }}>
                  TOTAL CATTLE FEED DEDUCTIONS:
                </td>
                <td style={{ border: '1.2px solid #000000', padding: '5px 6px', textAlign: 'right', color: '#b91c1c' }}>
                  - ₹{totalCattleFeedDeductions.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </>
      )}

      {/* Section 3: Net Payable Settlement Box */}
      <div style={{
        border: '1.5px solid #000000',
        borderRadius: '4px',
        padding: '8px 14px',
        marginBottom: '14px',
        background: '#ffffff',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '8.5pt', marginBottom: '3px' }}>
          <span>Gross Milk Earnings:</span>
          <strong>₹{grossEarnings.toFixed(2)}</strong>
        </div>
        {totalCattleFeedDeductions > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '8.5pt', marginBottom: '4px', color: '#b91c1c' }}>
            <span>Less Cattle Feed Deductions:</span>
            <strong>- ₹{totalCattleFeedDeductions.toFixed(2)}</strong>
          </div>
        )}
        <div style={{ borderTop: '1px solid #000000', paddingTop: '5px', display: 'flex', justifyContent: 'space-between', fontSize: '10.5pt', fontWeight: 'bold' }}>
          <span>NET PAYABLE AMOUNT:</span>
          <span>₹{netPayable.toFixed(2)}</span>
        </div>
      </div>

      {/* Verification Signatures Footer (Vendor on Far Left & Head of Society on Far Right) */}
      <div style={{
        marginTop: '24px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        width: '100%',
        boxSizing: 'border-box',
        fontSize: '8.5pt',
        pageBreakInside: 'avoid',
        breakInside: 'avoid',
      }}>
        <div style={{ textAlign: 'center', width: '220px' }}>
          <div style={{ borderBottom: '1.5px solid #000000', marginBottom: '6px', height: '30px' }}></div>
          <div><strong>Vendor Signature</strong></div>
          <div style={{ fontSize: '8pt', color: '#333333', marginTop: '2px' }}>({user?.name || 'Vendor'})</div>
        </div>

        <div style={{ textAlign: 'center', width: '220px' }}>
          <div style={{ borderBottom: '1.5px solid #000000', marginBottom: '6px', height: '30px' }}></div>
          <div><strong>Head of the Society Signature</strong></div>
          <div style={{ fontSize: '8pt', color: '#333333', marginTop: '2px' }}>(Vendor's Dairy Society)</div>
        </div>
      </div>

      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 5mm 8mm 5mm 8mm;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
          }
          .print-only {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>

    </div>,
    document.body
  );
}
