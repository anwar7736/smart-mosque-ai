import React from 'react';

export const formatInvoiceDate = value => {
    if (!value) return '—';
    const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
    if (!year || !month || !day) return '—';
    return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

export const formatInvoiceAmount = value => `৳${Number(value || 0).toLocaleString('en-BD', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

const MealOrderInvoice = ({invoice, member, business, preview = false}) => {
    if (!invoice) return null;

    const customerName = invoice.name || (member && member.name) || 'Member';
    const customerPhone = invoice.phone || (member && member.phone);
    const customerAddress = invoice.address || (member && member.address);
    const businessName = business?.shop_name || 'মসজিদ';
    const orderId = invoice.order_id || invoice.id;
    const lunchQuantity = Number(invoice.lunch || 0);
    const dinnerQuantity = Number(invoice.dinner || 0);
    const deliveryCharge = Number(invoice.delivery_charge || 0);
    const mealSubtotal = Math.max(0, Number(invoice.total_amount || 0) - deliveryCharge);

    return (
        <section className={`day-meal-invoice${preview ? ' invoice-preview-visible' : ''}`} aria-label="খাবারের অর্ডারের চালান">
            <header className="invoice-header">
                <div className="invoice-brand">
                    {business?.shop_logo
                        ? <img className="invoice-brand-logo" src={business.shop_logo} alt=""/>
                        : <span className="invoice-brand-mark" aria-hidden="true">{businessName.slice(0, 1).toUpperCase()}</span>}
                    <div>
                        <strong>{businessName}</strong>
                        {business?.shop_address && <span className="invoice-business-contact">{business.shop_address}</span>}
                        {business?.owner_phone && <span className="invoice-business-contact">{business.owner_phone}</span>}
                    </div>
                </div>
                <div className="invoice-title">
                    <span>খাবারের অর্ডার</span>
                    <h1>চালান</h1>
                    <span>চালান নম্বর <strong>INV-{String(orderId || '—').padStart(6, '0')}</strong></span>
                    <span>ইস্যুর তারিখ: {formatInvoiceDate(invoice.created_at || invoice.meal_given_date)}</span>
                </div>
            </header>

            <div className="invoice-highlight">
                <div>
                    <span>সদস্যের টোকেন</span>
                    <strong>#{invoice.token_no || '—'}</strong>
                </div>
                <div className="invoice-highlight-meta">
                    <span>খাবারের তারিখ</span>
                    <strong>{formatInvoiceDate(invoice.meal_given_date)}</strong>
                </div>
                <span className="invoice-status">খাবারের অবস্থা: {invoice.status || 'Pending'}</span>
            </div>

            <div className="invoice-details-grid">
                <section className="invoice-detail-block">
                    <span className="invoice-section-label">বিল করা হয়েছে</span>
                    <strong className="invoice-customer-name">{customerName}</strong>
                    {customerPhone && <span>{customerPhone}</span>}
                    {customerAddress && <span>{customerAddress}</span>}
                </section>
                <section className="invoice-detail-block invoice-order-meta">
                    <span className="invoice-section-label">অর্ডারের বিবরণ</span>
                    <div><span>অর্ডার রেফারেন্স</span><strong>#{orderId || '—'}</strong></div>
                    <div><span>অর্ডার করা হয়েছে</span><strong>{formatInvoiceDate(invoice.created_at)}</strong></div>
                    <div><span>সংগ্রহ</span><strong>{invoice.is_parcel === 'Yes' ? 'হோம் ডেলিভারি' : '????? ???? ??????'}</strong></div>
                    <div><span>মোট খাবার</span><strong>{invoice.total_meal || 0}</strong></div>
                </section>
            </div>

            <table className="invoice-items">
                <thead>
                    <tr>
                        <th>খাবার</th>
                        <th className="invoice-number">পরিমাণ</th>
                        <th className="invoice-number">দর</th>
                        <th className="invoice-number">টাকা</th>
                    </tr>
                </thead>
                <tbody>
                    {lunchQuantity > 0 && (
                        <tr>
                            <td>দুপুরের খাবার</td>
                            <td className="invoice-number">{lunchQuantity}</td>
                            <td className="invoice-number">{formatInvoiceAmount(Number(invoice.lunch_amount || 0) / lunchQuantity)}</td>
                            <td className="invoice-number">{formatInvoiceAmount(invoice.lunch_amount)}</td>
                        </tr>
                    )}
                    {dinnerQuantity > 0 && (
                        <tr>
                            <td>রাতের খাবার</td>
                            <td className="invoice-number">{dinnerQuantity}</td>
                            <td className="invoice-number">{formatInvoiceAmount(Number(invoice.dinner_amount || 0) / dinnerQuantity)}</td>
                            <td className="invoice-number">{formatInvoiceAmount(invoice.dinner_amount)}</td>
                        </tr>
                    )}
                    {deliveryCharge > 0 && (
                        <tr>
                            <td>হோம் ডেলিভারি</td>
                            <td className="invoice-number">—</td>
                            <td className="invoice-number">—</td>
                            <td className="invoice-number">{formatInvoiceAmount(deliveryCharge)}</td>
                        </tr>
                    )}
                </tbody>
            </table>

            <div className="invoice-bottom">
                <div className="invoice-note">
                    <span className="invoice-section-label">নোট</span>
                    <p>{invoice.notes || 'আপনার অনুদান ও সহযোগিতার জন্য ধন্যবাদ।'}</p>
                </div>
                <div className="invoice-totals">
                    <div><span>খাবারের উপমোট</span><strong>{formatInvoiceAmount(mealSubtotal)}</strong></div>
                    <div><span>ডেলিভারি ফি</span><strong>{formatInvoiceAmount(deliveryCharge)}</strong></div>
                    <div className="invoice-grand-total">
                        <span>অর্ডারের মোট</span>
                        <strong>{formatInvoiceAmount(mealSubtotal + deliveryCharge)}</strong>
                    </div>
                </div>
            </div>

            <footer className="invoice-footer">
                <span>শুধু অর্ডারের চার্জ; অ্যাকাউন্টের পেমেন্ট আলাদাভাবে নথিভুক্ত হয়।</span>
                <span>{businessName}</span>
            </footer>
        </section>
    );
};

export default MealOrderInvoice;
