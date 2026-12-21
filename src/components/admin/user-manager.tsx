"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getInitials, ROLE_LABEL, ROLE_OPTIONS } from "@/lib/auth/roles";
import { formatDateTimeShort } from "@/lib/format";
import type { Role } from "@/lib/types";
import {
  createUserAction,
  resetUserPasswordAction,
  setUserActiveAction,
  updateUserAction,
} from "@/lib/users/actions";
import type {
  ManagedUser,
  PropertyOption,
  UserFieldErrors,
} from "@/lib/users/types";
import { cn } from "@/lib/utils";

const ROLE_BADGE_CLASS: Record<Role, string> = {
  admin:
    "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  finance: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  staff:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
};

interface UserFormState {
  name: string;
  username: string;
  email: string;
  role: Role;
  department: string;
  departmentCode: string;
  propertyId: string;
  isActive: boolean;
  password: string;
}

const EMPTY_FORM: UserFormState = {
  name: "",
  username: "",
  email: "",
  role: "staff",
  department: "",
  departmentCode: "",
  propertyId: "",
  isActive: true,
  password: "",
};

const EMPTY_PASSWORD_FORM = {
  newPassword: "",
};

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  autoComplete,
  invalid,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="h-10 pr-10"
        aria-invalid={invalid}
        disabled={disabled}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
        aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function UserManager({
  users,
  properties,
  currentUserId,
}: {
  users: ManagedUser[];
  properties: PropertyOption[];
  currentUserId: string;
}) {
  const router = useRouter();

  // Filter daftar
  const [search, setSearch] = useState("");
  const [propertyFilter, setPropertyFilter] = useState<string>("all");
  const [roleFilter, setRoleFilter] = useState<"all" | Role>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Dialog tambah / edit
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<UserFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Dialog reset password
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetErrors, setResetErrors] = useState<UserFieldErrors>({});
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  // Dialog konfirmasi aktif/nonaktif
  const [toggleTarget, setToggleTarget] = useState<ManagedUser | null>(null);
  const [toggling, setToggling] = useState(false);

  const propertyScopedUsers = useMemo(
    () =>
      users.filter((user) => {
        if (propertyFilter === "all") return true;
        if (propertyFilter === "none") return user.propertyId === null;
        return user.propertyId === propertyFilter;
      }),
    [users, propertyFilter],
  );

  const activeCount = propertyScopedUsers.filter((user) => user.isActive).length;
  const staffCount = propertyScopedUsers.filter((user) => user.role === "staff").length;

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return propertyScopedUsers.filter((user) => {
      if (roleFilter !== "all" && user.role !== roleFilter) return false;
      if (statusFilter === "active" && !user.isActive) return false;
      if (statusFilter === "inactive" && user.isActive) return false;
      if (!query) return true;
      return [
        user.name,
        user.username,
        user.email,
        user.department ?? "",
        user.departmentCode ?? "",
        user.propertyName ?? "",
        ROLE_LABEL[user.role],
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [propertyScopedUsers, search, roleFilter, statusFilter]);

  function updateForm(patch: Partial<UserFormState>) {
    setForm((previous) => ({ ...previous, ...patch }));
    setFormErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  }

  function openCreate() {
    setEditingUser(null);
    setForm({ ...EMPTY_FORM });
    setFormErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(user: ManagedUser) {
    setEditingUser(user);
    setForm({
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
      department: user.department ?? "",
      departmentCode: user.departmentCode ?? "",
      propertyId: user.propertyId ?? "",
      isActive: user.isActive,
      password: "",
    });
    setFormErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function handleFormOpenChange(open: boolean) {
    if (saving) return;
    setFormOpen(open);
    if (!open) {
      setFormErrors({});
      setFormError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setFormErrors({});
    setFormError(null);

    const staffFields =
      form.role === "staff"
        ? {
            department: form.department,
            departmentCode: form.departmentCode,
            propertyId: form.propertyId,
          }
        : { department: "", departmentCode: "", propertyId: "" };

    try {
      const result = editingUser
        ? await updateUserAction({
            userId: editingUser.id,
            name: form.name,
            username: form.username,
            email: form.email,
            role: form.role,
            isActive: form.isActive,
            ...staffFields,
          })
        : await createUserAction({
            name: form.name,
            username: form.username,
            email: form.email,
            role: form.role,
            isActive: form.isActive,
            password: form.password,
            ...staffFields,
          });

      if (!result.ok) {
        setFormErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        toast.error("Gagal menyimpan pengguna", { description: result.error });
        return;
      }

      setFormOpen(false);
      setEditingUser(null);
      toast.success(result.message);
      router.refresh();
    } catch (error) {
      console.error("[users] submit error:", error);
      setFormError("Terjadi kendala jaringan atau server. Coba lagi.");
      toast.error("Terjadi kendala", {
        description: "Permintaan gagal diproses. Coba lagi beberapa saat.",
      });
    } finally {
      setSaving(false);
    }
  }

  function openReset(user: ManagedUser) {
    setResetTarget(user);
    setNewPassword(EMPTY_PASSWORD_FORM.newPassword);
    setResetErrors({});
    setResetError(null);
  }

  function handleResetOpenChange(open: boolean) {
    if (resetting) return;
    if (!open) {
      setResetTarget(null);
      setNewPassword("");
      setResetErrors({});
      setResetError(null);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetTarget || resetting) return;

    setResetting(true);
    setResetErrors({});
    setResetError(null);

    try {
      const result = await resetUserPasswordAction({
        userId: resetTarget.id,
        newPassword,
      });

      if (!result.ok) {
        setResetErrors(result.fieldErrors ?? {});
        setResetError(result.error);
        toast.error("Gagal mereset password", { description: result.error });
        return;
      }

      const name = resetTarget.name;
      setResetTarget(null);
      setNewPassword("");
      toast.success(result.message, {
        description: `Sampaikan password baru ke ${name} secara aman.`,
      });
      router.refresh();
    } catch (error) {
      console.error("[users] reset error:", error);
      setResetError("Terjadi kendala jaringan atau server. Coba lagi.");
      toast.error("Terjadi kendala", {
        description: "Permintaan gagal diproses. Coba lagi beberapa saat.",
      });
    } finally {
      setResetting(false);
    }
  }

  async function handleToggleActive() {
    if (!toggleTarget || toggling) return;

    setToggling(true);
    try {
      const result = await setUserActiveAction({
        userId: toggleTarget.id,
        isActive: !toggleTarget.isActive,
      });

      if (!result.ok) {
        toast.error("Gagal mengubah status akun", {
          description: result.error,
        });
        return;
      }

      setToggleTarget(null);
      toast.success(result.message);
      router.refresh();
    } catch (error) {
      console.error("[users] toggle error:", error);
      toast.error("Terjadi kendala", {
        description: "Permintaan gagal diproses. Coba lagi beberapa saat.",
      });
    } finally {
      setToggling(false);
    }
  }

  const editingSelf = editingUser?.id === currentUserId;
  const selectedRoleDescription = ROLE_OPTIONS.find(
    (option) => option.value === form.role,
  )?.description;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Filter pengguna berdasarkan property:
        </p>
        <Select value={propertyFilter} onValueChange={setPropertyFilter}>
          <SelectTrigger
            className="h-9 w-full text-xs sm:w-[220px]"
            aria-label="Filter property"
          >
            <SelectValue placeholder="Semua property" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Property</SelectItem>
            {properties.map((property) => (
              <SelectItem key={property.id} value={property.id}>
                {property.name}
              </SelectItem>
            ))}
            <SelectItem value="none">Semua / Tanpa property</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="gap-0 py-4">
          <CardContent className="px-4">
            <p className="text-xs text-muted-foreground">Total pengguna</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">
              {propertyScopedUsers.length}
            </p>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="px-4">
            <p className="text-xs text-muted-foreground">Akun aktif</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400">
              {activeCount}
            </p>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="px-4">
            <p className="text-xs text-muted-foreground">Staff departemen</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{staffCount}</p>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="px-4">
            <p className="text-xs text-muted-foreground">Nonaktif</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-muted-foreground">
              {propertyScopedUsers.length - activeCount}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="gap-4 border-b px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="size-4" />
                Daftar Pengguna
              </CardTitle>
              <CardDescription>
                Kelola akun, role, property, dan status aktif. Password disimpan
                sebagai hash scrypt dan tidak pernah ditampilkan.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              className="h-9 shrink-0"
              onClick={openCreate}
            >
              <Plus />
              Tambah Pengguna
            </Button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama, username, email, departemen, property…"
                className="h-9 pl-9"
                aria-label="Cari pengguna"
              />
            </div>
            <Select
              value={roleFilter}
              onValueChange={(value) => setRoleFilter(value as "all" | Role)}
            >
              <SelectTrigger
                className="h-9 w-full text-xs sm:w-[180px]"
                aria-label="Filter role"
              >
                <SelectValue placeholder="Semua role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua role</SelectItem>
                {ROLE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(value) =>
                setStatusFilter(value as "all" | "active" | "inactive")
              }
            >
              <SelectTrigger
                className="h-9 w-full text-xs sm:w-[150px]"
                aria-label="Filter status"
              >
                <SelectValue placeholder="Semua status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua status</SelectItem>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="inactive">Nonaktif</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="min-w-[880px]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4 sm:pl-6">Pengguna</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Departemen &amp; Property</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Login terakhir</TableHead>
                  <TableHead className="pr-4 text-right sm:pr-6">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-28 text-center text-sm text-muted-foreground"
                    >
                      Tidak ada pengguna yang cocok dengan pencarian atau filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredUsers.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="pl-4 sm:pl-6">
                        <div className="flex items-center gap-3">
                          <Avatar className="size-9">
                            <AvatarFallback className="text-xs font-medium">
                              {getInitials(user.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 text-sm font-medium">
                              <span className="truncate">{user.name}</span>
                              {user.id === currentUserId && (
                                <Badge
                                  variant="outline"
                                  className="h-4 px-1.5 text-[10px]"
                                >
                                  Anda
                                </Badge>
                              )}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              @{user.username} · {user.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "font-medium whitespace-nowrap",
                            ROLE_BADGE_CLASS[user.role],
                          )}
                        >
                          {ROLE_LABEL[user.role]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {user.role === "staff" ? (
                          <div className="space-y-0.5">
                            <p className="text-xs font-medium">
                              {user.department ?? "—"}{" "}
                              <span className="font-mono text-[10px] text-muted-foreground">
                                ({user.departmentCode ?? "—"})
                              </span>
                            </p>
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Building2 className="size-3 shrink-0" />
                              {user.propertyName ?? "Property belum diatur"}
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Semua property
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        {user.isActive ? (
                          <Badge
                            variant="outline"
                            className="gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                          >
                            <span className="size-1.5 rounded-full bg-emerald-500" />
                            Aktif
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="gap-1.5 border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                          >
                            <span className="size-1.5 rounded-full bg-zinc-400" />
                            Nonaktif
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                        {user.lastLoginAt
                          ? formatDateTimeShort(new Date(user.lastLoginAt))
                          : "Belum pernah"}
                      </TableCell>
                      <TableCell className="pr-4 text-right sm:pr-6">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              aria-label={`Aksi untuk ${user.name}`}
                            >
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem onSelect={() => openEdit(user)}>
                              <Pencil />
                              Edit pengguna
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={user.id === currentUserId}
                              onSelect={() => openReset(user)}
                            >
                              <KeyRound />
                              Reset password
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {user.isActive ? (
                              <DropdownMenuItem
                                variant="destructive"
                                disabled={user.id === currentUserId}
                                onSelect={() => setToggleTarget(user)}
                              >
                                <UserX />
                                Nonaktifkan akun
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onSelect={() => setToggleTarget(user)}
                              >
                                <UserCheck />
                                Aktifkan akun
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          {filteredUsers.length > 0 && filteredUsers.length !== users.length && (
            <div className="border-t px-4 py-2.5 text-xs text-muted-foreground sm:px-6">
              Menampilkan {filteredUsers.length} dari {users.length} pengguna.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog tambah / edit pengguna */}
      <Dialog open={formOpen} onOpenChange={handleFormOpenChange}>
        <DialogContent className="max-h-[92svh] gap-0 overflow-y-auto p-0 sm:max-w-xl">
          <form onSubmit={handleSubmit} noValidate>
            <DialogHeader className="border-b px-5 py-4">
              <DialogTitle className="flex items-center gap-2">
                {editingUser ? (
                  <Pencil className="size-4" />
                ) : (
                  <UserPlus className="size-4" />
                )}
                {editingUser ? "Edit Pengguna" : "Tambah Pengguna"}
              </DialogTitle>
              <DialogDescription>
                {editingUser
                  ? "Perbarui data akun, role, akses property, dan status aktif."
                  : "Buat akun baru. Password awal akan disimpan sebagai hash scrypt di database."}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 px-5 py-5">
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs leading-relaxed text-destructive"
                >
                  {formError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="user-name">Nama lengkap</Label>
                  <Input
                    id="user-name"
                    value={form.name}
                    onChange={(event) => updateForm({ name: event.target.value })}
                    placeholder="cth. Dewi Lestari"
                    autoComplete="off"
                    className="h-10"
                    aria-invalid={Boolean(formErrors.name)}
                    disabled={saving}
                  />
                  <FieldError message={formErrors.name} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="user-username">Username</Label>
                  <Input
                    id="user-username"
                    value={form.username}
                    onChange={(event) =>
                      updateForm({ username: event.target.value.toLowerCase() })
                    }
                    placeholder="cth. dewi.lestari"
                    autoComplete="off"
                    className="h-10 font-mono text-sm"
                    aria-invalid={Boolean(formErrors.username)}
                    disabled={saving}
                  />
                  <FieldError message={formErrors.username} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="user-email">Email</Label>
                  <Input
                    id="user-email"
                    type="email"
                    value={form.email}
                    onChange={(event) => updateForm({ email: event.target.value })}
                    placeholder="nama@nimonimo.id"
                    autoComplete="off"
                    className="h-10"
                    aria-invalid={Boolean(formErrors.email)}
                    disabled={saving}
                  />
                  <FieldError message={formErrors.email} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-role">Role</Label>
                <Select
                  value={form.role}
                  onValueChange={(value) => updateForm({ role: value as Role })}
                  disabled={saving || editingSelf}
                >
                  <SelectTrigger
                    id="user-role"
                    className="h-10 w-full"
                    aria-invalid={Boolean(formErrors.role)}
                  >
                    <SelectValue placeholder="Pilih role" />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        <ShieldCheck className="size-3.5 text-muted-foreground" />
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {selectedRoleDescription}
                  {editingSelf && " Role akun sendiri tidak dapat diubah."}
                </p>
                <FieldError message={formErrors.role} />
              </div>

              {form.role === "staff" && (
                <div className="grid gap-4 rounded-xl border bg-muted/30 p-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="user-department">Departemen</Label>
                    <Input
                      id="user-department"
                      value={form.department}
                      onChange={(event) =>
                        updateForm({ department: event.target.value })
                      }
                      placeholder="cth. Housekeeping"
                      autoComplete="off"
                      className="h-10 bg-background"
                      aria-invalid={Boolean(formErrors.department)}
                      disabled={saving}
                    />
                    <FieldError message={formErrors.department} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="user-department-code">Kode departemen</Label>
                    <Input
                      id="user-department-code"
                      value={form.departmentCode}
                      onChange={(event) =>
                        updateForm({
                          departmentCode: event.target.value.toUpperCase(),
                        })
                      }
                      placeholder="cth. HK"
                      maxLength={4}
                      autoComplete="off"
                      className="h-10 bg-background font-mono text-sm uppercase"
                      aria-invalid={Boolean(formErrors.departmentCode)}
                      disabled={saving}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      2–4 huruf/angka, dipakai pada nomor SR.
                    </p>
                    <FieldError message={formErrors.departmentCode} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="user-property">Property</Label>
                    <Select
                      value={form.propertyId || undefined}
                      onValueChange={(value) => updateForm({ propertyId: value })}
                      disabled={saving}
                    >
                      <SelectTrigger
                        id="user-property"
                        className="h-10 w-full bg-background"
                        aria-invalid={Boolean(formErrors.propertyId)}
                      >
                        <SelectValue placeholder="Pilih property" />
                      </SelectTrigger>
                      <SelectContent>
                        {properties.map((property) => (
                          <SelectItem key={property.id} value={property.id}>
                            {property.name} ({property.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] text-muted-foreground">
                      Staff hanya dapat melihat katalog dan membuat SR untuk
                      property ini.
                    </p>
                    <FieldError message={formErrors.propertyId} />
                  </div>
                </div>
              )}

              {!editingUser && (
                <div className="space-y-1.5">
                  <Label htmlFor="user-password">Password awal</Label>
                  <PasswordInput
                    id="user-password"
                    value={form.password}
                    onChange={(value) => updateForm({ password: value })}
                    placeholder="Minimal 8 karakter, huruf & angka"
                    autoComplete="new-password"
                    invalid={Boolean(formErrors.password)}
                    disabled={saving}
                  />
                  <FieldError message={formErrors.password} />
                  <p className="text-xs text-muted-foreground">
                    Minimal 8 karakter serta mengandung huruf dan angka.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3">
                <div className="space-y-0.5">
                  <Label htmlFor="user-active" className="text-sm font-medium">
                    Akun aktif
                  </Label>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {editingSelf
                      ? "Akun sendiri tidak dapat dinonaktifkan."
                      : "Akun nonaktif tidak bisa login dan semua sesinya dicabut."}
                  </p>
                </div>
                <Switch
                  id="user-active"
                  checked={form.isActive}
                  onCheckedChange={(checked) => updateForm({ isActive: checked })}
                  disabled={saving || editingSelf}
                />
              </div>
              <FieldError message={formErrors.isActive} />
            </div>

            <DialogFooter className="border-t px-5 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleFormOpenChange(false)}
                disabled={saving}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Menyimpan…
                  </>
                ) : editingUser ? (
                  "Simpan Perubahan"
                ) : (
                  "Buat Pengguna"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog reset password */}
      <Dialog open={resetTarget !== null} onOpenChange={handleResetOpenChange}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleResetPassword} noValidate>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <KeyRound className="size-4" />
                Reset Password
              </DialogTitle>
              <DialogDescription>
                Atur password baru untuk{" "}
                <span className="font-medium text-foreground">
                  {resetTarget?.name}
                </span>{" "}
                (@{resetTarget?.username}). Semua sesi login pengguna ini akan
                langsung dicabut.
              </DialogDescription>
            </DialogHeader>

            <div className="mt-4 space-y-2">
              {resetError && (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs leading-relaxed text-destructive"
                >
                  {resetError}
                </div>
              )}
              <Label htmlFor="reset-password">Password baru</Label>
              <PasswordInput
                id="reset-password"
                value={newPassword}
                onChange={(value) => {
                  setNewPassword(value);
                  if (resetError) setResetError(null);
                  if (resetErrors.newPassword) {
                    setResetErrors((previous) => {
                      const next = { ...previous };
                      delete next.newPassword;
                      return next;
                    });
                  }
                }}
                placeholder="Minimal 8 karakter, huruf & angka"
                autoComplete="new-password"
                invalid={Boolean(resetErrors.newPassword)}
                disabled={resetting}
              />
              <FieldError message={resetErrors.newPassword} />
              <p className="text-xs text-muted-foreground">
                Minimal 8 karakter serta mengandung huruf dan angka.
              </p>
            </div>

            <DialogFooter className="mt-5">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleResetOpenChange(false)}
                disabled={resetting}
              >
                Batal
              </Button>
              <Button type="submit" disabled={resetting}>
                {resetting ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Menyimpan…
                  </>
                ) : (
                  "Simpan Password"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog konfirmasi aktif / nonaktif */}
      <Dialog
        open={toggleTarget !== null}
        onOpenChange={(open) => {
          if (!open && !toggling) setToggleTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {toggleTarget?.isActive ? (
                <UserX className="size-4 text-destructive" />
              ) : (
                <UserCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
              )}
              {toggleTarget?.isActive ? "Nonaktifkan akun?" : "Aktifkan akun?"}
            </DialogTitle>
            <DialogDescription className="leading-relaxed">
              {toggleTarget?.isActive ? (
                <>
                  <span className="font-medium text-foreground">
                    {toggleTarget?.name}
                  </span>{" "}
                  (@{toggleTarget?.username}) tidak akan bisa login dan semua
                  sesinya langsung dicabut. Data dan riwayatnya tetap tersimpan,
                  dan akun bisa diaktifkan kembali kapan saja.
                </>
              ) : (
                <>
                  <span className="font-medium text-foreground">
                    {toggleTarget?.name}
                  </span>{" "}
                  (@{toggleTarget?.username}) akan bisa login kembali memakai
                  password yang tersimpan.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setToggleTarget(null)}
              disabled={toggling}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant={toggleTarget?.isActive ? "destructive" : "default"}
              onClick={handleToggleActive}
              disabled={toggling}
            >
              {toggling ? (
                <>
                  <Loader2 className="animate-spin" />
                  Memproses…
                </>
              ) : toggleTarget?.isActive ? (
                "Nonaktifkan Akun"
              ) : (
                "Aktifkan Akun"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
