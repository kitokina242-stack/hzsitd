export const ETHIOPIAN_MONTHS = [
  'መስከረም',
  'ጥቅምት',
  'ህዳር',
  'ታህሳስ',
  'ጥር',
  'የካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰኔ',
  'ሐምሌ',
  'ነሐሴ',
  'ጳጉሜ',
];

const ETHIOPIAN_EPOCH_JDN = 1723856;

export interface EthiopianDate {
  year: number;
  month: number; // 1 - 13 (13 = Pagume)
  day: number;
}

const gregorianToJdn = (year: number, month: number, day: number) => {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
};

const jdnToGregorian = (jdn: number) => {
  const f = jdn + 1401 + Math.floor((Math.floor((4 * jdn + 274277) / 146097) * 3) / 4) - 38;
  const e = 4 * f + 3;
  const g = Math.floor((e % 1461) / 4);
  const h = 5 * g + 2;
  const day = Math.floor((h % 153) / 5) + 1;
  const month = ((Math.floor(h / 153) + 2) % 12) + 1;
  const year = Math.floor(e / 1461) - 4716 + Math.floor((12 + 2 - month) / 12);
  return { year, month, day };
};

/** Pagume (month 13) has 6 days in a leap year (year % 4 === 3), otherwise 5. */
export const daysInEthiopianMonth = (year: number, month: number): number =>
  month < 13 ? 30 : year % 4 === 3 ? 6 : 5;

export function toEthiopianDate(
  gregorianYear: number,
  gregorianMonth: number,
  gregorianDay: number
): EthiopianDate {
  const days = gregorianToJdn(gregorianYear, gregorianMonth, gregorianDay) - ETHIOPIAN_EPOCH_JDN;
  const cycle = days % 1461;
  const inCycle = (cycle % 365) + 365 * Math.floor(cycle / 1460);
  return {
    year: 4 * Math.floor(days / 1461) + Math.floor(cycle / 365) - Math.floor(cycle / 1460),
    month: Math.floor(inCycle / 30) + 1,
    day: (inCycle % 30) + 1,
  };
}

/** Ethiopian year / month / day -> "YYYY-MM-DD" (Gregorian) for backend storage. */
export function fromEthiopianDate(year: number, month: number, day: number): string {
  const jdn = ETHIOPIAN_EPOCH_JDN + 365 * year + Math.floor(year / 4) + 30 * (month - 1) + day - 1;
  const g = jdnToGregorian(jdn);
  return `${String(g.year).padStart(4, '0')}-${String(g.month).padStart(2, '0')}-${String(g.day).padStart(2, '0')}`;
}

export function isoToEthiopian(iso: string): EthiopianDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? toEthiopianDate(Number(match[1]), Number(match[2]), Number(match[3])) : null;
}

export function formatEthiopianDate(input: string | Date): string {
  let et: EthiopianDate | null;
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return '';
    et = toEthiopianDate(input.getFullYear(), input.getMonth() + 1, input.getDate());
  } else {
    et = isoToEthiopian(input);
  }
  return et ? `${ETHIOPIAN_MONTHS[et.month - 1]} ${et.day} ቀን ${et.year} ዓ.ም` : '';
}
