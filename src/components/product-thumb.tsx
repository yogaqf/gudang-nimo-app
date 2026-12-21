import { cn } from "@/lib/utils";

export function ProductThumb({
  imageUrl,
  emoji,
  gradient,
  alt,
  className,
  emojiClassName,
}: {
  imageUrl?: string | null;
  emoji: string;
  gradient?: string | null;
  alt: string;
  className?: string;
  emojiClassName?: string;
}) {
  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-linear-to-br from-muted via-muted to-background",
        gradient,
        className,
      )}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- foto produk disimpan sebagai data URL di database
        <img
          src={imageUrl}
          alt={alt}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <span aria-hidden className={cn("leading-none", emojiClassName ?? "text-lg")}>
          {emoji}
        </span>
      )}
    </span>
  );
}
