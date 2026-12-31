// Shared numbers for the "$X an hour" and "$X a year" pages.
import { fed, ficaTax, ordinaryTax } from './tax';

export const WAGES = [...Array.from({ length: 51 }, (_, i) => 10 + i), 65, 70, 75, 80, 90, 100];
export const SALARIES = [...Array.from({ length: 25 }, (_, i) => 30000 + i * 5000), 175000, 200000, 250000];

/** Federal income tax + FICA for a single filer taking the standard deduction. No state tax. */
export function afterTax(gross: number, year = '2027') {
  const std = fed(year).standardDeduction.single;
  const income = ordinaryTax(gross - std, 'single', year);
  const fica = ficaTax(gross, 'single', year);
  const ficaTotal = fica.ss + fica.medicare + fica.addl;
  return { std, federal: income.tax, marginal: income.marginal, fica: ficaTotal, net: gross - income.tax - ficaTotal };
}
