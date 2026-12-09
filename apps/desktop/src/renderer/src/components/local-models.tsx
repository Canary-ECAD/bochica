import type { Provider } from "@bochica/agent/catalog";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

// What a model on the user's own PC needs: the hardware tiers Bochica is built for, and the
// context each local model is loaded with, as its server reports it.

const tiers = ["light", "recommended", "cloud"] as const;

/** Below this, Local mode's prompt and tools leave too little room for the conversation. */
const SMALL_CONTEXT = 8_192;

/** The Light / Recommended / Cloud tiers, as plain guidance; no model is picked for the user. */
export function LocalTiers() {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr className="border-b">
            <th className="px-3 py-2 font-normal">{t("local.tier")}</th>
            <th className="px-3 py-2 font-normal">{t("local.model")}</th>
            <th className="px-3 py-2 font-normal">{t("local.machine")}</th>
            <th className="px-3 py-2 font-normal">{t("local.context")}</th>
          </tr>
        </thead>
        <tbody>
          {tiers.map((tier) => (
            <tr key={tier} className="border-b last:border-b-0">
              <td className="px-3 py-2 font-medium">{t(`local.tiers.${tier}.name`)}</td>
              <td className="px-3 py-2">{t(`local.tiers.${tier}.model`)}</td>
              <td className="px-3 py-2">{t(`local.tiers.${tier}.machine`)}</td>
              <td className="px-3 py-2">{t(`local.tiers.${tier}.context`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A local server's models with the context each is loaded with, when the server says. */
export function LocalModels({ provider }: { provider: Provider }) {
  const { t, i18n } = useTranslation();
  const models = useQuery({
    queryKey: ["models", provider.id],
    queryFn: () => window.bochica.models.list(provider.id),
    retry: false,
    staleTime: 5 * 60_000,
  });
  if (!models.data?.length) return null;
  return (
    <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
      {models.data.map((model) => (
        <li key={model.id} className="flex flex-col">
          <div className="flex justify-between gap-4">
            <span className="truncate text-foreground">{model.label}</span>
            <span className="shrink-0 tabular-nums">
              {model.contextWindow
                ? t("local.loaded", { tokens: model.contextWindow.toLocaleString(i18n.language) })
                : t("local.notReported")}
            </span>
          </div>
          {model.contextWindow !== undefined && model.contextWindow < SMALL_CONTEXT && (
            <span className="text-destructive">{t(`local.tooSmall.${provider.id}`)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
