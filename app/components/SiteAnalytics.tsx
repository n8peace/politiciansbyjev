"use client";

import { useEffect } from "react";
import { track } from "@vercel/analytics";
import { Analytics, type BeforeSend } from "@vercel/analytics/next";
import { countDailyVisit } from "@/lib/daily-visit";
import { captureRef } from "@/lib/ref";
import { BASE } from "@/lib/site";

// Cookieless page views. The address is sent without its query string, so
// whatever a visitor typed into ?q= never leaves the browser.
const stripQuery: BeforeSend = (event) => ({ ...event, url: event.url.split("?")[0] });

// A ?ref= tag is counted once per tab as "Ref visit".
export default function SiteAnalytics() {
  useEffect(() => {
    // <Analytics> sets up window.va only after it mounts, later than this
    // effect, and track() drops events until then. Start the same queue it
    // uses, with the query stripped first; the script sends what's queued
    // once it loads.
    window.va ??= (...params) => (window.vaq ??= []).push(params);
    window.va("beforeSend", stripQuery);

    try {
      const now = new Date();
      const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
        .map((part, index) => (index === 0 ? String(part) : String(part).padStart(2, "0")))
        .join("-");
      countDailyVisit(location.hostname, location.pathname, localStorage, (name) => track(name), today);
    } catch {
      // Analytics and blocked storage must never break the page.
    }

    const ref = captureRef();
    if (!ref) return;
    track("Ref visit", { ref });
  }, []);
  // The script and its events go through BASE, so on natepeace.com they reach
  // this app's analytics, not natepeace.com's own /_vercel.
  const prod = process.env.NODE_ENV === "production";
  return (
    <Analytics
      scriptSrc={prod ? `${BASE}/_vercel/insights/script.js` : undefined}
      endpoint={prod ? `${BASE}/_vercel/insights` : undefined}
      beforeSend={stripQuery}
    />
  );
}
