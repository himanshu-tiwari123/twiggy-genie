// One simulated stage lasts 30 seconds. The database clock survives server restarts.
export const stages = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export const stageSeconds = 30;
export const deliverySeconds = stageSeconds * stages.indexOf("DELIVERED");
export const cancelBeforeSeconds = stageSeconds * stages.indexOf("PREPARING");

export function deliveryTiming(placedAt: string, elapsed: number) {
  const arrival = new Date(Date.parse(placedAt) + deliverySeconds * 1000);
  const remaining = Math.max(0, Math.ceil(deliverySeconds - elapsed));
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const countdown = minutes ? minutes + "m " + String(seconds).padStart(2, "0") + "s" : seconds + "s";
  return { arrival, remaining, countdown };
}

export function lifecycle(seconds: number, cancelled: boolean) {
  if (cancelled) return { status: "CANCELLED" as const, can_cancel: false };
  const step = Math.max(0, Math.floor(seconds / stageSeconds));
  return {
    status: stages[Math.min(step, stages.length - 1)],
    can_cancel: seconds < cancelBeforeSeconds,
  };
}
