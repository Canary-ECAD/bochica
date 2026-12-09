import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { mcpKey } from "@/components/docs-settings";
import { Switch } from "@/components/ui/switch";

// Strict privacy (S22): a switch that stops every call leaving the computer, and a badge in the
// sidebar while it is on, so whoever looks at the screen can tell.

const privacyKey = ["privacy"] as const;

function usePrivacy() {
  return useQuery({ queryKey: privacyKey, queryFn: () => window.bochica.privacy.get() });
}

const offList = ["models", "docs", "portal", "updates"] as const;

export function PrivacySettings() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const privacy = usePrivacy();
  const toggle = useMutation({
    mutationFn: (strict: boolean) => window.bochica.privacy.set({ strict }),
    onSuccess: () =>
      Promise.all(
        [privacyKey, mcpKey, ["models"]].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
  const strict = privacy.data?.strict ?? false;

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-sm font-medium">{t("privacy.strict")}</div>
          <p className="mt-0.5 text-sm text-muted-foreground">{t("privacy.description")}</p>
        </div>
        <Switch
          checked={strict}
          disabled={privacy.isPending || toggle.isPending}
          onCheckedChange={(value) => toggle.mutate(value)}
          aria-label={t("privacy.strict")}
        />
      </div>
      <ul className="list-disc pl-5 text-sm text-muted-foreground">
        {offList.map((key) => (
          <li key={key}>{t(`privacy.off.${key}`)}</li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{t("privacy.note")}</p>
    </div>
  );
}

/** Shown in the sidebar while strict privacy is on. */
export function PrivacyBadge() {
  const { t } = useTranslation();
  const privacy = usePrivacy();
  if (!privacy.data?.strict) return null;
  return (
    <Link
      to="/settings"
      title={t("privacy.badgeTitle")}
      className="flex items-center gap-2 rounded-md px-3 py-1.5 text-xs text-success hover:bg-accent"
    >
      <ShieldCheck className="size-4" />
      {t("privacy.badge")}
    </Link>
  );
}
