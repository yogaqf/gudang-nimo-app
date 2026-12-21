"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Boxes,
  CircleCheck,
  ClipboardCheck,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  ShoppingBag,
  UserRound,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { loginAction } from "@/lib/auth/actions";
import { cn } from "@/lib/utils";
import { DEMO_ACCOUNTS } from "@/lib/mock-data";

const highlights = [
  {
    icon: ShoppingBag,
    title: "Katalog seperti e-commerce",
    description: "Staff memilih barang, keranjang otomatis terisi, checkout jadi SR.",
  },
  {
    icon: ShieldCheck,
    title: "Approval terpusat Finance",
    description: "Setujui atau tolak SR dengan alasan yang tercatat.",
  },
  {
    icon: Boxes,
    title: "Stok akurat per property",
    description: "Gudang, katalog, dan riwayat terpisah tiap property.",
  },
  {
    icon: ClipboardCheck,
    title: "Peminjaman antar-property",
    description: "Pantau kewajiban barang dan verifikasi pengembalian.",
  },
];

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function fillAccount(index: number) {
    const account = DEMO_ACCOUNTS[index];
    setUsername(account.username);
    setPassword(account.password);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    if (!username.trim() || !password) {
      setError("Username dan password wajib diisi.");
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const result = await loginAction({ username, password });

      if (!result.ok) {
        setError(result.error);
        toast.error("Login gagal", { description: result.error });
        setLoading(false);
        return;
      }

      toast.success("Login berhasil", {
        description: "Membuka halaman utama akunmu…",
      });
      router.replace(result.redirectTo);
      router.refresh();
    } catch (error) {
      console.error("[login] submit error:", error);
      setError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
      toast.error("Login gagal", {
        description: "Terjadi kendala jaringan atau server.",
      });
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-zinc-950 p-10 text-white lg:flex xl:p-14">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -left-24 size-[28rem] rounded-full bg-sky-500/20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -bottom-32 size-[26rem] rounded-full bg-emerald-500/15 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:44px_44px]"
        />

        <div className="relative flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-white text-zinc-950">
            <Warehouse className="size-5" />
          </div>
          <div>
            <p className="text-lg font-semibold tracking-tight">Gudang Nimo</p>
            <p className="text-xs text-zinc-400">
              Multi-Property Warehouse &amp; Store Request
            </p>
          </div>
        </div>

        <div className="relative max-w-xl space-y-6">
          <Badge
            variant="outline"
            className="border-white/15 bg-white/5 text-zinc-200"
          >
            <span className="size-1.5 rounded-full bg-emerald-400" />
            Sistem terpadu seluruh property
          </Badge>
          <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight xl:text-5xl">
            Store Request dan gudang, dalam satu alur yang rapi.
          </h1>
          <p className="text-base leading-relaxed text-zinc-300">
            Dari staff memilih barang di katalog, Finance menyetujui, gudang
            menyiapkan, sampai serah terima — semuanya tercatat dan stok selalu
            akurat.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {highlights.map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm"
              >
                <div className="mb-2 flex size-8 items-center justify-center rounded-lg bg-white/10">
                  <item.icon className="size-4" />
                </div>
                <p className="text-sm font-medium">{item.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
              Nimo Resort Ubud
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
              Nimo Beach Sanur
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
              Nimo Cliff Jimbaran
            </span>
          </div>
          <span>v0.2 · Auth &amp; Database Aktif</span>
        </div>
      </section>

      <section className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="mx-auto w-full max-w-md space-y-7">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Warehouse className="size-5" />
            </div>
            <div>
              <p className="font-semibold tracking-tight">Gudang Nimo</p>
              <p className="text-xs text-muted-foreground">
                Multi-Property Warehouse &amp; Store Request
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-semibold tracking-tight">
              Masuk ke akunmu
            </h2>
            <p className="text-sm text-muted-foreground">
              Gunakan username dan password yang diberikan Admin/Storekeeper.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">
                Coba sebagai (akun demo)
              </p>
              <Badge variant="secondary">Tersimpan di database</Badge>
            </div>
            <div className="grid gap-2">
              {DEMO_ACCOUNTS.map((account, index) => {
                const active = username === account.username;
                return (
                  <button
                    key={account.role}
                    type="button"
                    onClick={() => fillAccount(index)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                      "hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active && "border-primary bg-muted/60",
                    )}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                      {account.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        {account.label}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {account.description}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-md bg-muted px-2 py-1 font-mono text-[11px] text-muted-foreground">
                      {account.username}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative">
            <Separator />
            <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-background px-3 text-[11px] text-muted-foreground">
              atau isi manual
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="username"
                  name="username"
                  autoComplete="username"
                  placeholder="admin / finance / staff"
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    if (error) setError(null);
                  }}
                  className="h-10 pl-9"
                  aria-invalid={Boolean(error)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <span
                  className="text-xs text-muted-foreground"
                  title="Hubungi Admin/Storekeeper untuk reset password"
                >
                  Lupa password?
                </span>
              </div>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (error) setError(null);
                  }}
                  className="h-10 pr-10 pl-9"
                  aria-invalid={Boolean(error)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={
                    showPassword ? "Sembunyikan password" : "Tampilkan password"
                  }
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
              {error && <p className="text-xs text-destructive">{error}</p>}
            </div>

            <Button
              type="submit"
              size="lg"
              className="h-11 w-full"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="animate-spin" />
                  Memeriksa akun...
                </>
              ) : (
                <>
                  Masuk
                  <ArrowRight />
                </>
              )}
            </Button>
          </form>

          <Card className="border-dashed bg-muted/30">
            <CardHeader className="gap-1">
              <CardTitle className="flex items-center gap-2 text-sm">
                <CircleCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
                Login Asli, Terhubung Database
              </CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Username dan password diverifikasi di server terhadap hash
                scrypt di Neon PostgreSQL. Sesi login disimpan pada cookie
                httpOnly dan setiap halaman dilindungi pemeriksaan role di
                server.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs leading-relaxed text-muted-foreground">
              <p>
                Akun demo tersedia di database —{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono">
                  admin
                </code>{" "}
                /{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono">
                  admin123
                </code>
                ,{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono">
                  finance
                </code>{" "}
                /{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono">
                  finance123
                </code>
                ,{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono">
                  staff
                </code>{" "}
                /{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono">
                  staff123
                </code>
                . Klik kartu akun di atas untuk mengisi otomatis.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  );
}
