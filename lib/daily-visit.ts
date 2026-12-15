const STORAGE_KEY = "bi-last-visit";
const PATH_PREFIX = "/games/politicians-by-jev";
const PRODUCTION_HOSTS = new Set(["natepeace.com", "www.natepeace.com"]);

type VisitStorage = Pick<Storage, "getItem" | "setItem">;
type VisitEvent = "Daily visit new" | "Daily visit returning";

function isReturningVisit(lastVisit: string | null, today: string) {
  if (!lastVisit || !/^\d{4}-\d{2}-\d{2}$/.test(lastVisit)) return false;

  const [lastYear, lastMonth, lastDay] = lastVisit.split("-").map(Number);
  const lastTime = Date.UTC(lastYear, lastMonth - 1, lastDay);
  if (new Date(lastTime).toISOString().slice(0, 10) !== lastVisit) return false;

  const [todayYear, todayMonth, todayDay] = today.split("-").map(Number);
  const gap = (Date.UTC(todayYear, todayMonth - 1, todayDay) - lastTime) / 86_400_000;
  return gap >= 1 && gap <= 7;
}

export function countDailyVisit(
  hostname: string,
  pathname: string,
  storage: VisitStorage,
  send: (name: VisitEvent) => void,
  today: string,
) {
  try {
    if (!PRODUCTION_HOSTS.has(hostname) || !pathname.startsWith(PATH_PREFIX)) return;

    const lastVisit = storage.getItem(STORAGE_KEY);
    if (lastVisit === today) return;

    send(isReturningVisit(lastVisit, today) ? "Daily visit returning" : "Daily visit new");
    storage.setItem(STORAGE_KEY, today);
  } catch {
    // Analytics and blocked storage must never break the page.
  }
}
