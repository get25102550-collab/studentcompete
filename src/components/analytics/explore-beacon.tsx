"use client";
import { useEffect } from "react";

/**
 * Tells the server once per day that this browser opened the competition or camp
 * listings (distinct-visitor count for admins). Visitors see them under /explore,
 * signed-in users under /competitions and /camps, so both render this.
 */
export function ExploreBeacon() {
  useEffect(() => {
    try {
      const day = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
      if (localStorage.getItem("sc_explore_seen") === day) return;
      let vid = localStorage.getItem("sc_vid");
      if (!vid) { vid = crypto.randomUUID(); localStorage.setItem("sc_vid", vid); }
      fetch("/api/track/explore", { method: "POST", redirect: "error", headers: { "content-type": "application/json" }, body: JSON.stringify({ vid }), keepalive: true })
        .then((r) => { if (r.status === 204) localStorage.setItem("sc_explore_seen", day); })
        .catch(() => {});
    } catch { /* storage blocked: skip */ }
  }, []);
  return null;
}
