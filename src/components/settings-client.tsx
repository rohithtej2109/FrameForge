"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Monitor, Palette, RectangleVertical, Save, Smartphone, Sparkles, Square, User } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { Button, Card, Field, Input, Select, ThemeToggle, useToast } from "@/components/ui";
import type { Aspect, PublicUser, UserPrefs } from "@/lib/types";
import { ASPECTS, STYLE_TEMPLATES } from "@/lib/library";

export function SettingsClient({ user }: { user: PublicUser }) {
  const [name, setName] = useState(user.name);
  const [prefs, setPrefs] = useState<UserPrefs>(user.preferences ?? {});
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();

  const saveProfile = async () => {
    setBusy(true);
    try {
      await api("/api/auth/me", { method: "PATCH", json: { name, preferences: prefs } });
      router.refresh(); // re-render the server layout so the sidebar shows the new name
      toast.push("Profile saved");
    } catch (e) {
      toast.push(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const changePassword = async () => {
    setBusy(true);
    try {
      await api("/api/auth/me", { method: "PATCH", json: { currentPassword: current, newPassword: next } });
      setCurrent("");
      setNext("");
      toast.push("Password updated");
    } catch (e) {
      toast.push(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">Settings</h1>
        <p className="text-sm text-muted">Profile, editing defaults and appearance.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <User className="h-4 w-4 text-accent" /> Profile
          </h2>
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Email">
            <Input value={user.email} disabled />
          </Field>
          <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 p-3">
            <div>
              <p className="text-sm font-semibold text-ink">{user.plan} plan</p>
              <p className="text-xs text-muted">3 free auto-edits per day on the demo plan.</p>
            </div>
            <BadgePlan />
          </div>
          <Button variant="primary" onClick={saveProfile} loading={busy}>
            <Save /> Save profile
          </Button>
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <Sparkles className="h-4 w-4 text-accent" /> Editing defaults
          </h2>
          <Field label="Default format" hint="Used for new projects">
            <Select value={prefs.defaultAspect ?? "16:9"} onChange={(e) => setPrefs({ ...prefs, defaultAspect: e.target.value as Aspect })}>
              {ASPECTS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Default style template">
            <Select value={prefs.defaultTemplate ?? "vlog"} onChange={(e) => setPrefs({ ...prefs, defaultTemplate: e.target.value })}>
              {STYLE_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 p-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Palette className="h-4 w-4 text-accent" /> Appearance
              </p>
              <p className="text-xs text-muted">Dark mode is the default. Light mode is one click away.</p>
            </div>
            <ThemeToggle />
          </div>
          <div className="grid grid-cols-4 gap-2 text-center text-[11px] text-muted">
            {[
              [Monitor, "16:9"],
              [RectangleVertical, "9:16"],
              [Square, "1:1"],
              [Smartphone, "4:5"],
            ].map(([Icon, label]) => {
              const I = Icon as typeof Monitor;
              return (
                <span key={label as string} className="rounded-lg bg-surface-2 p-2">
                  <I className="mx-auto h-4 w-4 text-accent" />
                  {label as string}
                </span>
              );
            })}
          </div>
        </Card>
      </div>
      <Card className="space-y-4 p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
          <KeyRound className="h-4 w-4 text-accent" /> Change password
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Current password">
            <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
          </Field>
          <Field label="New password">
            <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
          </Field>
        </div>
        <Button onClick={changePassword} loading={busy} disabled={!current || next.length < 6}>
          Update password
        </Button>
      </Card>
    </div>
  );
}

function BadgePlan() {
  return <span className="rounded-full border border-accent/40 bg-accent-soft px-3 py-1 text-xs font-bold text-accent">Active</span>;
}
