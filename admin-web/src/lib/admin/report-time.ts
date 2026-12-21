export function localDate(time: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(time));
  const get = (key: string) => parts.find((part) => part.type === key)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export function dayStart(date: string, timeZone: string) {
  let low = Date.parse(date) - 36 * 3600000;
  let high = Date.parse(date) + 36 * 3600000;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (localDate(middle, timeZone) < date) low = middle + 1;
    else high = middle;
  }
  if (localDate(low, timeZone) !== date)
    throw new Error("Local calendar date does not exist");
  return low;
}
