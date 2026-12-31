// Shared types for every calculator on the site.
// A calculator file in src/calculators/<slug>.ts exports two things:
//   export const calc: CalcLogic  -> the inputs and the math (shipped to the browser)
//   export const page: CalcPage   -> SEO metadata and written content (build time only)

export type CategoryId =
  | 'loans'
  | 'investing'
  | 'tax-pay'
  | 'health'
  | 'math'
  | 'time-date'
  | 'home-diy'
  | 'everyday'
  | 'conversions';

export type Values = Record<string, any>;

export interface Option {
  value: string;
  label: string;
}

interface FieldBase {
  /** Unique id; also the key in the values object and the URL parameter name. Lowercase letters/digits only. */
  id: string;
  label: string;
  /** One short line under the input. */
  help?: string;
  /** Show this field only when another (select) field has one of these values, e.g. { units: 'us' } or { mode: ['a', 'b'] }. */
  showIf?: Record<string, string | string[]>;
  /** Take half the form width so two related fields sit side by side. */
  half?: boolean;
}

export interface NumberField extends FieldBase {
  type: 'number';
  default: number;
  min?: number;
  max?: number;
  /** Shown before the input, e.g. '$'. */
  prefix?: string;
  /** Shown after the input, e.g. '%', 'years', 'lb'. */
  suffix?: string;
  /** Empty input counts as 0 instead of an error. */
  optional?: boolean;
  /** Do not add thousands separators (use for years, zip codes). */
  noGroup?: boolean;
}

export interface SelectField extends FieldBase {
  type: 'select';
  options: Option[];
  default: string;
  /** Render as a row of buttons instead of a dropdown. Use for 2 to 4 short options. */
  segmented?: boolean;
}

export interface DateField extends FieldBase {
  type: 'date';
  /** 'today', 'today+30', 'today-365', or an ISO date such as '1990-06-15'. */
  default: string;
}

export interface TimeField extends FieldBase {
  type: 'time';
  /** 24-hour 'HH:MM'. */
  default: string;
}

export interface TextField extends FieldBase {
  type: 'text';
  default: string;
  placeholder?: string;
  multiline?: boolean;
}

export type ColumnField = NumberField | SelectField | TextField | TimeField;

export interface RowsField extends FieldBase {
  type: 'rows';
  columns: ColumnField[];
  /** Starting rows; each is an object keyed by column id. */
  default: Values[];
  addLabel?: string;
  maxRows?: number;
}

export type Field = NumberField | SelectField | DateField | TimeField | TextField | RowsField;

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';
export type Fmt = 'usd' | 'usd0' | 'num' | 'pct';

export interface ResultItem {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
}

export type Chart =
  | { type: 'donut'; segments: { label: string; value: number }[]; format?: Fmt }
  | {
      type: 'line';
      xLabels: string[];
      series: { label: string; values: number[] }[];
      format?: Fmt;
      /** Stack the series on top of each other (e.g. contributions + interest = balance). */
      stacked?: boolean;
    }
  | { type: 'bars'; bars: { label: string; value: number; display?: string }[]; format?: Fmt }
  | {
      type: 'gauge';
      min: number;
      max: number;
      value: number;
      /** Bands from min upward; each ends at `to`. */
      bands: { to: number; label: string; tone: Tone }[];
    };

export interface ResultTable {
  title: string;
  columns: string[];
  rows: string[][];
  note?: string;
}

export interface ResultOk {
  primary: {
    label: string;
    value: string;
    /** Small line under the big number. */
    sub?: string;
    /** Numeric value of the headline; enables the +/- difference in what-if comparisons. */
    n?: number;
    fmt?: Fmt;
    tone?: Tone;
  };
  /** One plain-English sentence explaining the result. */
  summary?: string;
  items?: ResultItem[];
  chart?: Chart;
  chartTitle?: string;
  /** Optional second chart, shown under the first. */
  chart2?: Chart;
  chart2Title?: string;
  table?: ResultTable;
  /** "Show the math": each string is one line of working, using the visitor's own numbers. */
  steps?: string[];
  notes?: string[];
}

export interface ResultError {
  error: string;
}

export type Result = ResultOk | ResultError;

export interface WhatIf {
  label: string;
  /** Return a changed copy of the values. */
  change: (v: Values) => Values;
}

export interface CalcLogic {
  fields: Field[];
  compute: (v: Values) => Result;
  whatIf?: WhatIf[];
  /** Show what-if differences without green/red judgement (use where bigger is neither better nor worse, e.g. health). */
  neutralWhatIf?: boolean;
  /** Hide "Save to compare" so results are never stored in the browser (e.g. generated passwords). */
  noSave?: boolean;
  /** Lower is better for the headline number (payments, costs). Colors what-if differences. */
  lowerIsBetter?: boolean;
}

export interface Faq {
  q: string;
  /** Plain text or simple inline HTML (<a>, <strong>, <em>). */
  a: string;
}

export interface Section {
  heading: string;
  /** HTML body: <p>, <ul>, <ol>, <table>, <strong>. No headings inside. */
  html: string;
}

export interface CalcPage {
  slug: string;
  /** Short display name, e.g. 'Mortgage Calculator'. */
  name: string;
  category: CategoryId;
  /** <title> tag, 45 to 60 characters, primary keyword first. The site name is appended automatically. */
  title: string;
  /** Meta description, 120 to 165 characters. */
  description: string;
  /** One or two sentences under the H1. */
  intro: string;
  /** The formula in plain text, shown in a highlighted box. Optional. */
  formula?: string;
  sections: Section[];
  faqs: Faq[];
  /** Slugs of 4 to 6 related calculators. Unknown slugs are dropped at build time. */
  related: string[];
  /** ISO date this page was last reviewed. */
  updated: string;
  sources?: { label: string; url: string }[];
  /** Featured on the home page. */
  popular?: boolean;
  /** Alternate names people search for; used by on-site search. */
  aliases?: string[];
}
