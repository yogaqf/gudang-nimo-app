"use client";

import { useState } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PROPERTIES } from "@/lib/mock-data";

export function PropertyFilterSelect() {
  const [propertyFilter, setPropertyFilter] = useState("all");

  return (
    <Select value={propertyFilter} onValueChange={setPropertyFilter}>
      <SelectTrigger className="w-full sm:w-52" aria-label="Filter property">
        <SelectValue placeholder="Semua property" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">Semua Property</SelectItem>
        {PROPERTIES.map((property) => (
          <SelectItem key={property.id} value={property.id}>
            {property.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
