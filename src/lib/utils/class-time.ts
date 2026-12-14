const classDateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "full",
  timeStyle: "short",
  hour12: true,
});

function parseTimestamp(value?: string | null) {
  if (!value) return null;
  // Supabase timestamps have an offset. Treat legacy offset-free database timestamps as UTC.
  const timestamp = value.replace(" ", "T");
  const withOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp)
    ? timestamp
    : /[+-]\d{2}$/.test(timestamp) && timestamp.includes("T")
      ? `${timestamp}:00`
      : `${timestamp}Z`;
  const date = new Date(withOffset);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatClassTime(start?: string | null, end?: string | null) {
  const from = parseTimestamp(start);
  if (!from) return null;
  const to = parseTimestamp(end);
  const formatted = to && to > from ? classDateTime.formatRange(from, to) : classDateTime.format(from);
  return `${formatted} IST`;
}
