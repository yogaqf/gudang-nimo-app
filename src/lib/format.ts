export function formatIDR(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function formatCompactIDR(value: number): string {
  if (value >= 1_000_000_000) {
    return `Rp ${formatDecimal(value / 1_000_000_000)} M`;
  }
  if (value >= 1_000_000) {
    return `Rp ${formatDecimal(value / 1_000_000)} jt`;
  }
  if (value >= 1_000) {
    return `Rp ${formatDecimal(value / 1_000)} rb`;
  }
  return formatIDR(value);
}

function formatDecimal(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatDateLong(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatDateShort(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTimeShort(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function buildSrNumber(date: Date, departmentCode: string, sequence: number): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `SR-${departmentCode}-${year}${month}${day}-${String(sequence).padStart(3, "0")}`;
}

export function buildBorrowingNumber(date: Date, sequence: number): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `BRW-${year}${month}${day}-${String(sequence).padStart(3, "0")}`;
}

export function buildSrWhatsAppUrl(params: {
  requestNumber: string;
  propertyName: string;
  department: string;
  requesterName: string;
  status: string;
  note: string;
  total: number;
  items: Array<{ name: string; qty: number; unit: string }>;
}): string {
  const lines = [
    `*Store Request: ${params.requestNumber}*`,
    `Property: ${params.propertyName}`,
    `Departemen: ${params.department || "-"}`,
    `Requester: ${params.requesterName}`,
    `Status: ${params.status}`,
    "",
    "*Daftar Barang:*",
    ...params.items.map((item, i) => `${i + 1}. ${item.name} (${item.qty} ${item.unit})`),
    "",
    `Total Nilai: ${formatIDR(params.total)}`,
    params.note ? `Catatan: ${params.note}` : "",
  ].filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""));

  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}
