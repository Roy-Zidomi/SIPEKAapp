"use client";

import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";

export type TicketTab = { id: string; label: string; count?: number; content: ReactNode };

// The open tab lives in the URL hash, so a reload or a shared link keeps it.
const tabEvent = "sipeka-ticket-tab";

function readHash() {
  return window.location.hash.slice(1);
}

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener(tabEvent, onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener(tabEvent, onChange);
  };
}

/**
 * The longer parts of a ticket (history, work, results, conversation, photos)
 * as tabs, so the page stays short. Every panel stays rendered while hidden,
 * so a half-written comment survives switching tabs.
 */
export function TicketTabs({ tabs, initial }: { tabs: TicketTab[]; initial: string }) {
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const active = tabs.some((tab) => tab.id === hash) ? hash : initial;
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const list = useRef<HTMLDivElement>(null);

  // On phones the tabs scroll sideways: fade the edge that hides more tabs.
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const update = () => {
      element.toggleAttribute("data-more-left", element.scrollLeft > 1);
      element.toggleAttribute("data-more-right", element.scrollLeft + element.clientWidth < element.scrollWidth - 1);
    };
    update();
    element.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      element.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  // Keep the open tab in sight, for example after a reload on a phone.
  useEffect(() => {
    const element = list.current;
    const tab = buttons.current.get(active);
    if (!element || !tab) return;
    const margin = 32;
    if (tab.offsetLeft - margin < element.scrollLeft) element.scrollLeft = Math.max(0, tab.offsetLeft - margin);
    else if (tab.offsetLeft + tab.offsetWidth + margin > element.scrollLeft + element.clientWidth) {
      element.scrollLeft = tab.offsetLeft + tab.offsetWidth + margin - element.clientWidth;
    }
  }, [active]);

  function select(id: string) {
    window.history.replaceState(window.history.state, "", `#${id}`);
    window.dispatchEvent(new Event(tabEvent));
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === active);
    const next = event.key === "ArrowRight" ? index + 1
      : event.key === "ArrowLeft" ? index - 1
        : event.key === "Home" ? 0
          : event.key === "End" ? tabs.length - 1
            : null;
    if (next === null) return;
    event.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    select(tab.id);
    buttons.current.get(tab.id)?.focus();
  }

  return (
    <section className="panel ticket-tabs">
      <div aria-label="Bagian laporan" className="ticket-tablist" onKeyDown={onKey} ref={list} role="tablist">
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <button
              aria-controls={`panel-${tab.id}`}
              aria-selected={selected}
              className="ticket-tab"
              id={`tab-${tab.id}`}
              key={tab.id}
              onClick={() => select(tab.id)}
              ref={(element) => { if (element) buttons.current.set(tab.id, element); else buttons.current.delete(tab.id); }}
              role="tab"
              tabIndex={selected ? 0 : -1}
              type="button"
            >
              {tab.label}
              {tab.count ? <span className="ticket-tab-count">{tab.count}</span> : null}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div aria-labelledby={`tab-${tab.id}`} className="ticket-tabpanel" hidden={tab.id !== active} id={`panel-${tab.id}`} key={tab.id} role="tabpanel" tabIndex={0}>
          {tab.content}
        </div>
      ))}
    </section>
  );
}
