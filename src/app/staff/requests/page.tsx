import type { Metadata } from "next";
import { RequestsList } from "@/components/staff/requests-list";
import { requireRole } from "@/lib/auth/dal";
import { formatDateShort } from "@/lib/format";
import { getStaffStoreRequests } from "@/lib/store-requests/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Riwayat Store Request — Gudang Nimo",
};

export default async function StaffRequestsPage() {
  const user = await requireRole("staff");
  const requests = await getStaffStoreRequests(user);

  // Map DB view items to client component format
  const requestItems = requests.map((view) => ({
    id: view.id,
    requestNumber: view.requestNumber,
    propertyName: view.propertyName,
    requesterName: view.requesterName,
    department: view.department,
    status: view.status,
    note: view.note,
    createdAt: formatDateShort(new Date(view.createdAt)),
    items: view.items.map((item) => ({
      productId: item.productId ?? "",
      name: item.name,
      sku: item.sku,
      unit: item.unit,
      categoryName: item.categoryName,
      emoji: item.emoji,
      qty: item.qty,
      price: item.price,
      lineTotal: item.lineTotal,
    })),
    itemCount: view.itemCount,
    unitCount: view.unitCount,
    total: view.total,
    ...(view.rejectionReason && { rejectionReason: view.rejectionReason }),
    ...(view.cancellationReason && { cancellationReason: view.cancellationReason }),
  }));

  return <RequestsList requests={requestItems} role="staff" />;
}