export function returnFromReceipt() {
  if (window.DucklingReceipt) window.DucklingReceipt.closeReceipt();
  else window.history.back();
}

export function printReceipt() {
  if (window.DucklingReceipt) window.DucklingReceipt.printReceipt();
  else window.print();
}
