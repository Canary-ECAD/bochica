import type { ToolCard } from "@bochica/shared";
import { Link } from "@tanstack/react-router";
import { ArrowDown, CircleAlert, History, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityGroup } from "@/components/activity-log";
import { ApprovalCard } from "@/components/approval-card";
import { Markdown } from "@/components/markdown";
import { PartsReportCard } from "@/components/parts-report-card";
import { PlanCard } from "@/components/plan-card";
import { Button } from "@/components/ui/button";
import type { Message, MessagePart, ToolPart } from "@/state/sessions";

/** Distance from the bottom, in px, within which new text keeps the view pinned. */
const STICK_THRESHOLD = 48;

export function MessageList({
  messages,
  onRetry,
  onRewind,
  onApprovePlan,
}: {
  messages: Message[];
  onRetry(turnId: string): void;
  /** Present when the user may rewind (no turn running): called with a user message. */
  onRewind?: ((message: Message) => void) | undefined;
  /** Present while the session plans: approves the plan of the latest answer. */
  onApprovePlan?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [pinned, setPinnedState] = useState(true);
  // Mirror for the ResizeObserver callback, which must not re-subscribe on every change.
  const pinnedRef = useRef(true);
  const setPinned = (value: boolean): void => {
    pinnedRef.current = value;
    setPinnedState(value);
  };

  // Follow the content as it grows while pinned; stop once the user scrolls up to read.
  useEffect(() => {
    const element = scroller.current;
    const inner = content.current;
    if (!element || !inner) return;
    const observer = new ResizeObserver(() => {
      if (pinnedRef.current) element.scrollTop = element.scrollHeight;
    });
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  const jumpToLatest = (): void => {
    const element = scroller.current;
    element?.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
    setPinned(true);
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroller}
        className="h-full overflow-y-auto"
        onScroll={(event) => {
          const element = event.currentTarget;
          setPinned(
            element.scrollHeight - element.scrollTop - element.clientHeight < STICK_THRESHOLD,
          );
        }}
      >
        <div ref={content} className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-8">
          {messages.map((message, index) =>
            message.role === "user" ? (
              <div key={message.id} className="group ml-auto flex max-w-[85%] items-start gap-1">
                {onRewind && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="mt-1 size-7 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    onClick={() => onRewind(message)}
                    aria-label={t("rewind.button")}
                    title={t("rewind.button")}
                  >
                    <History />
                  </Button>
                )}
                <div className="min-w-0 rounded-xl bg-muted px-4 py-2.5 text-sm whitespace-pre-wrap">
                  {message.content}
                </div>
              </div>
            ) : (
              <AssistantMessage
                key={message.id}
                message={message}
                onRetry={onRetry}
                onApprovePlan={index === messages.length - 1 ? onApprovePlan : undefined}
              />
            ),
          )}
        </div>
      </div>
      {!pinned && (
        <Button
          variant="outline"
          size="sm"
          onClick={jumpToLatest}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-sm"
        >
          <ArrowDown />
          {t("chat.jumpToLatest")}
        </Button>
      )}
    </div>
  );
}

function AssistantMessage({
  message,
  onRetry,
  onApprovePlan,
}: {
  message: Message;
  onRetry(turnId: string): void;
  onApprovePlan?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const last = message.parts.at(-1);
  // Waiting on the model: nothing yet, or a tool just finished and the next step hasn't started.
  const thinking =
    message.status === "streaming" &&
    message.approvals.length === 0 &&
    (!last || (last.type === "tool" && last.status !== "running"));

  return (
    <div className="flex flex-col gap-3">
      {groupParts(message.parts).map((group, index, groups) =>
        group.type === "text" ? (
          <Markdown key={group.key}>{group.text}</Markdown>
        ) : group.type === "plan" ? (
          <PlanCard
            key={group.key}
            part={group.part}
            // Only the answer's last plan, once the turn is over, can be approved.
            onApprove={
              message.status === "done" && !groups.slice(index + 1).some((g) => g.type === "plan")
                ? onApprovePlan
                : undefined
            }
          />
        ) : group.type === "card" ? (
          <PartsReportCard key={group.key} report={group.card} />
        ) : (
          <ActivityGroup key={group.key} parts={group.parts} />
        ),
      )}
      {message.approvals.map((request) => (
        <ApprovalCard key={request.requestId} request={request} />
      ))}
      {thinking && (
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground" aria-live="polite">
          <span className="size-1.5 animate-pulse rounded-full bg-current" />
          {t("chat.thinking")}
        </div>
      )}
      {message.status === "stopped" && (
        <p className="text-xs text-muted-foreground">{t("chat.stopped")}</p>
      )}
      {message.status === "length" && (
        <p className="text-xs text-muted-foreground">{t("chat.cutOff")}</p>
      )}
      {message.status === "token_cap" && (
        <p className="text-xs text-muted-foreground">{t("chat.tokenCap")}</p>
      )}
      {message.status === "error" && message.error && (
        <ErrorNotice
          code={message.error.code}
          details={message.error.message}
          onRetry={() => onRetry(message.id)}
        />
      )}
    </div>
  );
}

function ErrorNotice({
  code,
  details,
  onRetry,
}: {
  code: NonNullable<Message["error"]>["code"];
  details: string;
  onRetry(): void;
}) {
  const { t } = useTranslation();
  const needsSettings = code === "missing_key" || code === "invalid_key";

  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3"
      role="alert"
    >
      <p className="flex items-start gap-2 text-sm">
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
        {t(`chat.errors.${code}`)}
      </p>
      <div className="flex items-center gap-2">
        {needsSettings ? (
          <Button asChild size="sm" variant="outline">
            <Link to="/settings">{t("chat.goToSettings")}</Link>
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={onRetry}>
            <RotateCcw />
            {t("chat.retry")}
          </Button>
        )}
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer select-none">{t("chat.details")}</summary>
          <p className="mt-1 font-mono break-all">{details}</p>
        </details>
      </div>
    </div>
  );
}

type PartGroup =
  | { type: "text"; key: string; text: string }
  | { type: "tools"; key: string; parts: ToolPart[] }
  | { type: "plan"; key: string; part: ToolPart }
  | { type: "card"; key: string; card: ToolCard };

const isPlan = (part: ToolPart) =>
  part.server === "bochica" && part.tool === "propose_plan" && part.status === "ok";

/**
 * Consecutive tool calls form one activity group; text parts stay as they are, and a proposed
 * plan shows as its own card.
 */
function groupParts(parts: MessagePart[]): PartGroup[] {
  const groups: PartGroup[] = [];
  for (const [index, part] of parts.entries()) {
    const previous = groups.at(-1);
    if (part.type === "text") {
      if (part.text.trim()) groups.push({ type: "text", key: `text-${index}`, text: part.text });
    } else if (isPlan(part)) {
      groups.push({ type: "plan", key: part.callId, part });
    } else if (previous?.type === "tools") {
      previous.parts.push(part);
    } else {
      groups.push({ type: "tools", key: part.callId, parts: [part] });
    }
    // A result with a card of its own (the parts report) shows it right after its call.
    if (part.type === "tool" && part.card) {
      groups.push({ type: "card", key: `card-${part.callId}`, card: part.card });
    }
  }
  return groups;
}
