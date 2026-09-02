export interface PayslipRow {
  label: string;
  amount: number;
}

export interface Payslip {
  id: string;
  month: number;
  year: number;
  payPeriod: string;
  generated: boolean;
  grossPay: number;
  totalDeductions: number;
  netPay: number;
  earnings: PayslipRow[];
  deductions: PayslipRow[];
}

const PDF_BASE = 'https://trellisco.in/api/payslips/';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function payslipPdfUrl(p: Payslip): string | null {
  if (!p.generated) return null;
  return `${PDF_BASE}${p.id}/download/`;
}

export function formatINR(amount: number): string {
  return '₹' + amount.toLocaleString('en-IN');
}

function buildPayslip(year: number, month: number, opts: { bonus?: number; generated?: boolean } = {}): Payslip {
  const earnings: PayslipRow[] = [
    { label: 'Basic Salary', amount: 38000 },
    { label: 'House Rent Allowance', amount: 12500 },
    { label: 'Conveyance Allowance', amount: 1600 },
    { label: 'Special Allowance', amount: 8000 },
  ];
  if (opts.bonus) {
    earnings.push({ label: 'Performance Bonus', amount: opts.bonus });
  }
  const deductions: PayslipRow[] = [
    { label: 'Provident Fund', amount: 2600 },
    { label: 'Professional Tax', amount: 200 },
    { label: 'Income Tax (TDS)', amount: 2500 },
    { label: 'Group Insurance', amount: 850 },
  ];
  const grossPay = earnings.reduce((sum, r) => sum + r.amount, 0);
  const totalDeductions = deductions.reduce((sum, r) => sum + r.amount, 0);

  return {
    id: `PSL-${year}-${String(month).padStart(2, '0')}`,
    month,
    year,
    payPeriod: `${MONTH_NAMES[month - 1]} ${year}`,
    generated: opts.generated ?? true,
    grossPay,
    totalDeductions,
    netPay: grossPay - totalDeductions,
    earnings,
    deductions,
  };
}

export function getMockPayslips(): Payslip[] {
  return [
    buildPayslip(2026, 8, { bonus: 4000 }),
    buildPayslip(2026, 7),
    buildPayslip(2026, 6),
    buildPayslip(2026, 5),
    buildPayslip(2026, 4),
    buildPayslip(2026, 3, { generated: false }),
  ];
}

export function getLatestPayslip(payslips: Payslip[]): Payslip | null {
  if (payslips.length === 0) return null;
  return [...payslips].sort((a, b) => b.year - a.year || b.month - a.month)[0];
}
