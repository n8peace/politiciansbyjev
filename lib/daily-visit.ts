const STORAGE_KEY = "bi-last-visit";
const PATH_PREFIX = "/games/politicians-by-jev";
const PRODUCTION_HOSTS = new Set(["natepeace.com", "www.natepeace.com"]);

type VisitStorage = Pick<Storage, "getItem" | "setItem">;
type VisitEvent = "Daily visit new" | "Daily visit returning";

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

    send(lastVisit ? "Daily visit returning" : "Daily visit new");
    storage.setItem(STORAGE_KEY, today);
  } catch {
    // Analytics and blocked storage must never break the page.
  }
}
