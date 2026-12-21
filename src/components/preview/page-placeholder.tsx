import Link from "next/link";
import { ArrowLeft, CircleCheck, type LucideIcon } from "lucide-react";

import { PropertyFilterSelect } from "@/components/preview/property-filter-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function PagePlaceholder({
  title,
  description,
  phase,
  icon: Icon,
  features,
  backHref,
}: {
  title: string;
  description: string;
  phase: string;
  icon: LucideIcon;
  features: string[];
  backHref: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Badge variant="secondary" className="mb-1">
            Segera Hadir
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {title}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>

        <PropertyFilterSelect />
      </div>

      <Card className="max-w-3xl gap-6">
        <CardHeader className="gap-3">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Icon className="size-6" />
          </div>
          <div className="space-y-1">
            <CardTitle>{title}</CardTitle>
            <CardDescription>{phase}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Halaman ini sudah terhubung ke navigasi dan siap diisi pada tahap
            implementasi berikutnya. Rencana kapabilitasnya:
          </p>
          <ul className="space-y-2.5">
            {features.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 text-sm">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          <Button variant="outline" size="sm" asChild>
            <Link href={backHref}>
              <ArrowLeft />
              Kembali ke Dashboard
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
