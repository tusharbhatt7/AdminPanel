/** The customer app writes the text "NA" where a field was never filled in. */
export const given = (value) => (value === 'NA' ? '' : value ?? '');

/** A customer's wallet in rupees. It is stored as text, sometimes "NA". */
export const walletOf = (customer) => Number(given(customer.wallet)) || 0;
