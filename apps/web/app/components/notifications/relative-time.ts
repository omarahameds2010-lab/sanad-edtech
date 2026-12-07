/** «الآن» / «قبل 5 دقائق» / «امبارح» / «قبل 3 أيام» / a full date after a week. */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "الآن";
  if (minutes < 60) return `قبل ${minutes} دقيقة`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `قبل ${hours} ساعة`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "امبارح";
  if (days < 7) return `قبل ${days} أيام`;
  return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(date);
}
