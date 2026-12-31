import type { CategoryId } from './types';

export interface Category {
  id: CategoryId;
  name: string;
  /** Short label for the navigation bar. */
  nav: string;
  title: string;
  description: string;
  intro: string;
}

export const CATEGORIES: Category[] = [
  {
    id: 'loans',
    name: 'Mortgage & Loan Calculators',
    nav: 'Loans',
    title: 'Mortgage & Loan Calculators',
    description:
      'Free mortgage, auto loan, student loan and debt payoff calculators. See monthly payments, total interest and a full amortization schedule.',
    intro:
      'Work out what a loan really costs before you sign. Every calculator shows the monthly payment, the total interest and a payment-by-payment schedule you can download.',
  },
  {
    id: 'investing',
    name: 'Savings & Investing Calculators',
    nav: 'Investing',
    title: 'Savings, Investing & Retirement Calculators',
    description:
      'Free compound interest, savings, 401(k), Roth IRA and retirement calculators. See how your money grows year by year.',
    intro:
      'See how savings and investments grow over time, how much you need to retire, and what inflation does to your money along the way.',
  },
  {
    id: 'tax-pay',
    name: 'Tax & Paycheck Calculators',
    nav: 'Taxes & Pay',
    title: 'Tax, Salary & Paycheck Calculators',
    description:
      'Free US paycheck, federal income tax, sales tax and salary calculators, updated for the 2026 and 2027 tax years.',
    intro:
      'Estimate take-home pay, federal income tax and sales tax with current IRS figures, and convert between hourly, monthly and annual pay.',
  },
  {
    id: 'health',
    name: 'Health & Fitness Calculators',
    nav: 'Health',
    title: 'Health & Fitness Calculators',
    description:
      'Free BMI, calorie, body fat, macro, pregnancy due date and running pace calculators based on published formulas.',
    intro:
      'Check body measurements, plan calories and macros, and track fitness goals. Each calculator names the formula it uses so you can check it against your doctor’s advice.',
  },
  {
    id: 'math',
    name: 'Math Calculators',
    nav: 'Math',
    title: 'Math Calculators',
    description:
      'Free percentage, fraction, average, standard deviation and geometry calculators that show every step of the working.',
    intro: 'Percentages, fractions, statistics, algebra and geometry, with the working shown line by line.',
  },
  {
    id: 'time-date',
    name: 'Date & Time Calculators',
    nav: 'Date & Time',
    title: 'Date & Time Calculators',
    description:
      'Free age, days between dates, business days, hours worked and time zone calculators.',
    intro: 'Count days between dates, find your exact age, add up hours worked and convert between time zones.',
  },
  {
    id: 'home-diy',
    name: 'Home & DIY Calculators',
    nav: 'Home & DIY',
    title: 'Home Improvement & DIY Calculators',
    description:
      'Free square footage, concrete, paint, tile, flooring, mulch and electricity cost calculators for home projects.',
    intro:
      'Measure once and buy the right amount. Estimate materials and costs for flooring, paint, concrete, landscaping and energy use.',
  },
  {
    id: 'everyday',
    name: 'Everyday Calculators',
    nav: 'Everyday',
    title: 'Everyday Calculators',
    description: 'Free tip, discount, GPA, grade, fuel cost and gas mileage calculators for daily decisions.',
    intro: 'Quick answers for daily life: splitting a check, checking a sale price, working out a grade or planning a road trip.',
  },
  {
    id: 'conversions',
    name: 'Unit Converters',
    nav: 'Converters',
    title: 'Unit Converters',
    description:
      'Free unit converters for length, weight, temperature, volume, area, speed and cooking measurements, with conversion tables.',
    intro: 'Convert between US customary and metric units. Every converter shows the exact factor and a reference table.',
  },
];

export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, Category>;
