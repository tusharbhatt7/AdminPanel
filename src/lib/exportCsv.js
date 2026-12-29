import Papa from 'papaparse';
import { saveAs } from 'file-saver';

// People type their own names and addresses, and a spreadsheet runs a cell
// that starts with one of these as a formula. Plain numbers such as +9198…
// are left alone.
const FORMULA = /^(?:[=@\t\r]|[+-](?!\d+$))[\s\S]*$/;

/** Download rows (objects, one per line) as a dated CSV file. */
export const exportCsv = (name, rows) => {
    const csv = Papa.unparse(rows, { escapeFormulae: FORMULA });
    const day = new Date().toLocaleDateString('en-CA');
    // The byte-order mark makes Excel read the file as UTF-8.
    saveAs(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }), `${name}-${day}.csv`);
};
