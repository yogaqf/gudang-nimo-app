import type { Metadata } from "next";

import { PropertyManager } from "@/components/admin/property-manager";
import { getManagedProperties } from "@/lib/properties/queries";

export const metadata: Metadata = {
  title: "Daftar Property — Gudang Nimo",
};

export default async function FinancePropertiesPage() {
  const properties = await getManagedProperties();
  return <PropertyManager properties={properties} />;
}
