/**
 * timePattern —— `%pattern` 时间格式展开（原 `y$e` @3680369、`Ph`/`tKt`/`sfe`/`nKt`/`pj`/`iKt`）。
 *
 * 只实现 strftime 子集里原版支持的那些指令；**未知指令原样保留**（`%q` → `%q`），
 * `%-X` 去掉补零，`%e/%k/%l` 用空格补齐。名称类（`%a/%A/%b/%B`）走 locales，
 * `%Z`/`%z` 由 parts 里的时区名与“墙钟 vs UTC”反推。
 *
 * 期望值来自把原 bundle 里这段函数抠出来直接跑（见 test/timePattern.test.ts）。
 */

/** k0 —— Intl.DateTimeFormat 缓存 */
const cache = new Map<string, Intl.DateTimeFormat>();
function k0(locale: string | undefined, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale ?? ""}|${JSON.stringify(options)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const formatter = new Intl.DateTimeFormat(locale, options);
  cache.set(key, formatter);
  return formatter;
}
/** av —— 合并 timeZone */
function av(
  options: Intl.DateTimeFormatOptions,
  timeZone: string | undefined,
): Intl.DateTimeFormatOptions {
  return timeZone ? { ...options, timeZone } : options;
}

/* y$e @3680369 —— %pattern（strftime 子集）展开器 */

/** 取 parts 用的固定 option 集（原 Yqt @3680070） */
const STRF_PARTS: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short",
};
const STRF_WEEKDAY_SHORT: Intl.DateTimeFormatOptions = { weekday: "short", calendar: "gregory" };
const STRF_WEEKDAY_LONG: Intl.DateTimeFormatOptions = { weekday: "long", calendar: "gregory" };
const STRF_MONTH_SHORT: Intl.DateTimeFormatOptions = { month: "short", calendar: "gregory" };
const STRF_MONTH_LONG: Intl.DateTimeFormatOptions = { month: "long", calendar: "gregory" };

/** Ph @368157 —— 补零（`-` 修饰符 = 不补） */
function padNum(value: number, bare: string): string {
  return bare ? String(value) : String(value).padStart(2, "0");
}
/** tKt @368158 —— 三位日序补零 */
function padDayOfYear(value: number, bare: string): string {
  return bare ? String(value) : String(value).padStart(3, "0");
}
/** sfe @368159 —— 空格补齐（`e`/`k`/`l` 用） */
function padSpace(value: number, bare: string): string {
  return bare ? String(value) : String(value).padStart(2, " ");
}
/** nKt @368160 —— 年内第几天（1 起） */
function dayOfYear(year: number, month: number, day: number): number {
  return (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000 + 1;
}
/** pj @368161 —— 本地化名称（周几/月名） */
function localizedName(
  date: Date,
  locale: string | undefined,
  timeZone: string | undefined,
  options: Intl.DateTimeFormatOptions,
): string {
  return k0(locale ?? "en-US", av(options, timeZone)).format(date);
}
/** iKt @368162 —— %z 时区偏移（相对 UTC，±HHMM） */
function utcOffset(
  date: Date,
  year: number,
  month: number,
  day: number,
  hour: number,
  parts: Record<string, string>,
): string {
  const wall = Date.UTC(year, month - 1, day, hour, Number(parts.minute), Number(parts.second));
  const base = Math.floor(date.getTime() / 1000) * 1000;
  const minutes = Math.round((wall - base) / 60000);
  const sign = minutes < 0 ? "-" : "+";
  const magnitude = Math.abs(minutes);
  return `${sign}${String(Math.floor(magnitude / 60)).padStart(2, "0")}${String(magnitude % 60).padStart(2, "0")}`;
}

/** y$e @3680369 —— 把 %Y-%m-%d 之类展开成实际文本（未知指令原样保留） */
export function expandPattern(
  pattern: string,
  date: Date,
  opts: { locale?: string; timeZone?: string },
): string {
  const locale = opts.locale;
  const timeZone = opts.timeZone;
  const raw = k0("en-US", av(STRF_PARTS, timeZone)).formatToParts(date);
  const parts: Record<string, string> = {};
  for (const part of raw) parts[part.type] = part.value;
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour);
  const hour12 = ((hour + 11) % 12) + 1;
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return pattern.replace(/%(-?)([\s\S])/g, (whole, bare: string, flag: string) => {
    switch (flag) {
      case "Y":
        return String(year);
      case "y":
        return padNum(year % 100, bare);
      case "C":
        return padNum(Math.floor(year / 100), bare);
      case "m":
        return padNum(month, bare);
      case "d":
        return padNum(day, bare);
      case "e":
        return padSpace(day, bare);
      case "j":
        return padDayOfYear(dayOfYear(year, month, day), bare);
      case "u":
        return String(weekday === 0 ? 7 : weekday);
      case "w":
        return String(weekday);
      case "H":
        return padNum(hour, bare);
      case "k":
        return padSpace(hour, bare);
      case "I":
        return padNum(hour12, bare);
      case "l":
        return padSpace(hour12, bare);
      case "M":
        return padNum(Number(parts.minute), bare);
      case "S":
        return padNum(Number(parts.second), bare);
      case "p":
        return hour < 12 ? "AM" : "PM";
      case "P":
        return hour < 12 ? "am" : "pm";
      case "s":
        return String(Math.floor(date.getTime() / 1000));
      case "a":
        return localizedName(date, locale, timeZone, STRF_WEEKDAY_SHORT);
      case "A":
        return localizedName(date, locale, timeZone, STRF_WEEKDAY_LONG);
      case "b":
      case "h":
        return localizedName(date, locale, timeZone, STRF_MONTH_SHORT);
      case "B":
        return localizedName(date, locale, timeZone, STRF_MONTH_LONG);
      case "Z":
        return parts.timeZoneName ?? "";
      case "z":
        return utcOffset(date, year, month, day, hour, parts);
      case "F":
        return `${year}-${padNum(month, "")}-${padNum(day, "")}`;
      case "D":
        return `${padNum(month, "")}/${padNum(day, "")}/${padNum(year % 100, "")}`;
      case "T":
        return `${padNum(hour, "")}:${parts.minute}:${parts.second}`;
      case "R":
        return `${padNum(hour, "")}:${parts.minute}`;
      case "r":
        return `${padNum(hour12, "")}:${parts.minute}:${parts.second} ${hour < 12 ? "AM" : "PM"}`;
      case "%":
        return "%";
      default:
        return whole;
    }
  });
}

